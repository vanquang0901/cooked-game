import { useSyncExternalStore } from "react";
import type { ChaosId, RecipeId } from "./types";
import type { VoiceStatus } from "./voice/link";
import type { MicState } from "./voice/voice";

/** lands: bản đồ hành trình chọn vùng đất. map: các màn của vùng đang chọn. */
export type Screen = "boot" | "menu" | "lands" | "map" | "intro" | "countdown" | "playing" | "paused" | "results";
/** solo: một người. duo: hai người chung bàn phím. online: hai người hai máy, qua mạng. */
export type Mode = "solo" | "duo" | "online";

export interface HudOrder {
  id: number;
  recipe: RecipeId;
  frac: number;
  vip: boolean;
}

export interface LevelRecord {
  stars: number;
  best: number;
}

export interface Progress {
  solo: Record<string, LevelRecord>;
  duo: Record<string, LevelRecord>;
}

/** Kỷ lục chơi online lưu chung với chế độ đôi: cùng mốc sao và cùng nhịp đơn hàng. */
export const recordKey = (mode: Mode): keyof Progress => (mode === "solo" ? "solo" : "duo");

/** Trạng thái phòng chơi online, phần mà menu và HUD cần biết. */
export interface NetHud {
  /** off: chưa ở trong phòng nào. */
  status: "off" | "connecting" | "open";
  role: "host" | "guest" | null;
  code: string;
  /** Người chơi kia đang có mặt. */
  peer: boolean;
  /** [đầu bếp chủ phòng, đầu bếp khách]. */
  skins: [string, string];
  /** Độ trễ khứ hồi giữa hai máy (ms). */
  rtt: number | null;
  /** Máy mình đang rớt khỏi kênh, đang tự nối lại. */
  linkDown: boolean;
  /** (Khách) chủ phòng đang im lặng lâu bất thường. */
  waiting: boolean;
  /** (Chủ phòng) khách rớt mạng giữa trận, đang chờ quyết định. */
  peerLost: boolean;
  /** Ai bấm tạm dừng: 0 chủ phòng, 1 khách, -1 không ai. */
  pausedBy: number;
  /** Lỗi khi tạo hoặc vào phòng. */
  error: string | null;
  /** Lời nhắn sau khi phòng đóng (chủ phòng rời, mất kết nối...). */
  notice: string | null;
  /** Mic của mình. asking: đang chờ trình duyệt cho phép. */
  mic: MicState;
  /** Cuộc gọi voice giữa hai máy. */
  voice: VoiceStatus;
  /** Người chơi kia đang bật mic. */
  peerMic: boolean;
  /** Vì sao không bật được mic. */
  micError: string | null;
}

export const NET_OFF: NetHud = {
  status: "off",
  role: null,
  code: "",
  peer: false,
  skins: ["cat", "frog"],
  rtt: null,
  linkDown: false,
  waiting: false,
  peerLost: false,
  pausedBy: -1,
  error: null,
  notice: null,
  mic: "off",
  voice: "idle",
  peerMic: false,
  micError: null,
};

export interface Result {
  score: number;
  stars: number;
  goals: [number, number, number];
  served: number;
  failed: number;
  tips: number;
  bestCombo: number;
  thiefScared: number;
  best: number;
  newBest: boolean;
  /** Còn màn kế tiếp trong vùng và đã đủ sao để mở. */
  hasNext: boolean;
  /** Vừa qua màn cuối của vùng đất. */
  landDone: boolean;
}

export interface HudState {
  screen: Screen;
  mode: Mode;
  levelIndex: number;
  skins: [string, string];
  time: number;
  score: number;
  combo: number;
  orders: HudOrder[];
  plates: { clean: number; dirty: number; washing: number; total: number };
  chaos: { id: ChaosId; frac: number } | null;
  /** Tăng mỗi lần có sự kiện hỗn loạn mới, để banner chạy lại hiệu ứng. */
  chaosSeq: number;
  /** Tình trạng căn bếp biến đổi của màn: nhãn hiện ở góc, `warn` là sắp xảy ra hoặc đang diễn ra. */
  twist: { label: string; warn: boolean; color: string } | null;
  countdown: number;
  goals: [number, number, number];
  result: Result | null;
  muted: boolean;
  icons: Record<string, string>;
  progress: Progress;
  net: NetHud;
}

const initial: HudState = {
  screen: "boot",
  mode: "solo",
  levelIndex: 0,
  skins: ["cat", "frog"],
  time: 0,
  score: 0,
  combo: 0,
  orders: [],
  plates: { clean: 0, dirty: 0, washing: 0, total: 0 },
  chaos: null,
  chaosSeq: 0,
  twist: null,
  countdown: -1,
  goals: [0, 0, 0],
  result: null,
  muted: false,
  icons: {},
  progress: { solo: {}, duo: {} },
  net: NET_OFF,
};

let state = initial;
const listeners = new Set<() => void>();

/**
 * Kho trạng thái nhỏ cho HUD và menu. Vòng lặp game ghi vào đây khoảng 10 lần mỗi giây
 * (và ngay khi có sự kiện), nên React không bao giờ phải render theo từng khung hình.
 */
export const hud = {
  get: () => state,
  set(patch: Partial<HudState>) {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  reset() {
    state = initial;
    for (const l of listeners) l();
  },
};

export function useHud<T>(select: (s: HudState) => T): T {
  return useSyncExternalStore(
    hud.subscribe,
    () => select(state),
    () => select(initial),
  );
}
