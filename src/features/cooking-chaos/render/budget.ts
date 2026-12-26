/**
 * Ngân sách điểm ảnh của khung vẽ 3D.
 *
 * Số điểm ảnh tăng theo bình phương tỉ lệ: màn Retina vẽ đủ 2× là gấp bốn lần công tô màu của 1×.
 * Game đã bật khử răng cưa nên 1,5× nhìn gần như không khác 2×, và ta chặn thêm tổng số điểm ảnh
 * để cửa sổ toàn màn hình trên màn lớn không kéo GPU chạy hết công suất.
 */

/** Tỉ lệ điểm ảnh cao nhất so với cỡ CSS. */
export const MAX_RATIO = 1.5;
/** Số điểm ảnh tối đa của khung vẽ, trừ khi phải thế mới đủ 1 điểm ảnh cho 1 điểm CSS. */
export const MAX_PIXELS = 3.2e6;

/** Tỉ lệ điểm ảnh nên dùng cho khung vẽ rộng `w`, cao `h` (px CSS) trên màn có tỉ lệ `dpr`. */
export function pixelRatioFor(w: number, h: number, dpr: number): number {
  const area = Math.max(1, w * h);
  const byBudget = Math.max(1, Math.sqrt(MAX_PIXELS / area));
  return Math.min(dpr > 0 ? dpr : 1, MAX_RATIO, byBudget);
}
