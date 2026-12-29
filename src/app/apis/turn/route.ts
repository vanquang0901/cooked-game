import { publicRoute } from "@/lib/api/handler";
import { ApiError, ok } from "@/lib/api/response";
import { isSameOrigin } from "@/lib/api/same-origin";
import { TURN_TTL, mintIceServers } from "@/lib/turn/cloudflare";
import type { TurnResponse } from "@/lib/turn/ice-servers";

/**
 * POST /apis/turn: cấp máy chủ ICE kèm khóa TURN ngắn hạn cho voice của chế độ online.
 *
 * Chơi online không cần đăng nhập nên route này cũng không đòi đăng nhập; nó chỉ nhận yêu cầu từ chính
 * trang của game. Ai cố tình vẫn xin được khóa và dùng nhờ hạn mức TURN, nên hãy theo dõi mức dùng trên
 * Cloudflare. Muốn chặn hẳn thì đổi sang `privateRoute`: người chưa đăng nhập khi đó chỉ còn STUN.
 */
export const POST = publicRoute(async (request) => {
  if (!isSameOrigin(request.headers)) throw new ApiError(403, "forbidden", "Chỉ trang của game mới gọi được API này.");

  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const token = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (!keyId || !token) return ok<TurnResponse>({ iceServers: [], ttl: 0 });

  try {
    const iceServers = await mintIceServers({ keyId, token });
    return ok<TurnResponse>({ iceServers, ttl: TURN_TTL });
  } catch (error) {
    console.error("POST /apis/turn", error);
    throw new ApiError(502, "turn_unavailable", "Không lấy được máy chủ chuyển tiếp.");
  }
});
