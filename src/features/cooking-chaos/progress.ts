import type { Mode, Progress } from "./store";

const KEY = "cooking-chaos-save-v1";

export interface SaveData {
  progress: Progress;
  mode: Mode;
  skins: [string, string];
  muted: boolean;
}

const fallback = (): SaveData => ({
  progress: { solo: {}, duo: {} },
  mode: "solo",
  skins: ["cat", "frog"],
  muted: false,
});

/** Đọc tiến trình từ localStorage. Dữ liệu hỏng hoặc thiếu trường thì quay về mặc định. */
export function loadSave(): SaveData {
  const base = fallback();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return base;
    const data = JSON.parse(raw) as Partial<SaveData>;
    return {
      progress: {
        solo: { ...(data.progress?.solo ?? {}) },
        duo: { ...(data.progress?.duo ?? {}) },
      },
      mode: data.mode === "duo" || data.mode === "online" ? data.mode : "solo",
      skins: Array.isArray(data.skins) && data.skins.length === 2 ? [String(data.skins[0]), String(data.skins[1])] : base.skins,
      muted: Boolean(data.muted),
    };
  } catch {
    return base;
  }
}

export function writeSave(data: SaveData) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Trình duyệt chặn lưu trữ (chế độ riêng tư): vẫn chơi được, chỉ không lưu.
  }
}

/** Số sao cao nhất của một màn, tính cả hai chế độ. Dùng để mở khóa màn kế tiếp. */
export function starsOf(progress: Progress, levelId: string) {
  return Math.max(progress.solo[levelId]?.stars ?? 0, progress.duo[levelId]?.stars ?? 0);
}
