/**
 * Giao thức chơi online 2 người của Cooking Chaos.
 *
 * Mô hình "chủ phòng nắm quyền": máy chủ phòng chạy `Sim` y như chơi một máy, máy khách chỉ
 * gửi phím bấm của mình lên và nhận về ảnh chụp trạng thái (snapshot) để vẽ. Mọi tin nhắn đều
 * là JSON thuần, đi qua một kênh phát sóng chung của phòng (xem `transport.ts`).
 */
import type { ChefInput, SimEvent, TargetRef } from "../types";
import { decodeTarget, encodeTarget, type Snapshot } from "./snapshot";

/** Tăng số này khi đổi định dạng tin nhắn: hai máy khác phiên bản sẽ từ chối ghép phòng. */
export const NET_VERSION = 5;

/** Số snapshot chủ phòng gửi mỗi giây. */
export const SNAP_HZ = 15;
/** Khách gửi lại input hiện tại sau ngần này giây dù không đổi phím, để chủ phòng biết còn sống. */
export const INPUT_KEEPALIVE = 0.2;
/** Khoảng cách tối thiểu giữa hai lần gửi input (tay cầm analog đổi giá trị liên tục). */
export const INPUT_MIN_GAP = 1 / 30;

/** Nhịp hỏi thăm trong phòng chờ (ms). */
export const PING_MS = 2000;
/** Im lặng quá ngần này thì coi như người kia đã rớt mạng (ms). */
export const LOST_MS = 6000;
/** Trong trận, im lặng quá ngần này thì báo "đang chờ" cho người chơi biết (ms). */
export const STALL_MS = 2500;
/** Khách chờ chủ phòng tối đa ngần này rồi tự về bản đồ (ms). */
export const HOST_GONE_MS = 12000;
/** Khách chờ lời chào của chủ phòng tối đa ngần này khi nhập mã (ms). */
export const JOIN_TIMEOUT_MS = 8000;
/**
 * Khách đã xin tạm dừng (thường là vì chuyển sang tab khác) thì được im lặng lâu ngần này mới bị
 * coi là mất (ms): trình duyệt chỉ cho tab ẩn lâu chạy timer mỗi phút một lần.
 */
export const AWAY_MS = 150_000;
/** Nhịp của chính máy này trễ quá ngần này nghĩa là tab vừa bị trình duyệt cho ngủ (ms). */
export const STARVED_MS = 3000;

// ------------------------------------------------------------------ mã phòng

/** Bỏ các ký tự dễ nhầm khi đọc cho nhau nghe: 0/O, 1/I/L. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;

export function makeRoomCode(rand: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return code;
}

/** Chuẩn hóa mã người chơi gõ vào (bỏ khoảng trắng, gạch nối, viết hoa). Sai định dạng thì trả null. */
export function normalizeRoomCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

export function makeClientId(rand: () => number = Math.random): string {
  let id = "";
  for (let i = 0; i < 10; i++) id += Math.floor(rand() * 36).toString(36);
  return id;
}

// ------------------------------------------------------------ trạng thái phòng

export type Phase = "lobby" | "countdown" | "play" | "paused" | "results";

/** Trạng thái phòng do chủ phòng quyết định, khách chỉ làm theo. */
export interface RoomState {
  /** Màn đang chọn (chỉ số trong LEVELS). */
  level: number;
  /** Chủ phòng đang mở thẻ giới thiệu màn. */
  intro: boolean;
  /** [đầu bếp chủ phòng, đầu bếp khách]. */
  skins: [string, string];
  phase: Phase;
  /** Tăng mỗi lần bắt đầu một trận, để tin nhắn của trận cũ không lọt sang trận mới. */
  round: number;
  seed: number;
  /** Ai bấm tạm dừng: 0 chủ phòng, 1 khách, -1 không ai (hoặc tạm dừng vì rớt mạng). */
  pausedBy: number;
}

export const PHASES: Phase[] = ["lobby", "countdown", "play", "paused", "results"];

// --------------------------------------------------------------------- input

