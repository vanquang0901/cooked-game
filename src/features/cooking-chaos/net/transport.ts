/**
 * Đường truyền của một phòng chơi: một kênh phát sóng mà mọi máy trong phòng cùng nghe.
 * Phần còn lại của game chỉ biết tới giao diện này, nên đổi cách truyền (Supabase Realtime,
 * BroadcastChannel giữa hai tab, WebRTC sau này...) không đụng tới luật chơi hay giao thức.
 *
 * Kênh không bảo đảm gì hơn "cố gắng gửi": tin có thể rớt khi mạng chập chờn. Giao thức ở tầng
 * trên tự chịu được điều đó (snapshot là trạng thái đầy đủ, phím bấm là bộ đếm, có nhịp hỏi thăm).
 */
export type LinkStatus = "open" | "down";

export interface Transport {
  /** Tin nhắn từ máy khác trong phòng (không bao giờ là tin của chính mình). */
  onMessage: ((msg: unknown) => void) | null;
  /** Kênh vừa nối lại được, hoặc vừa rớt. */
  onStatus: ((status: LinkStatus) => void) | null;
  /** Vào kênh. Reject nếu không vào được. */
  open(): Promise<void>;
  send(msg: unknown): void;
  close(): void;
}

/**
 * Đường truyền thay thế chạy hoàn toàn trong trình duyệt: hai tab cùng một máy nói chuyện qua
 * BroadcastChannel. Không cần mạng, độ trễ gần như bằng 0. Dùng để thử nghiệm (mở game với
 * `?net=local`), không dùng được giữa hai máy khác nhau.
 */
export class LocalTransport implements Transport {
  onMessage: ((msg: unknown) => void) | null = null;
  onStatus: ((status: LinkStatus) => void) | null = null;
  private channel: BroadcastChannel | null = null;

  constructor(private topic: string) {}

  open() {
    if (typeof BroadcastChannel === "undefined") return Promise.reject(new Error("Trình duyệt không hỗ trợ BroadcastChannel"));
    this.channel = new BroadcastChannel(this.topic);
    this.channel.onmessage = (e) => this.onMessage?.(e.data);
    return Promise.resolve();
  }

  send(msg: unknown) {
    this.channel?.postMessage(msg);
  }

  close() {
    this.channel?.close();
    this.channel = null;
  }
}

export const roomTopic = (code: string) => `cooking-chaos:${code}`;
