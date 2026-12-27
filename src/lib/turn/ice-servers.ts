/**
 * Máy chủ ICE cho voice. STUN giúp hai máy tìm đường nối thẳng với nhau; TURN chuyển tiếp tiếng nói
 * khi mạng chặn nối thẳng. File này không chứa bí mật nào nên dùng được ở cả server lẫn client.
 */

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

/** Nội dung trả về của POST /apis/turn. */
export interface TurnResponse {
  /** Rỗng khi server chưa cấu hình TURN: client tự dùng STUN. */
  iceServers: IceServer[];
  /** Khóa TURN còn dùng được bao nhiêu giây. */
  ttl: number;
}

const SERVERS_MAX = 8;
const URLS_MAX = 12;
const URL_MAX = 256;
const SECRET_MAX = 512;

const isIceUrl = (v: unknown): v is string => typeof v === "string" && v.length <= URL_MAX && /^(stun|turns?):/.test(v);
const isSecret = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= SECRET_MAX;
const isRelayUrl = (url: string) => !url.startsWith("stun:");

/**
 * Lọc danh sách máy chủ ICE nhận từ bên ngoài, chỉ giữ mục đúng dạng. Trình duyệt từ chối cả cấu hình
 * nếu có một mục sai (ví dụ TURN thiếu khóa), nên bỏ mục sai tốt hơn là để cuộc gọi không tạo được.
 */
export function cleanIceServers(raw: unknown): IceServer[] {
  if (!Array.isArray(raw)) return [];
  const out: IceServer[] = [];
  for (const item of raw.slice(0, SERVERS_MAX)) {
    if (typeof item !== "object" || item === null) continue;
    const s = item as Record<string, unknown>;
    const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(isIceUrl).slice(0, URLS_MAX);
    if (urls.length === 0) continue;
    if (!urls.some(isRelayUrl)) {
      out.push({ urls });
    } else if (isSecret(s.username) && isSecret(s.credential)) {
      out.push({ urls, username: s.username, credential: s.credential });
    }
  }
  return out;
}

/** Danh sách có máy chủ chuyển tiếp (TURN) nào không. */
export function hasRelay(servers: IceServer[]) {
  return servers.some((s) => s.urls.some(isRelayUrl));
}
