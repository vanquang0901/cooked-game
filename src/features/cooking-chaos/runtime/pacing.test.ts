import { describe, expect, it } from "vitest";
import { MAX_PIXELS, MAX_RATIO, pixelRatioFor } from "../render/budget";
import type { Screen } from "../store";
import { frameGap, frozen, targetFps } from "./pacing";

/** Số khung hình mỗi giây thật sự được vẽ trên màn hình quét `hz` lần/giây, theo đúng luật bỏ lượt của vòng lặp. */
function drawnFps(hz: number, screen: Screen, jitter = 0) {
  const gap = frameGap(targetFps(screen));
  const tick = 1000 / hz;
  let last = 0;
  let drawn = 0;
  const ticks = hz * 10;
  for (let i = 1; i <= ticks; i++) {
    // Mốc thời gian trình duyệt báo xê dịch qua lại quanh nhịp quét đều.
    const now = i * tick + (i % 2 ? jitter : -jitter);
    if (now - last < gap) continue;
    last = now;
    drawn++;
  }
  return drawn / 10;
}

describe("nhịp vẽ", () => {
  it("màn 60 Hz vẽ đủ mọi lượt khi đang chơi, kể cả khi mốc thời gian xê dịch", () => {
    expect(drawnFps(60, "playing")).toBe(60);
    expect(drawnFps(60, "playing", 1.5)).toBe(60);
    expect(drawnFps(60, "countdown")).toBe(60);
  });

  it("màn tần số cao không kéo game vẽ quá nhịp cần thiết", () => {
    expect(drawnFps(120, "playing")).toBe(60);
    expect(drawnFps(240, "playing")).toBe(60);
    // 144, 165 và 170 Hz không chia hết cho 60: chọn nhịp đều gần 60 nhất thay vì giật cục.
    for (const hz of [75, 90, 100, 144, 165, 170, 240]) {
      const fps = drawnFps(hz, "playing");
      expect(fps, `${hz} Hz`).toBeGreaterThanOrEqual(45);
      expect(fps, `${hz} Hz`).toBeLessThanOrEqual(76);
    }
    expect(drawnFps(170, "playing")).toBeCloseTo(170 / 3, 0);
  });

  it("màn chờ vẽ thưa hơn lúc chơi, tạm dừng thưa hơn nữa", () => {
    for (const hz of [60, 120, 170]) {
      for (const screen of ["boot", "menu"] as Screen[]) {
        const fps = drawnFps(hz, screen);
        expect(fps, `${screen} @ ${hz} Hz`).toBeGreaterThanOrEqual(28);
        expect(fps, `${screen} @ ${hz} Hz`).toBeLessThanOrEqual(35);
      }
      // Các màn có bảng che gần hết cảnh bếp: nhịp phim, không thưa tới mức giật.
      for (const screen of ["lands", "map", "intro", "results"] as Screen[]) {
        const fps = drawnFps(hz, screen);
        expect(fps, `${screen} @ ${hz} Hz`).toBeGreaterThanOrEqual(19);
        expect(fps, `${screen} @ ${hz} Hz`).toBeLessThanOrEqual(26);
      }
      const paused = drawnFps(hz, "paused");
      expect(paused).toBeGreaterThanOrEqual(9);
      expect(paused).toBeLessThanOrEqual(11);
    }
  });

  it("chỉ màn tạm dừng mới cho đồng hồ cảnh 3D đứng lại", () => {
    const all: Screen[] = ["boot", "menu", "lands", "map", "intro", "countdown", "playing", "paused", "results"];
    expect(all.filter(frozen)).toEqual(["paused"]);
  });
});

describe("ngân sách điểm ảnh", () => {
  it("màn thường (1×) vẽ đúng 1 điểm ảnh cho 1 điểm CSS, dù cửa sổ to cỡ nào", () => {
    expect(pixelRatioFor(1280, 720, 1)).toBe(1);
    expect(pixelRatioFor(1920, 1080, 1)).toBe(1);
    expect(pixelRatioFor(3840, 2160, 1)).toBe(1);
  });

  it("màn Retina không vượt trần tỉ lệ ở cửa sổ nhỏ", () => {
    expect(pixelRatioFor(980, 960, 2)).toBe(MAX_RATIO);
    expect(pixelRatioFor(800, 600, 3)).toBe(MAX_RATIO);
    expect(pixelRatioFor(800, 600, 1.25)).toBe(1.25);
  });

  it("cửa sổ lớn trên màn Retina bị chặn theo tổng số điểm ảnh, nhưng không bao giờ dưới 1×", () => {
    for (const [w, h] of [
      [1512, 982],
      [1920, 1080],
      [2560, 1440],
    ]) {
      const r = pixelRatioFor(w, h, 2);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(MAX_RATIO);
      if (r > 1) expect(w * h * r * r).toBeLessThanOrEqual(MAX_PIXELS * 1.0001);
    }
    expect(pixelRatioFor(1512, 982, 2)).toBeCloseTo(1.468, 2);
    expect(pixelRatioFor(2560, 1440, 2)).toBe(1);
  });

  it("trang bị thu nhỏ (tỉ lệ dưới 1) thì vẽ theo đúng tỉ lệ đó, và số đo lỗi không làm hỏng khung vẽ", () => {
    expect(pixelRatioFor(1280, 720, 0.5)).toBe(0.5);
    expect(pixelRatioFor(0, 0, 2)).toBe(MAX_RATIO);
    expect(pixelRatioFor(1280, 720, 0)).toBe(1);
    expect(Number.isFinite(pixelRatioFor(1, 1, Number.NaN))).toBe(true);
  });
});
