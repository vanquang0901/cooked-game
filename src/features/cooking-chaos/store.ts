import { useSyncExternalStore } from "react";
import type { ChaosId, RecipeId } from "./types";

export type Screen = "boot" | "menu" | "map" | "intro" | "countdown" | "playing" | "paused" | "results";
export type Mode = "solo" | "duo";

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
  hasNext: boolean;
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
  countdown: number;
  goals: [number, number, number];
  result: Result | null;
  muted: boolean;
  icons: Record<string, string>;
  progress: Progress;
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
  countdown: -1,
  goals: [0, 0, 0],
  result: null,
  muted: false,
  icons: {},
  progress: { solo: {}, duo: {} },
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
