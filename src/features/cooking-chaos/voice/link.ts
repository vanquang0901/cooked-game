/**
 * Cuộc gọi voice giữa hai máy trong phòng, nhìn từ một máy.
 *
 * Tiếng nói đi thẳng giữa hai trình duyệt bằng WebRTC. Lớp này chỉ lo phần "nối máy": ai mời, ai nhận
 * lời, khi nào gọi lại, khi nào thôi. Nó không đụng tới mic hay loa (xem `voice.ts`), và nhận hàm tạo
 * kết nối từ ngoài nên chạy được trong test mà không cần trình duyệt.
 *
 * Quy ước:
 * - Có cuộc gọi khi ít nhất một người bật mic. Người chưa bật mic vẫn nghe được người kia.
 * - Chủ phòng luôn là bên mời, khách là bên nhận lời, nên không bao giờ có chuyện hai bên cùng mời.
 * - Kênh phòng có thể rớt tin, nên không tin nào là bắt buộc phải tới: mỗi giây `tick()` so điều mong
 *   muốn với điều đang có rồi làm nốt phần còn thiếu (báo lại mic, xin gọi lại, gọi lại).
 */
import type { RtcSignal } from "../net/protocol";
import type { Role } from "../net/room";

/** Chờ nối tối đa ngần này rồi coi là lần gọi hỏng (ms). */
export const CONNECT_MS = 12_000;
/** Đường truyền chập chờn quá ngần này mà không tự hồi thì gọi lại (ms). */
export const SHAKY_MS = 5000;
/** Số lần gọi liên tiếp không nối được trước khi thôi và báo cho người chơi. */
export const MAX_TRIES = 3;
/** Khách xin gọi lại thưa nhất ngần này; chủ phòng cũng coi lời mời gửi trong khoảng đó là còn trên đường (ms). */
export const WANT_GAP_MS = 3000;
/** Nhịp báo lại tình trạng mic khi đang bật mic hoặc đang có cuộc gọi (ms). */
export const BEACON_MS = 4000;
/** Số đường đi tới sớm được giữ lại chờ lời mời. */
const PENDING_MAX = 64;

/** idle: không có cuộc gọi. failed: đã thử vài lần mà hai máy không nối được với nhau. */
export type VoiceStatus = "idle" | "connecting" | "connected" | "failed";

/** Phần của RTCPeerConnection mà cuộc gọi dùng tới. */
export type PeerLike = Pick<
  RTCPeerConnection,
  | "addTransceiver"
  | "getTransceivers"
  | "createOffer"
  | "createAnswer"
  | "setLocalDescription"
  | "setRemoteDescription"
  | "addIceCandidate"
  | "close"
  | "connectionState"
  | "onicecandidate"
  | "ontrack"
  | "onconnectionstatechange"
>;

export interface VoiceLinkOptions {
  role: Role;
  /** Gửi tín hiệu cho người kia qua kênh phòng. */
  send(sig: RtcSignal): void;
  makePeer(): PeerLike;
  /** Tiếng của người kia vừa có, hoặc vừa mất (null). */
  onTrack(track: MediaStreamTrack | null): void;
  /** `status` hoặc `peerMic` vừa đổi. */
  onChange(): void;
  now?: () => number;
}

export class VoiceLink {
  status: VoiceStatus = "idle";
  /** Người kia đang bật mic, theo lần báo gần nhất. */
  peerMic = false;

  private role: Role;
  private opts: VoiceLinkOptions;
  private now: () => number;
  private track: MediaStreamTrack | null = null;
  private present = false;
  private pc: PeerLike | null = null;
  private sender: RTCRtpSender | null = null;
  /** Số thứ tự cuộc gọi hiện tại. */
  private n = 0;
  /** Đã đặt xong mô tả của bên kia: từ lúc này mới nạp được các đường đi. */
  private ready = false;
  private answered = false;
  private pending: { n: number; c: RTCIceCandidateInit }[] = [];
  private startedAt = 0;
  /** Lúc đường truyền bắt đầu chập chờn, null khi đang ổn. */
  private shakyAt: number | null = null;
  /** Số lần gọi kể từ lần nối được gần nhất. */
  private tries = 0;
  private wantAt = -Infinity;
  private beaconAt = -Infinity;
  private repeat = 0;

  constructor(opts: VoiceLinkOptions) {
    this.opts = opts;
    this.role = opts.role;
    this.now = opts.now ?? (() => performance.now());
  }

  get micOn() {
    return this.track !== null;
  }

  /** Mic của mình vừa bật (có track) hoặc vừa tắt (null). */
  setTrack(track: MediaStreamTrack | null) {
    if (track === this.track) return;
    this.track = track;
    void this.sender?.replaceTrack(track).catch(() => {});
    this.fresh();
    this.announce();
    this.reconcile();
    this.opts.onChange();
  }

