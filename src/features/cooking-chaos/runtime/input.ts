import type { ChefInput } from "../types";
import type { Mode } from "../store";

interface Edges {
  grab: boolean;
  work: boolean;
  dash: boolean;
}

interface KeyMap {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  grab: string[];
  work: string[];
  dash: string[];
}

const SOLO: KeyMap = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  grab: ["KeyE", "KeyJ", "Enter"],
  work: ["KeyF", "KeyK", "Space"],
  dash: ["ShiftLeft", "ShiftRight", "KeyL"],
};

const DUO: KeyMap[] = [
  { up: ["KeyW"], down: ["KeyS"], left: ["KeyA"], right: ["KeyD"], grab: ["KeyE"], work: ["KeyF", "Space"], dash: ["ShiftLeft"] },
  {
    up: ["ArrowUp"],
    down: ["ArrowDown"],
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
    grab: ["Period", "Enter"],
    work: ["Slash", "Quote"],
    dash: ["ShiftRight", "Comma"],
  },
];

/** Nhãn phím hiện trong gợi ý thao tác, theo từng người chơi. Chơi online mỗi người một máy nên dùng phím như chơi đơn. */
export function keyLabels(mode: Mode, player: number) {
  if (mode !== "duo") return { grab: "E", work: "F", dash: "Shift" };
  return player === 0 ? { grab: "E", work: "F", dash: "Shift" } : { grab: ".", work: "/", dash: "Shift ⇧" };
}

/**
 * Chuột chỉ thuộc về người chơi 1: nút trái là phím Lấy, nút phải là phím Làm. Tay trái giữ WASD,
 * tay phải cầm chuột, nên hợp nhất với chơi một mình và chơi online (mỗi người một máy).
 */
export function mouseLabels(player: number) {
  return player === 0 ? { grab: "Chuột trái", work: "Chuột phải" } : null;
}

const BLOCKED = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Slash", "Quote"]);

/** Sau khi màn dừng vẫn chặn menu chuột phải thêm chừng này mili giây, kẻo cú bấm cuối bật menu đè lên bảng kết quả. */
const MENU_GRACE = 500;

type Target = EventTarget | null;

/** Nút bấm, đường dẫn, ô nhập: bấm chuột vào đó là dùng giao diện chứ không phải ra lệnh cho đầu bếp. */
function isControl(t: Target) {
  const el = t as Partial<Element> | null;
  return typeof el?.closest === "function" && el.closest("button, a, input, textarea, select, [role='button']") !== null;
}

export class Input {
  mode: Mode = "solo";
  onPause: (() => void) | null = null;
  onMute: (() => void) | null = null;
  onMic: (() => void) | null = null;
  private on = false;
  private offAt = -Infinity;
  private root: HTMLElement | null = null;
  private down = new Set<string>();
  private edges: Edges[] = [
    { grab: false, work: false, dash: false },
    { grab: false, work: false, dash: false },
  ];
  private padPrev: boolean[][] = [[], []];

  /** Chỉ nhận phím và chuột khi đang nấu; ở menu, lúc tạm dừng hay hết màn thì tắt. */
  get enabled() {
    return this.on;
  }

  set enabled(value: boolean) {
    if (this.on && !value) this.offAt = performance.now();
    this.on = value;
  }

  /** `root` là khung của trò chơi: chuột bấm ngoài khung đó thì không tính. */
  attach(root: HTMLElement | null = null) {
    this.root = root;
    window.addEventListener("keydown", this.keydown);
    window.addEventListener("keyup", this.keyup);
    window.addEventListener("blur", this.blur);
    window.addEventListener("pointerdown", this.pointerdown);
    window.addEventListener("contextmenu", this.contextmenu);
  }

  detach() {
    window.removeEventListener("keydown", this.keydown);
    window.removeEventListener("keyup", this.keyup);
    window.removeEventListener("blur", this.blur);
    window.removeEventListener("pointerdown", this.pointerdown);
    window.removeEventListener("contextmenu", this.contextmenu);
    this.root = null;
  }

  private inGame(t: Target) {
    return !this.root || (t !== null && this.root.contains(t as Node));
  }