/**
 * [seq, mx*100, mz*100, số lần bấm Lấy, số lần bấm Làm, số lần bấm Lướt, đích nhắm ở lần bấm gần nhất].
 * Đích nhắm là thứ đầu bếp đang chĩa vào trên màn hình của khách lúc bấm (mã hóa như trong snapshot).
 */
export type InputWire = [number, number, number, number, number, number, number?];

/**
 * Phía khách: gom phím bấm thành tin nhắn. Phím "nhấn một lần" được gửi dưới dạng bộ đếm tăng dần,
 * nhờ vậy gửi lặp hay rớt một tin cũng không làm mất hoặc nhân đôi cú bấm.
 */
export class InputSender {
  private counts = [0, 0, 0];
  private aim = 0;
  private last: InputWire | null = null;
  private sinceSend = Infinity;

  reset() {
    this.counts = [0, 0, 0];
    this.aim = 0;
    this.last = null;
    this.sinceSend = Infinity;
  }

  /**
   * Gọi mỗi khung hình với input vừa đọc. `aim` là thứ đầu bếp đang nhắm trên màn hình của mình,
   * được ghi lại đúng lúc bấm Lấy/Làm. Trả về tin cần gửi, hoặc null nếu chưa cần.
   */
  update(input: ChefInput, seq: number, dt: number, aim: TargetRef | null = null): InputWire | null {
    if (input.grab) this.counts[0]++;
    if (input.work) this.counts[1]++;
    if (input.dash) this.counts[2]++;
    if (input.grab || input.work) this.aim = encodeTarget(aim);
    this.sinceSend += dt;
    const mx = Math.round(Math.max(-1, Math.min(1, input.mx)) * 100);
    const mz = Math.round(Math.max(-1, Math.min(1, input.mz)) * 100);
    const l = this.last;
    const changed = !l || l[1] !== mx || l[2] !== mz || l[3] !== this.counts[0] || l[4] !== this.counts[1] || l[5] !== this.counts[2];
    if (changed ? this.sinceSend < INPUT_MIN_GAP : this.sinceSend < INPUT_KEEPALIVE) return null;
    this.last = [seq, mx, mz, this.counts[0], this.counts[1], this.counts[2], this.aim];
    this.sinceSend = 0;
    return this.last;
  }
}

/** Tin input cũ hơn tin mới nhất trong khoảng ngần này bước (10 giây) được coi là tới trễ, không phải khách chơi lại. */
const STALE_SPAN = 600;

/** Phía chủ phòng: giữ input mới nhất của khách và phát lại cho mô phỏng, mỗi bước một lần. */
export class RemoteInput {
  private mx = 0;
  private mz = 0;
  private seen = [0, 0, 0];
  private pending = [0, 0, 0];
  /** Đích nhắm khách gửi kèm cú bấm gần nhất; undefined nếu khách không gửi. */
  private aim: TargetRef | null | undefined = undefined;
  private seq = -1;
  private since = 0;
  private quiet = 0;
  /** Tin kế tiếp chỉ dùng để lấy mốc bộ đếm, không sinh ra cú bấm nào. */
  private rebase = false;

  /** Đầu trận: hai bên cùng đếm từ 0. */
  reset() {
    this.resync();
    this.seen = [0, 0, 0];
    this.rebase = false;
  }

  /**
   * Khách vừa mất tín hiệu, vừa có lại, hoặc vừa vào lại phòng: mình không còn biết bộ đếm của họ
   * đang ở đâu. Cho đầu bếp đứng yên, bỏ các cú bấm còn chờ, và lấy tin kế tiếp làm mốc mới.
   */
  resync() {
    this.mx = 0;
    this.mz = 0;
    this.pending = [0, 0, 0];
    this.aim = undefined;
    this.seq = -1;
    this.since = 0;
    this.quiet = 0;
    this.rebase = true;
  }