  /** Người kia vừa có mặt trong phòng, hoặc vừa vắng. Vắng thì cuộc gọi đang chạy vẫn được giữ. */
  setPresent(present: boolean) {
    if (present === this.present) return;
    this.present = present;
    if (present) {
      this.fresh();
      this.announce();
    }
    this.reconcile();
    this.opts.onChange();
  }

  receive(sig: RtcSignal) {
    switch (sig.t) {
      case "mic":
        if (sig.on === this.peerMic) return;
        this.peerMic = sig.on;
        if (sig.on) this.fresh();
        this.reconcile();
        this.opts.onChange();
        return;
      case "want":
        if (this.role === "host") this.onWant();
        return;
      case "offer":
        if (this.role === "guest") void this.accept(sig.n, sig.sdp);
        return;
      case "answer":
        if (this.role === "host") void this.finish(sig.n, sig.sdp);
        return;
      case "ice":
        this.onIce(sig.n, sig.c);
        return;
      case "off":
        if (this.role !== "guest" || !this.pc) return;
        this.closePeer();
        this.opts.onChange();
        return;
    }
  }

  /** Gọi mỗi giây: bỏ cuộc gọi treo, làm nốt phần còn thiếu, và báo lại tình trạng mic. */
  tick() {
    const now = this.now();
    if (this.pc) {
      const stuck = this.shakyAt !== null ? now - this.shakyAt > SHAKY_MS : this.status === "connecting" && now - this.startedAt > CONNECT_MS;
      if (stuck) this.redo();
    }
    this.reconcile();
    if (!this.present) return;
    if (this.repeat > 0) {
      this.repeat--;
      this.beacon();
    } else if ((this.micOn || this.pc) && now - this.beaconAt >= BEACON_MS) {
      this.beacon();
    }
  }

  /** Rời phòng: đóng cuộc gọi. Không báo gì thêm, lời chào rời phòng đã lo phần đó. */
  dispose() {
    this.closePeer();
    this.track = null;
    this.present = false;
  }

  // ----------------------------------------------------------------- nội bộ

  /** Người chơi vừa bật mic, hoặc người kia vừa vào lại: được thử lại từ đầu. */
  private fresh() {
    this.tries = 0;
    if (this.status === "failed") this.status = "idle";
  }

  private beacon() {
    this.beaconAt = this.now();
    this.opts.send({ t: "mic", on: this.micOn });
  }

  /** Báo tình trạng mic ngay, và nhắc lại một lần ở nhịp kế tiếp phòng khi tin đầu bị rớt. */
  private announce() {
    this.repeat = 1;
    this.beacon();
  }

  /** So điều mong muốn với điều đang có, rồi làm nốt phần còn thiếu. */
  private reconcile() {
    const wanted = this.micOn || this.peerMic;
    if (!wanted) {
      this.fresh();
      // Không ai bật mic nữa: chủ phòng đóng cuộc gọi và báo khách đóng theo.
      if (this.role === "host" && this.pc) {
        this.closePeer();
        this.opts.send({ t: "off" });
      }
      return;
    }
    if (this.pc || !this.present || this.status === "failed") return;
    if (this.role === "host") {
      void this.start();
      return;
    }
    // Khách không tự mời được: thiếu cuộc gọi thì xin chủ phòng, thưa thôi kẻo dồn tin.
    const now = this.now();
    if (now - this.wantAt < WANT_GAP_MS) return;
    this.wantAt = now;
    this.opts.send({ t: "want" });
  }

  /** (Chủ phòng) khách xin gọi lại, thường vì vừa tải lại trang hoặc cuộc gọi bên đó vừa hỏng. */
  private onWant() {
    if (!this.present) return;
    if (!this.micOn && !this.peerMic) {
      // Khách tưởng còn cuộc gọi (tin đóng bị rớt): nhắc lại.
      this.opts.send({ t: "off" });
      return;
    }
    if (this.pc && this.now() - this.startedAt < WANT_GAP_MS) return;
    if (this.status === "failed") this.tries = 0;
    void this.start();
  }

  /** (Chủ phòng) mở cuộc gọi mới và gửi lời mời. */
  private async start() {
    this.closePeer();
    const n = ++this.n;
    this.tries++;
    const pc = this.open(n);
    if (!pc) return;
    try {
      const tr = pc.addTransceiver("audio", { direction: "sendrecv" });
      this.sender = tr.sender;
      if (this.track) await tr.sender.replaceTrack(this.track);
      const offer = await pc.createOffer();
      if (pc !== this.pc) return;
      await pc.setLocalDescription(offer);
      if (pc !== this.pc) return;
      this.opts.send({ t: "offer", n, sdp: offer.sdp ?? "" });
    } catch {
      if (pc === this.pc) this.redo();
    }
  }