  private maps(): KeyMap[] {
    return this.mode === "duo" ? DUO : [SOLO];
  }

  private keydown = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
    if (e.code === "Escape" || e.code === "KeyP") {
      if (!e.repeat) this.onPause?.();
      return;
    }
    if (e.code === "KeyM") {
      if (!e.repeat) this.onMute?.();
      return;
    }
    if (e.code === "KeyV") {
      if (!e.repeat) this.onMic?.();
      return;
    }
    if (!this.enabled) return;
    if (BLOCKED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.down.add(e.code);
    this.maps().forEach((map, i) => {
      if (map.grab.includes(e.code)) this.edges[i].grab = true;
      if (map.work.includes(e.code)) this.edges[i].work = true;
      if (map.dash.includes(e.code)) this.edges[i].dash = true;
    });
  };

  private keyup = (e: KeyboardEvent) => {
    this.down.delete(e.code);
  };

  private blur = () => {
    this.down.clear();
  };

  /** Chuột của người chơi 1. Chạm tay và bút không tính: trò chơi chưa có cách di chuyển bằng cảm ứng. */
  private pointerdown = (e: PointerEvent) => {
    if (!this.enabled || (e.pointerType && e.pointerType !== "mouse")) return;
    if (!this.inGame(e.target) || isControl(e.target)) return;
    if (e.button === 0) this.edges[0].grab = true;
    else if (e.button === 2) this.edges[0].work = true;
  };

  /** Chuột phải là phím Làm, nên trong lúc nấu không để trình duyệt bật menu chuột phải. */
  private contextmenu = (e: MouseEvent) => {
    const live = this.enabled || performance.now() - this.offAt < MENU_GRACE;
    if (live && this.inGame(e.target)) e.preventDefault();
  };

  private any(codes: string[]) {
    for (const c of codes) if (this.down.has(c)) return true;
    return false;
  }

  /** Tay cầm: một tay cầm ở chế độ đôi sẽ thuộc về người chơi 2, bàn phím cho người chơi 1. */
  private pad(player: number): Gamepad | null {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
    const pads = Array.from(navigator.getGamepads()).filter((p): p is Gamepad => Boolean(p && p.connected));
    if (pads.length === 0) return null;
    if (this.mode !== "duo") return player === 0 ? pads[0] : null;
    if (pads.length === 1) return player === 1 ? pads[0] : null;
    return pads[player] ?? null;
  }

  /** Đọc input của một người chơi. Các phím "nhấn một lần" được trả về đúng một lần. */
  read(player: number): ChefInput {
    const map = this.maps()[player];
    const out: ChefInput = { mx: 0, mz: 0, grab: false, work: false, dash: false };
    if (!this.enabled) return out;
    if (map) {
      if (this.any(map.left)) out.mx -= 1;
      if (this.any(map.right)) out.mx += 1;
      if (this.any(map.up)) out.mz -= 1;
      if (this.any(map.down)) out.mz += 1;
    }
    const e = this.edges[player];
    out.grab = e.grab;
    out.work = e.work;
    out.dash = e.dash;
    e.grab = e.work = e.dash = false;

    const pad = this.pad(player);
    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (Math.hypot(ax, ay) > 0.25) {
        out.mx = ax;
        out.mz = ay;
      }
      if (pad.buttons[14]?.pressed) out.mx = -1;
      if (pad.buttons[15]?.pressed) out.mx = 1;
      if (pad.buttons[12]?.pressed) out.mz = -1;
      if (pad.buttons[13]?.pressed) out.mz = 1;
      const prev = this.padPrev[player];
      const edge = (i: number) => {
        const now = Boolean(pad.buttons[i]?.pressed);
        const was = prev[i] ?? false;
        prev[i] = now;
        return now && !was;
      };
      if (edge(0)) out.grab = true;
      if (edge(2) || edge(3)) out.work = true;
      if (edge(1) || edge(5)) out.dash = true;
      if (edge(9)) this.onPause?.();
    }
    return out;
  }

  flush() {
    for (const e of this.edges) e.grab = e.work = e.dash = false;
    this.down.clear();
  }
}
