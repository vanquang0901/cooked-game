/**
 * Nguồn máy chủ ICE cho cuộc gọi voice, phía trình duyệt.
 *
 * Mặc định chỉ có STUN: đủ để hai máy nối thẳng với nhau trên phần lớn mạng nhà. Khi server của game
 * có cấu hình TURN, `refresh()` lấy thêm máy chủ chuyển tiếp kèm khóa ngắn hạn, để những mạng chặn nối
 * thẳng (nhiều mạng 4G, mạng công ty) vẫn nói chuyện được. Lấy không được thì vẫn gọi bằng STUN như cũ.
 */
import { cleanIceServers, hasRelay, type IceServer } from "@/lib/turn/ice-servers";

/** STUN chỉ cho hai máy biết địa chỉ công khai của mình, không chuyển tiếng nói. */
export const STUN_ONLY: IceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
/** Dùng lại cấu hình đã lấy tối đa ngần này, để khóa TURN của cuộc gọi mới luôn còn hạn dài (ms). */
export const FRESH_MS = 3_600_000;
/** Lấy hỏng thì chờ ngần này rồi mới thử lại (ms). */
export const RETRY_MS = 30_000;

export interface IceSourceOptions {
  /** Gọi POST /apis/turn và trả về nội dung JSON. Ném lỗi nếu không gọi được. */
  fetch(): Promise<unknown>;
  now?: () => number;
}

export class IceSource {
  /** Cấu hình tốt nhất đang có. Luôn dùng được ngay, kể cả khi chưa lấy lần nào. */
  servers: IceServer[] = STUN_ONLY;

  private opts: IceSourceOptions;
  private now: () => number;
  private until = -Infinity;
  private loading: Promise<void> | null = null;

  constructor(opts: IceSourceOptions) {
    this.opts = opts;
    this.now = opts.now ?? (() => performance.now());
  }

  /** Cấu hình đang có còn mới, chưa cần hỏi lại server. */
  get fresh() {
    return this.now() < this.until;
  }

  /** Đang có máy chủ chuyển tiếp để dùng. */
  get relay() {
    return hasRelay(this.servers);
  }

  /** Lấy cấu hình mới nếu cái đang có đã cũ. Không bao giờ ném lỗi; nhiều nơi gọi cùng lúc chỉ tốn một lần hỏi. */
  refresh(): Promise<void> {
    if (this.fresh) return Promise.resolve();
    this.loading ??= this.load().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async load() {
    try {
      const body = (await this.opts.fetch()) as { data?: { iceServers?: unknown; ttl?: unknown } } | null;
      const servers = cleanIceServers(body?.data?.iceServers);
      const ttl = Number(body?.data?.ttl);
      if (hasRelay(servers)) {
        this.servers = servers;
        // Hỏi lại khi khóa mới đi được nửa đời, để cuộc gọi nào cũng bắt đầu với khóa còn hạn dài.
        this.until = this.now() + (ttl > 0 ? Math.min(FRESH_MS, ttl * 500) : FRESH_MS);
      } else {
        // Server chưa cấu hình TURN.
        this.servers = STUN_ONLY;
        this.until = this.now() + FRESH_MS;
      }
    } catch {
      // Giữ cấu hình đang có (khóa cũ thường vẫn còn hạn), lát nữa thử lại.
      this.until = this.now() + RETRY_MS;
    }
  }
}
