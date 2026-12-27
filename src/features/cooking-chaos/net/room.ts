import type { SimEvent } from "../types";
import {
  AWAY_MS,
  HOST_GONE_MS,
  JOIN_TIMEOUT_MS,
  LOST_MS,
  NET_VERSION,
  PING_MS,
  STALL_MS,
  STARVED_MS,
  makeClientId,
  parseMsg,
  type InputWire,
  type NetMsg,
  type RoomState,
  type RtcSignal,
  type SnapMsg,
} from "./protocol";
import type { Snapshot } from "./snapshot";
import type { Transport } from "./transport";

export type Role = "host" | "guest";
/** Vì sao phòng đóng lại mà không phải do mình bấm rời. */
export type CloseReason = "not-found" | "full" | "version" | "host-left" | "host-lost" | "error";
export type PeerChange = "joined" | "left" | "lost";

export interface RoomHooks {
  /** Có gì đó để hiển thị vừa đổi (kết nối, người chơi, độ trễ...). */
  change(): void;
  /** (Khách) chủ phòng vừa đổi trạng thái phòng. `prev` là null ở lần đầu, ngay khi vào phòng. */
  state?(next: RoomState, prev: RoomState | null): void;
  /** (Chủ phòng) khách vừa vào, vừa rời, hoặc vừa mất tín hiệu. */
  peer?(present: boolean, why: PeerChange): void;
  /** (Chủ phòng) phím bấm của khách. */
  input?(round: number, d: InputWire): void;
  /** (Khách) snapshot từ chủ phòng. */
  snap?(msg: SnapMsg): void;
  /** (Chủ phòng) khách xin tạm dừng hoặc chơi tiếp. */
  pause?(on: boolean): void;
  /** Tín hiệu voice từ người chơi kia. */
  signal?(d: RtcSignal): void;
  closed?(reason: CloseReason): void;
}

export interface RoomOptions {
  role: Role;
  code: string;
  transport: Transport;
  hooks: RoomHooks;
  /** Đầu bếp mình muốn dùng. */
  skin: string;
  /** Danh sách đầu bếp hợp lệ, để chủ phòng xử lý khi hai người chọn trùng. */
  skins: string[];
  /** (Chủ phòng) màn đang chọn lúc tạo phòng. */
  level?: number;
  id?: string;
  now?: () => number;
  /** Tự chạy nhịp bằng setInterval. Test tắt đi để tự gọi tick(). */
  autoTick?: boolean;
}

const same = (a: RoomState, b: RoomState) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Một phòng chơi online, nhìn từ một máy. Lo phần bắt tay (khách chào, chủ phòng nhận), giữ
 * trạng thái phòng do chủ phòng quyết định, và theo dõi xem người kia còn đó không bằng nhịp
 * hỏi thăm. Không biết gì về luật chơi: `Game` nối các hook ở đây vào trận đấu.
 */
export class Room {
  readonly role: Role;
  readonly code: string;
  readonly id: string;
  status: "connecting" | "open" | "closed" = "connecting";
  /** Người chơi kia đang có mặt và còn tín hiệu. */
  peer = false;
  /** Độ trễ khứ hồi đo được (ms), null khi chưa đo. */
  rtt: number | null = null;
  /** (Khách) chủ phòng đang im lặng lâu bất thường. */
  waiting = false;
  /** Kênh truyền đang rớt, thư viện đang tự nối lại. */
  linkDown = false;
  state: RoomState;

  private transport: Transport;
  private hooks: RoomHooks;
  private skins: string[];
  private mySkin: string;
  private now: () => number;
  private peerId: string | null = null;
  private opened = false;
  private lastHeard = 0;
  private lastPing = -Infinity;
  private lastHello = -Infinity;
  private lastTick = 0;
  private joinStart = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(opts: RoomOptions) {
    this.role = opts.role;
    this.code = opts.code;
    this.id = opts.id ?? makeClientId();
    this.transport = opts.transport;
    this.hooks = opts.hooks;
    this.skins = opts.skins;
    this.mySkin = opts.skin;
    this.now = opts.now ?? (() => performance.now());
    this.state = {
      level: opts.level ?? 0,
      intro: false,
      skins: [opts.skin, this.fitSkin("", opts.skin)],
      phase: "lobby",
      round: 0,
      seed: 0,
      pausedBy: -1,
    };
    if (opts.autoTick !== false) this.timer = setInterval(() => this.tick(), 250);
  }

