/**
 * Voice của một máy trong phòng online: mở mic, phát tiếng người kia, và giữ cuộc gọi (`VoiceLink`).
 *
 * Tiếng nói đi thẳng giữa hai trình duyệt và được trình duyệt mã hóa sẵn; không máy chủ nào của game
 * nghe hay lưu lại. Mic chỉ mở khi người chơi tự bấm, và tắt mic là trả hẳn mic cho hệ điều hành.
 */
import type { RtcSignal } from "../net/protocol";
import type { Role } from "../net/room";
import { IceSource } from "./ice";
import { VoiceLink, type VoiceStatus } from "./link";

/** asking: đang chờ trình duyệt (và người chơi) cho phép dùng mic. */
export type MicState = "off" | "asking" | "on";

export interface VoiceState {
  mic: MicState;
  link: VoiceStatus;
  /** Người kia đang bật mic. */
  peerMic: boolean;
  /** Vì sao không bật được mic, để hiện cho người chơi. */
  micError: string | null;
}

export interface VoiceOptions {
  role: Role;
  send(sig: RtcSignal): void;
  change(state: VoiceState): void;
}

/** Chờ server trả máy chủ ICE tối đa ngần này, kẻo cuộc gọi bị giữ lại quá lâu (ms). */
const ICE_TIMEOUT_MS = 4000;
/** Số tin tín hiệu được giữ lại trong lúc chờ máy chủ ICE. */
const HELD_MAX = 128;

