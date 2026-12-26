import type { Screen } from "../store";

/**
 * Nhịp vẽ của game.
 *
 * Trình duyệt gọi vòng lặp theo tần số quét của màn hình: 60 lần mỗi giây trên màn thường, nhưng 120 đến 170
 * lần trên màn tần số cao. Luật chơi chỉ bước 60 lần mỗi giây, nên vẽ dày hơn thế gần như không mượt thêm
 * mà CPU và GPU phải làm gấp đôi, gấp ba: đó là lý do máy nóng. Ở đây ta bỏ bớt những lượt gọi thừa.
 */

/** Số khung hình mỗi giây cần cho từng màn hình. */
export function targetFps(screen: Screen): number {
  switch (screen) {
    case "playing":
    case "countdown":
      return 60;
    // Tạm dừng: bếp đứng yên, chỉ cần vẽ lại thưa thớt để theo kịp khi đổi cỡ cửa sổ.
    case "paused":
      return 10;
    // Chọn vùng đất, bản đồ, giới thiệu màn, bảng kết quả: bếp nằm sau lớp phủ mờ và một tấm bảng lớn,
    // nhịp phim 24 hình là đủ.
    case "lands":
    case "map":
    case "intro":
    case "results":
      return 24;
    // Trang đầu: bếp là hình nền chính, vẫn cần chuyển động mềm.
    default:
      return 30;
  }
}

/**
 * Thời gian chờ ít nhất giữa hai khung hình (ms). Trừ hao vài ms để màn 60 Hz và 75 Hz vẫn vẽ đủ mọi lượt
 * dù mốc thời gian trình duyệt báo có xê dịch chút ít; màn 120 Hz vẽ cách một lượt, màn 170 Hz cách hai lượt.
 */
export function frameGap(fps: number): number {
  return 1000 / fps - 4;
}

/** Màn tạm dừng thì đồng hồ của cảnh 3D đứng lại: lửa, khói và chữ nổi không trôi tiếp sau bảng tạm dừng. */
export function frozen(screen: Screen): boolean {
  return screen === "paused";
}