  /** Vào kênh của phòng. Thất bại thì phòng tự đóng và báo qua hook `closed`. */
  async open() {
    this.transport.onMessage = (raw) => this.receive(raw);
    this.transport.onStatus = (status) => {
      this.linkDown = status === "down";
      this.hooks.change();
    };
    try {
      await this.transport.open();
    } catch {
      this.close("error");
      return;
    }
    if (this.status === "closed") return;
    this.opened = true;
    this.joinStart = this.lastTick = this.now();
    if (this.role === "host") {
      this.status = "open";
      this.hooks.change();
    } else {
      this.hello();
    }
  }

  // ------------------------------------------------------------- chủ phòng

  /** (Chủ phòng) đổi trạng thái phòng và báo ngay cho khách. */
  setState(patch: Partial<RoomState>) {
    if (this.role !== "host" || this.status === "closed") return;
    this.state = { ...this.state, ...patch };
    if (this.peerId) this.send({ k: "state", from: this.id, state: this.state });
    this.hooks.change();
  }

  sendSnap(round: number, ack: number, d: Snapshot, ev: SimEvent[]) {
    if (this.role !== "host" || !this.peer) return;
    this.send({ k: "snap", from: this.id, r: round, a: ack, d, ev });
  }

  // ------------------------------------------------------------------ khách

  sendInput(round: number, d: InputWire) {
    if (this.role !== "guest" || this.status !== "open") return;
    this.send({ k: "in", from: this.id, r: round, d });
  }

  requestPause(on: boolean) {
    if (this.role !== "guest" || this.status !== "open") return;
    this.send({ k: "pause", from: this.id, on });
  }

  // ------------------------------------------------------------------ chung

  /** Đổi đầu bếp của mình. Chủ phòng là người quyết định cuối cùng nếu hai bên chọn trùng. */
  setSkin(skin: string) {
    this.mySkin = skin;
    if (this.role === "host") {
      this.setState({ skins: [skin, this.fitSkin(this.state.skins[1], skin)] });
    } else if (this.status === "open") {
      this.send({ k: "skin", from: this.id, skin });
    }
  }

  /** Gửi tín hiệu voice cho người chơi kia. Chưa có ai trong phòng thì bỏ. */
  sendSignal(d: RtcSignal) {
    if (this.status !== "open" || !this.peerId) return;
    this.send({ k: "rtc", from: this.id, d });
  }

  /** Vị trí đầu bếp của mình trong trận: chủ phòng là 0, khách là 1. */
  get seat() {
    return this.role === "host" ? 0 : 1;
  }

  /** Rời phòng, có báo cho người kia. */
  leave() {
    if (this.status === "open") this.send({ k: "bye", from: this.id });
    this.close(null);
  }

  /** Nhịp 4 lần mỗi giây: chào lại, hỏi thăm, và phát hiện người kia im lặng quá lâu. */
  tick() {
    if (this.status === "closed" || !this.opened) return;
    const now = this.now();
    // Tab ẩn lâu (hoặc máy vừa ngủ dậy) thì trình duyệt chỉ cho timer chạy mỗi phút một lần. Lúc đó
    // chính máy này mới là bên im lặng: cho người kia một lượt thời gian mới thay vì kết luận họ mất.
    if (now - this.lastTick > STARVED_MS) this.lastHeard = now;
    this.lastTick = now;
    if (this.role === "host") {
      // Khách xin tạm dừng thường là vì chuyển sang tab khác: tab ẩn hỏi thăm rất thưa, đừng vội báo rớt mạng.
      const patience = this.state.phase === "paused" && this.state.pausedBy === 1 ? AWAY_MS : LOST_MS;
      if (this.peer && now - this.lastHeard > patience) {
        this.peer = false;
        this.hooks.peer?.(false, "lost");
        this.hooks.change();
      }
      return;
    }
    if (this.status === "connecting") {
      if (now - this.joinStart > JOIN_TIMEOUT_MS) this.close("not-found");
      else if (now - this.lastHello >= 1000) this.hello();
      return;
    }
    const silent = now - this.lastHeard;
    if (silent > HOST_GONE_MS) {
      this.close("host-lost");
      return;
    }
    // Trong trận snapshot về liên tục nên im lặng vài giây đã là bất thường; ở phòng chờ thì
    // chỉ có nhịp hỏi thăm thưa thớt.
    const live = this.state.phase === "play" || this.state.phase === "countdown";
    const waiting = silent > (live ? STALL_MS : LOST_MS);
    if (waiting !== this.waiting) {
      this.waiting = waiting;
      this.hooks.change();
    }
    if (now - this.lastPing >= PING_MS) this.ping();
  }

  // ----------------------------------------------------------------- nội bộ

  private send(msg: NetMsg) {
    this.transport.send(msg);
  }

