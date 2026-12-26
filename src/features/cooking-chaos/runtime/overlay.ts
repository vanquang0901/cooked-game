export type Tone = "gold" | "good" | "bad" | "info";

const TONE: Record<Tone, string> = {
  gold: "#ffd447",
  good: "#8ee88f",
  bad: "#ff8a73",
  info: "#ffffff",
};

const OUTLINE = "-2px -2px 0 #4a2f1c, 2px -2px 0 #4a2f1c, -2px 2px 0 #4a2f1c, 2px 2px 0 #4a2f1c, 0 3px 0 #4a2f1c";

interface Float {
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
  t: number;
  max: number;
  dy: number;
}

interface Prompt {
  el: HTMLDivElement;
  key: string;
}

type Project = (x: number, y: number, z: number) => { x: number; y: number };

/**
 * Lớp chữ HTML đè lên canvas: tiền bay lên khi giao món, gợi ý phím trên đầu nhân vật.
 * Vị trí được cập nhật thẳng vào style mỗi khung hình, không đi qua React.
 */
export class Overlay {
  private floats: Float[] = [];
  private prompts: Prompt[] = [];

  constructor(private root: HTMLElement) {}

  float(text: string, x: number, y: number, z: number, tone: Tone = "info", size = 26, delay = 0, dy = 0) {
    const el = document.createElement("div");
    el.textContent = text;
    Object.assign(el.style, {
      position: "absolute",
      left: "0",
      top: "0",
      whiteSpace: "nowrap",
      fontWeight: "800",
      fontSize: `${size}px`,
      lineHeight: "1",
      color: TONE[tone],
      textShadow: OUTLINE,
      pointerEvents: "none",
      willChange: "transform, opacity",
      opacity: "0",
    } satisfies Partial<CSSStyleDeclaration>);
    this.root.appendChild(el);
    this.floats.push({ el, x, y, z, t: -delay, max: 1.35, dy });
    if (this.floats.length > 24) this.floats.shift()?.el.remove();
  }

  /** Gợi ý thao tác của một người chơi. `parts` là các cặp [phím, nhãn]. */
  prompt(i: number, parts: [string, string][], color: string) {
    let p = this.prompts[i];
    if (!p) {
      const el = document.createElement("div");
      Object.assign(el.style, {
        position: "absolute",
        left: "0",
        top: "0",
        display: "none",
        gap: "8px",
        alignItems: "center",
        padding: "5px 10px 5px 6px",
        borderRadius: "999px",
        background: "#fffaf0",
        border: "3px solid #5a3a22",
        boxShadow: "0 3px 0 rgba(90,58,34,0.35)",
        color: "#5a3a22",
        fontWeight: "800",
        fontSize: "15px",
        lineHeight: "1",
        whiteSpace: "nowrap",
        pointerEvents: "none",
        willChange: "transform",
      } satisfies Partial<CSSStyleDeclaration>);
      this.root.appendChild(el);
      p = { el, key: "" };
      this.prompts[i] = p;
    }
    const key = parts.map((x) => x.join(":")).join("|");
    if (key === p.key) return;
    p.key = key;
    p.el.replaceChildren();
    p.el.style.display = parts.length ? "flex" : "none";
    for (const [k, label] of parts) {
      const wrap = document.createElement("span");
      wrap.style.display = "inline-flex";
      wrap.style.alignItems = "center";
      wrap.style.gap = "5px";
      const cap = document.createElement("span");
      cap.textContent = k;
      Object.assign(cap.style, {
        display: "inline-flex",
        minWidth: "24px",
        height: "24px",
        padding: "0 6px",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: "8px",
        background: color,
        color: "#fff",
        fontSize: "14px",
        boxShadow: "inset 0 -3px 0 rgba(0,0,0,0.22)",
      } satisfies Partial<CSSStyleDeclaration>);
      const text = document.createElement("span");
      text.textContent = label;
      wrap.append(cap, text);
      p.el.appendChild(wrap);
    }
  }

  /** `below`: neo mép trên của bong bóng vào điểm này (đặt dưới chân), ngược lại neo mép dưới (trên đầu). */
  placePrompt(i: number, x: number, y: number, z: number, project: Project, below = false) {
    const p = this.prompts[i];
    if (!p || !p.key) return;
    const s = project(x, y, z);
    p.el.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, ${below ? "0%" : "-100%"})`;
  }

  update(dt: number, project: Project) {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.t += dt;
      if (f.t < 0) continue;
      if (f.t >= f.max) {
        f.el.remove();
        this.floats.splice(i, 1);
        continue;
      }
      const k = f.t / f.max;
      const s = project(f.x, f.y, f.z);
      const rise = (1 - (1 - k) * (1 - k)) * 70;
      const pop = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : 1.15 - Math.min(0.15, (k - 0.12) * 0.8);
      f.el.style.opacity = String(k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
      f.el.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y - rise + f.dy)}px) translate(-50%, -50%) scale(${pop.toFixed(3)})`;
    }
  }

  clear() {
    for (const f of this.floats) f.el.remove();
    this.floats = [];
    for (const p of this.prompts) p?.el.remove();
    this.prompts = [];
  }
}
