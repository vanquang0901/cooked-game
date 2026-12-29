/**
 * Yêu cầu có tới từ chính trang của mình không (không phải trang khác gọi sang, không phải công cụ gọi trần).
 *
 * Trình duyệt tự gắn `Sec-Fetch-Site` và không cho script sửa, nên chặn được trang khác dùng nhờ API.
 * Công cụ ngoài trình duyệt vẫn giả được mọi header: đây là một lớp cản, không phải xác thực.
 */
export function isSameOrigin(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  // Trình duyệt cũ không gửi Sec-Fetch-Site: so nguồn gọi với tên miền đang phục vụ.
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