  private hello() {
    this.lastHello = this.now();
    this.send({ k: "hello", from: this.id, v: NET_VERSION, skin: this.mySkin });
  }

  private ping() {
    this.lastPing = this.now();
    this.send({ k: "ping", from: this.id, t: this.lastPing, rtt: this.rtt ?? undefined });
  }

  /** Đầu bếp gần với ý muốn nhất mà không trùng với `taken`. */
  private fitSkin(wanted: string, taken: string) {
    if (this.skins.includes(wanted) && wanted !== taken) return wanted;
    return this.skins.find((s) => s !== taken) ?? wanted;
  }

  private close(reason: CloseReason | null) {
    if (this.status === "closed") return;
    this.status = "closed";
    this.peer = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.transport.onMessage = null;
    this.transport.onStatus = null;
    this.transport.close();
    if (reason) this.hooks.closed?.(reason);
  }

  private receive(raw: unknown) {
    if (this.status === "closed") return;
    const m = parseMsg(raw);
    if (!m || m.from === this.id) return;
    if (this.role === "host") this.hostReceive(m);
    else this.guestReceive(m);
  }

  private hostReceive(m: NetMsg) {
    if (m.k === "hello") {
      if (m.v !== NET_VERSION) {
        this.send({ k: "version", from: this.id, to: m.from });
        return;
      }
      // Phòng chỉ có hai chỗ. Khách cũ chào lại (vừa tải lại trang, vừa có mạng lại) thì nhận lại.
      if (this.peer && this.peerId !== m.from) {
        this.send({ k: "full", from: this.id, to: m.from });
        return;
      }
      this.peerId = m.from;
      this.lastHeard = this.now();
      this.state = { ...this.state, skins: [this.state.skins[0], this.fitSkin(m.skin, this.state.skins[0])] };
      this.send({ k: "welcome", from: this.id, to: m.from, state: this.state });
      if (!this.peer) {
        this.peer = true;
        this.hooks.peer?.(true, "joined");
      }
      this.hooks.change();
      return;
    }
    if (m.from !== this.peerId) {
      // Người lạ (hoặc khách cũ đã bị thay chỗ) còn hỏi thăm: báo để họ khỏi chờ.
      if (m.k === "ping") this.send({ k: "full", from: this.id, to: m.from });
      return;
    }
    if (m.k === "bye") {
      this.peerId = null;
      this.rtt = null;
      if (this.peer) {
        this.peer = false;
        this.hooks.peer?.(false, "left");
      }
      this.hooks.change();
      return;
    }
    this.lastHeard = this.now();
    if (!this.peer) {
      // Khách chỉ chập chờn mạng một lúc rồi có tín hiệu lại.
      this.peer = true;
      this.hooks.peer?.(true, "joined");
      this.hooks.change();
    }
    switch (m.k) {
      case "ping":
        if (m.rtt !== undefined && m.rtt !== this.rtt) {
          this.rtt = m.rtt;
          this.hooks.change();
        }
        this.send({ k: "state", from: this.id, state: this.state, t: m.t });
        break;
      case "skin": {
        const skin = this.fitSkin(m.skin, this.state.skins[0]);
        this.setState({ skins: [this.state.skins[0], skin] });
        break;
      }
      case "in":
        this.hooks.input?.(m.r, m.d);
        break;
      case "pause":
        this.hooks.pause?.(m.on);
        break;
      case "rtc":
        this.hooks.signal?.(m.d);
        break;
    }
  }

  private guestReceive(m: NetMsg) {
    if ((m.k === "full" || m.k === "version") && m.to === this.id) {
      this.close(m.k);
      return;
    }
    if (this.status === "connecting") {
      if (m.k !== "welcome" || m.to !== this.id) return;
      this.peerId = m.from;
      this.peer = true;
      this.status = "open";
      this.lastHeard = this.now();
      this.state = m.state;
      this.hooks.state?.(m.state, null);
      this.hooks.change();
      this.ping();
      return;
    }
    if (m.from !== this.peerId) return;
    if (m.k === "bye") {
      this.close("host-left");
      return;
    }
    const now = this.now();
    this.lastHeard = now;
    switch (m.k) {
      case "welcome":
      case "state": {
        if (m.k === "state" && m.t !== undefined) this.rtt = Math.max(0, Math.round(now - m.t));
        const prev = this.state;
        this.state = m.state;
        if (!same(prev, m.state)) this.hooks.state?.(m.state, prev);
        this.hooks.change();
        break;
      }
      case "snap":
        this.hooks.snap?.(m);
        break;
      case "rtc":
        this.hooks.signal?.(m.d);
        break;
    }
  }
}