  receive(d: InputWire) {
    if (!Array.isArray(d) || d.length < 6 || d.some((n) => typeof n !== "number" || !Number.isFinite(n))) return;
    // Tin tới sai thứ tự (cũ hơn tin đã nhận) thì bỏ: nếu nhận, bộ đếm phím sẽ lùi rồi tiến lại và một
    // cú bấm bị tính thành hai. Số thứ tự lùi hẳn một quãng dài thì là khách vừa bắt đầu lại từ đầu.
    if (d[0] < this.seq && this.seq - d[0] < STALE_SPAN) return;
    this.mx = Math.max(-1, Math.min(1, d[1] / 100));
    this.mz = Math.max(-1, Math.min(1, d[2] / 100));
    const counts = [d[3], d[4], d[5]];
    for (let i = 0; i < 3; i++) {
      const delta = counts[i] - this.seen[i];
      // Bộ đếm lùi hoặc nhảy vọt nghĩa là khách vừa vào lại: lấy mốc mới, không bấm hộ.
      if (!this.rebase && delta > 0 && delta <= 8) this.pending[i] = Math.min(4, this.pending[i] + delta);
      this.seen[i] = counts[i];
    }
    this.rebase = false;
    const aim = d[6];
    this.aim = aim === undefined || !Number.isInteger(aim) ? undefined : decodeTarget(aim);
    this.seq = d[0];
    this.since = 0;
    this.quiet = 0;
  }

  /** Input cho bước mô phỏng kế tiếp. Mỗi cú bấm chỉ được trả về đúng một lần. */
  read(): ChefInput {
    this.since++;
    // Mất tín hiệu quá nửa giây thì cho đầu bếp đứng yên, không để chạy mãi vào tường.
    if (++this.quiet > 30) {
      this.mx = 0;
      this.mz = 0;
    }
    const take = (i: number) => {
      if (this.pending[i] <= 0) return false;
      this.pending[i]--;
      return true;
    };
    const out: ChefInput = { mx: this.mx, mz: this.mz, grab: take(0), work: take(1), dash: take(2) };
    if ((out.grab || out.work) && this.aim !== undefined) out.aim = this.aim;
    return out;
  }

  /**
   * Bước dự đoán của khách mà mô phỏng đã "đuổi kịp": tin input mới nhất mang số bước `seq`,
   * mỗi bước mô phỏng áp input đó thêm một lần. Khách dùng số này để so vị trí dự đoán với vị trí thật.
   */
  get ack() {
    return this.seq < 0 ? -1 : this.seq + this.since;
  }
}

// ---------------------------------------------------------------------- voice

/**
 * Tín hiệu bắt tay cho voice (WebRTC). Tiếng nói đi thẳng giữa hai máy; kênh phòng chỉ chở mấy tin
 * này để hai máy tìm thấy nhau. `n` là số thứ tự cuộc gọi do chủ phòng cấp: tin của cuộc gọi cũ bị bỏ.
 */
export type RtcSignal =
  /** Mic của mình đang bật hay tắt. Được gửi lại định kỳ vì kênh có thể rớt tin. */
  | { t: "mic"; on: boolean }
  /** (Khách) xin chủ phòng gọi lại. */
  | { t: "want" }
  /** (Chủ phòng) mời nối. */
  | { t: "offer"; n: number; sdp: string }
  /** (Khách) nhận lời. */
  | { t: "answer"; n: number; sdp: string }
  /** Một đường đi có thể dùng để nối hai máy. */
  | { t: "ice"; n: number; c: RTCIceCandidateInit }
  /** (Chủ phòng) đóng cuộc gọi. */
  | { t: "off" };

/** Mô tả cuộc gọi chỉ có tiếng dài chừng vài nghìn ký tự; dài hơn hẳn thì không phải do game gửi. */
const SDP_MAX = 20_000;
const CANDIDATE_MAX = 1024;