  /** (Khách) nhận lời mời của chủ phòng. */
  private async accept(n: number, sdp: string) {
    if (n < this.n || (n === this.n && this.pc)) return;
    this.closePeer();
    this.n = n;
    // Chủ phòng chủ động gọi lại sau khi mình đã thôi: mình cũng thử lại từ đầu.
    if (this.status === "failed") this.tries = 0;
    this.tries++;
    const pc = this.open(n);
    if (!pc) return;
    try {
      await pc.setRemoteDescription({ type: "offer", sdp });
      if (pc !== this.pc) return;
      this.drain(pc);
      const tr = pc.getTransceivers()[0];
      if (tr) {
        // Kênh tiếng do bên mời tạo ra mặc định chỉ nhận. Mở luôn chiều gửi để bật mic về sau khỏi bắt tay lại.
        tr.direction = "sendrecv";
        this.sender = tr.sender;
        if (this.track) await tr.sender.replaceTrack(this.track);
        if (pc !== this.pc) return;
      }
      const answer = await pc.createAnswer();
      if (pc !== this.pc) return;
      await pc.setLocalDescription(answer);
      if (pc !== this.pc) return;
      this.opts.send({ t: "answer", n, sdp: answer.sdp ?? "" });
    } catch {
      if (pc === this.pc) this.redo();
    }
  }

  /** (Chủ phòng) khách đã nhận lời. */
  private async finish(n: number, sdp: string) {
    const pc = this.pc;
    if (!pc || n !== this.n || this.answered) return;
    this.answered = true;
    try {
      await pc.setRemoteDescription({ type: "answer", sdp });
      if (pc === this.pc) this.drain(pc);
    } catch {
      if (pc === this.pc) this.redo();
    }
  }

  private onIce(n: number, c: RTCIceCandidateInit) {
    if (n < this.n) return;
    if (n === this.n && this.pc && this.ready) {
      void this.pc.addIceCandidate(c).catch(() => {});
      return;
    }
    // Tới sớm hơn lời mời hoặc lời nhận: giữ lại chờ.
    if (this.pending.length < PENDING_MAX) this.pending.push({ n, c });
  }

  /** Mô tả của bên kia đã đặt xong: nạp các đường đi tới sớm. */
  private drain(pc: PeerLike) {
    this.ready = true;
    const mine = this.pending.filter((p) => p.n === this.n);
    this.pending = this.pending.filter((p) => p.n > this.n);
    for (const p of mine) void pc.addIceCandidate(p.c).catch(() => {});
  }

  /** Tạo kết nối cho cuộc gọi `n`. Trình duyệt không có WebRTC thì báo hỏng và trả null. */
  private open(n: number): PeerLike | null {
    let pc: PeerLike;
    try {
      pc = this.opts.makePeer();
    } catch {
      this.status = "failed";
      this.opts.onChange();
      return null;
    }
    this.pc = pc;
    this.ready = false;
    this.answered = false;
    this.shakyAt = null;
    this.startedAt = this.now();
    this.status = "connecting";
    pc.onicecandidate = (e) => {
      if (pc === this.pc && e.candidate) this.opts.send({ t: "ice", n, c: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      if (pc === this.pc) this.opts.onTrack(e.track);
    };
    pc.onconnectionstatechange = () => {
      if (pc === this.pc) this.onState(pc.connectionState);
    };
    this.opts.onChange();
    return pc;
  }

  private onState(state: RTCPeerConnectionState) {
    if (state === "connected") {
      this.status = "connected";
      this.tries = 0;
      this.shakyAt = null;
    } else if (state === "disconnected") {
      // Thường tự hồi sau vài giây (đổi wifi, mạng nghẽn). Chờ một lúc rồi mới gọi lại.
      if (this.shakyAt === null) this.shakyAt = this.now();
      this.status = "connecting";
    } else if (state === "failed" || state === "closed") {
      this.redo();
      return;
    } else {
      return;
    }
    this.opts.onChange();
  }

  /** Cuộc gọi hiện tại không dùng được nữa: bỏ, rồi gọi lại nếu còn lượt. */
  private redo() {
    this.closePeer();
    if (this.tries >= MAX_TRIES) this.status = "failed";
    else this.reconcile();
    this.opts.onChange();
  }

  private closePeer() {
    const pc = this.pc;
    if (!pc) return;
    this.pc = null;
    this.sender = null;
    this.ready = false;
    this.answered = false;
    this.shakyAt = null;
    this.pending = this.pending.filter((p) => p.n > this.n);
    pc.onicecandidate = null;
    pc.ontrack = null;
    pc.onconnectionstatechange = null;
    pc.close();
    this.status = "idle";
    this.opts.onTrack(null);
  }
}
