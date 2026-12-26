import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Input } from "./input";

/** Một phần tử giả: chỉ cần biết nó có nằm trong nút bấm nào không. */
const el = (control = false) => ({ closest: () => (control ? {} : null) });

describe("chuột của người chơi 1", () => {
  let win: EventTarget;
  let input: Input;
  const canvas = el();
  const outside = el();
  const root = { contains: (t: unknown) => t !== outside } as unknown as HTMLElement;

  const fire = (type: string, init: Record<string, unknown>) => {
    const e = new Event(type, { cancelable: true });
    for (const [k, v] of Object.entries(init)) Object.defineProperty(e, k, { value: v });
    win.dispatchEvent(e);
    return e;
  };
  const click = (button: number, target: unknown = canvas, pointerType = "mouse") => fire("pointerdown", { button, target, pointerType });

  beforeEach(() => {
    win = new EventTarget();
    vi.stubGlobal("window", win);
    input = new Input();
    input.attach(root);
    input.enabled = true;
  });

  afterEach(() => {
    input.detach();
    vi.unstubAllGlobals();
  });

  it("chuột trái là phím Lấy, chỉ tính một lần cho mỗi cú bấm", () => {
    click(0);
    expect(input.read(0)).toMatchObject({ grab: true, work: false });
    expect(input.read(0)).toMatchObject({ grab: false, work: false });
  });

  it("chuột phải là phím Làm, nút giữa thì không làm gì", () => {
    click(2);
    expect(input.read(0)).toMatchObject({ grab: false, work: true });
    click(1);
    expect(input.read(0)).toMatchObject({ grab: false, work: false });
  });

  it("chơi hai người chung máy: chuột vẫn là của người chơi 1", () => {
    input.mode = "duo";
    click(0);
    click(2);
    expect(input.read(1)).toMatchObject({ grab: false, work: false });
    expect(input.read(0)).toMatchObject({ grab: true, work: true });
  });

  it("bấm vào nút giao diện, bấm ngoài khung trò chơi hay chạm tay đều không tính", () => {
    click(0, el(true));
    click(2, outside);
    click(0, canvas, "touch");
    expect(input.read(0)).toMatchObject({ grab: false, work: false });
  });

  it("không nhận chuột khi không ở trong màn nấu", () => {
    input.enabled = false;
    click(0);
    click(2);
    input.enabled = true;
    expect(input.read(0)).toMatchObject({ grab: false, work: false });
  });

  it("chặn menu chuột phải trong lúc nấu và ngay sau khi màn dừng, còn ở menu thì để yên", () => {
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    expect(fire("contextmenu", { target: canvas }).defaultPrevented).toBe(true);
    expect(fire("contextmenu", { target: outside }).defaultPrevented).toBe(false);
    input.enabled = false;
    now.mockReturnValue(1200);
    expect(fire("contextmenu", { target: canvas }).defaultPrevented).toBe(true);
    now.mockReturnValue(2000);
    expect(fire("contextmenu", { target: canvas }).defaultPrevented).toBe(false);
    now.mockRestore();
  });
});