/** Hỏi server của game danh sách máy chủ ICE (STUN, và TURN nếu server có cấu hình). */
async function fetchIce(): Promise<unknown> {
  const res = await fetch("/apis/turn", { method: "POST", signal: AbortSignal.timeout(ICE_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`/apis/turn trả về ${res.status}`);
  return res.json();
}

/** Tiếng nói chỉ cần một kênh; nhờ trình duyệt khử vọng, lọc ồn và tự chỉnh âm lượng. */
const MIC: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };

function micError(e: unknown) {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Trình duyệt chưa cho game dùng mic. Hãy cho phép mic ở thanh địa chỉ rồi bấm lại.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Không tìm thấy mic nào trên máy này.";
  if (name === "NotReadableError") return "Mic đang bận hoặc bị hệ điều hành chặn.";
  return "Không bật được mic.";
}

export class Voice {
  private link: VoiceLink;
  private ice = new IceSource({ fetch: fetchIce });
  /** Tin tín hiệu đang chờ máy chủ ICE, theo đúng thứ tự tới. */
  private held: RtcSignal[] = [];
  private change: (state: VoiceState) => void;
  private stream: MediaStream | null = null;
  private audio: HTMLAudioElement | null = null;
  private mic: MicState = "off";
  private error: string | null = null;
  /** Tăng mỗi lần bật hoặc tắt mic, để bỏ kết quả xin quyền của lần bấm cũ. */
  private ticket = 0;
  private timer: ReturnType<typeof setInterval>;
  private disposed = false;

  constructor(opts: VoiceOptions) {
    this.change = opts.change;
    // `?ice=relay`: chỉ cho tiếng nói đi qua máy chủ chuyển tiếp, để kiểm tra TURN có chạy thật không.
    const relayOnly = new URLSearchParams(window.location.search).get("ice") === "relay";
    this.link = new VoiceLink({
      role: opts.role,
      send: opts.send,
      makePeer: () => new RTCPeerConnection({ iceServers: this.ice.servers, iceTransportPolicy: relayOnly ? "relay" : "all" }),
      onTrack: (track) => this.play(track),
      onChange: () => this.emit(),
    });
    this.timer = setInterval(() => this.tick(), 1000);
  }

  /** Bật mic (trình duyệt sẽ hỏi quyền ở lần đầu) hoặc tắt mic. */
  async toggleMic() {
    if (this.disposed || this.mic === "asking") return;
    if (this.mic === "on") {
      this.stopMic();
      this.error = null;
      this.emit();
      return;
    }
    if (typeof RTCPeerConnection === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      this.error = "Trình duyệt này chưa hỗ trợ nói chuyện trong game.";
      this.emit();
      return;
    }
    const ticket = ++this.ticket;
    this.mic = "asking";
    this.error = null;
    this.emit();
    try {
      // Lấy máy chủ ICE song song với lúc trình duyệt hỏi quyền mic, để cuộc gọi sắp tạo có sẵn TURN.
      const [stream] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: MIC, video: false }), this.ice.refresh()]);
      if (this.disposed || ticket !== this.ticket) {
        // Người chơi đã rời phòng trong lúc trình duyệt còn hỏi quyền: trả mic lại ngay.
        for (const t of stream.getTracks()) t.stop();
        return;
      }
      const track = stream.getAudioTracks()[0];
      if (!track) throw new DOMException("Không có kênh tiếng", "NotFoundError");
      this.stream = stream;
      // Rút mic hoặc hệ điều hành thu lại quyền giữa chừng.
      track.onended = () => {
        if (this.stream !== stream) return;
        this.stopMic();
        this.error = "Mic vừa bị ngắt. Bấm nút mic để bật lại.";
        this.emit();
      };
      this.mic = "on";
      this.link.setTrack(track);
    } catch (e) {
      if (this.disposed || ticket !== this.ticket) return;
      this.mic = "off";
      this.error = micError(e);
    }
    this.emit();
  }

  /** Người kia vừa có mặt trong phòng, hoặc vừa vắng. */
  setPresent(present: boolean) {
    this.link.setPresent(present);
  }

  receive(sig: RtcSignal) {
    if (this.disposed) return;
    // Tin sắp dẫn tới một cuộc gọi mới thì chờ lấy xong máy chủ ICE đã, kẻo cuộc gọi được tạo mà thiếu TURN.
    // Đã giữ một tin thì giữ luôn các tin sau, để chúng tới `VoiceLink` đúng thứ tự.
    const calls = sig.t === "offer" || sig.t === "want" || (sig.t === "mic" && sig.on);
    if (this.held.length === 0 && (!calls || this.ice.fresh)) {
      this.link.receive(sig);
      return;
    }
    if (this.held.length >= HELD_MAX) return;
    this.held.push(sig);
    if (this.held.length === 1) void this.ice.refresh().then(() => this.release());
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.held = [];
    clearInterval(this.timer);
    this.stopMic();
    this.link.dispose();
    this.unwait();
    this.audio = null;
  }

  private tick() {
    this.link.tick();
    // Đang dùng voice thì giữ cho khóa TURN luôn mới, để lần gọi lại nào cũng có khóa còn hạn dài.
    const active = this.mic !== "off" || this.link.status !== "idle";
    if (active && !this.ice.fresh) void this.ice.refresh();
  }

  private release() {
    const held = this.held;
    this.held = [];
    if (this.disposed) return;
    for (const sig of held) this.link.receive(sig);
  }

  private emit() {
    if (this.disposed) return;
    this.change({ mic: this.mic, link: this.link.status, peerMic: this.link.peerMic, micError: this.error });
  }

  private stopMic() {
    this.ticket++;
    const stream = this.stream;
    this.stream = null;
    this.mic = "off";
    if (stream) {
      for (const t of stream.getTracks()) {
        t.onended = null;
        t.stop();
      }
    }
    this.link.setTrack(null);
  }

  /**
   * Phát tiếng người kia qua thẻ audio chứ không qua Web Audio: đó là đường mà trình duyệt chắc chắn
   * đưa vào bộ khử vọng, để tiếng họ không vọng ngược vào mic của mình.
   */
  private play(track: MediaStreamTrack | null) {
    if (!track) {
      if (this.audio) this.audio.srcObject = null;
      return;
    }
    if (this.disposed) return;
    const audio = (this.audio ??= new Audio());
    audio.autoplay = true;
    audio.srcObject = new MediaStream([track]);
    this.resume();
  }

  private resume = () => {
    this.unwait();
    // Trình duyệt chặn tự phát tiếng khi trang chưa được bấm lần nào: thử lại ở thao tác kế tiếp.
    void this.audio?.play().catch(() => {
      if (this.disposed || !this.audio?.srcObject) return;
      window.addEventListener("pointerdown", this.resume, { once: true });
      window.addEventListener("keydown", this.resume, { once: true });
    });
  };

  private unwait() {
    window.removeEventListener("pointerdown", this.resume);
    window.removeEventListener("keydown", this.resume);
  }
}
