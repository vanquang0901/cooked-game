import { cleanIceServers, hasRelay, type IceServer } from "./ice-servers";

const ENDPOINT = "https://rtc.live.cloudflare.com/v1/turn/keys";

/**
 * Khóa TURN sống ngần này giây. Cloudflare cắt đường chuyển tiếp ít lâu sau khi khóa hết hạn, nên phải
 * dài hơn một buổi chơi; tối đa Cloudflare cho là 48 giờ.
 */
export const TURN_TTL = 12 * 3600;

export interface MintOptions {
  /** ID của TURN key (không bí mật). */
  keyId: string;
  /** API token của TURN key. Bí mật: chỉ được nằm ở server. */
  token: string;
  ttl?: number;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Xin Cloudflare Realtime cấp một bộ khóa TURN ngắn hạn cho một người chơi. Trả về danh sách máy chủ ICE
 * đưa thẳng được cho RTCPeerConnection. Ném lỗi nếu Cloudflare từ chối hoặc trả về thứ không dùng được.
 */
export async function mintIceServers({ keyId, token, ttl = TURN_TTL, fetch: send = fetch, timeoutMs = 5000 }: MintOptions): Promise<IceServer[]> {
  const res = await send(`${ENDPOINT}/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ttl }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Cloudflare TURN trả về ${res.status}`);
  const body = (await res.json()) as { iceServers?: unknown } | null;
  const servers = cleanIceServers(body?.iceServers);
  if (!hasRelay(servers)) throw new Error("Cloudflare TURN không trả về máy chủ chuyển tiếp nào");
  return servers;
}