export function isRtcSignal(v: unknown): v is RtcSignal {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  switch (s.t) {
    case "mic":
      return typeof s.on === "boolean";
    case "want":
    case "off":
      return true;
    case "offer":
    case "answer":
      return isNum(s.n) && typeof s.sdp === "string" && s.sdp.length > 0 && s.sdp.length <= SDP_MAX;
    case "ice": {
      if (!isNum(s.n) || typeof s.c !== "object" || s.c === null) return false;
      const c = (s.c as Record<string, unknown>).candidate;
      return typeof c === "string" && c.length <= CANDIDATE_MAX;
    }
    default:
      return false;
  }
}

// ------------------------------------------------------------------- tin nhắn

export interface SnapMsg {
  k: "snap";
  from: string;
  /** Trận mà snapshot này thuộc về. */
  r: number;
  /** Bước dự đoán của khách đã được tính vào snapshot (xem RemoteInput.ack). */
  a: number;
  d: Snapshot;
  ev: SimEvent[];
}

export type NetMsg =
  | { k: "hello"; from: string; v: number; skin: string }
  | { k: "welcome"; from: string; to: string; state: RoomState }
  | { k: "full"; from: string; to: string }
  | { k: "version"; from: string; to: string }
  /** Chủ phòng báo trạng thái phòng. Có `t` nghĩa là đang trả lời một tin ping. */
  | { k: "state"; from: string; state: RoomState; t?: number }
  /** Khách hỏi thăm định kỳ. `rtt` là độ trễ khứ hồi khách đo được ở lần trước. */
  | { k: "ping"; from: string; t: number; rtt?: number }
  | { k: "skin"; from: string; skin: string }
  | { k: "in"; from: string; r: number; d: InputWire }
  | SnapMsg
  /** Khách xin tạm dừng hoặc chơi tiếp. */
  | { k: "pause"; from: string; on: boolean }
  /** Tín hiệu bắt tay cho voice, đi cả hai chiều. */
  | { k: "rtc"; from: string; d: RtcSignal }
  | { k: "bye"; from: string };

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function isRoomState(v: unknown): v is RoomState {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    isNum(s.level) &&
    typeof s.intro === "boolean" &&
    Array.isArray(s.skins) &&
    s.skins.length === 2 &&
    isStr(s.skins[0]) &&
    isStr(s.skins[1]) &&
    PHASES.includes(s.phase as Phase) &&
    isNum(s.round) &&
    isNum(s.seed) &&
    isNum(s.pausedBy)
  );
}

/**
 * Kiểm tra hình dạng một tin nhắn từ mạng. Kênh phát sóng là kênh công khai nên không tin bất cứ
 * thứ gì gửi tới: tin sai dạng bị bỏ qua thay vì làm hỏng trận đấu.
 */
export function parseMsg(raw: unknown): NetMsg | null {
  if (typeof raw !== "object" || raw === null) return null;
  const m = raw as Record<string, unknown>;
  if (!isStr(m.from)) return null;
  switch (m.k) {
    case "hello":
      return isNum(m.v) && isStr(m.skin) ? (raw as NetMsg) : null;
    case "welcome":
      return isStr(m.to) && isRoomState(m.state) ? (raw as NetMsg) : null;
    case "full":
    case "version":
      return isStr(m.to) ? (raw as NetMsg) : null;
    case "state":
      return isRoomState(m.state) && (m.t === undefined || isNum(m.t)) ? (raw as NetMsg) : null;
    case "ping":
      return isNum(m.t) && (m.rtt === undefined || isNum(m.rtt)) ? (raw as NetMsg) : null;
    case "skin":
      return isStr(m.skin) ? (raw as NetMsg) : null;
    case "in":
      return isNum(m.r) && Array.isArray(m.d) ? (raw as NetMsg) : null;
    case "snap":
      return isNum(m.r) && isNum(m.a) && typeof m.d === "object" && m.d !== null && Array.isArray(m.ev) ? (raw as NetMsg) : null;
    case "pause":
      return typeof m.on === "boolean" ? (raw as NetMsg) : null;
    case "rtc":
      return isRtcSignal(m.d) ? (raw as NetMsg) : null;
    case "bye":
      return raw as NetMsg;
    default:
      return null;
  }
}
