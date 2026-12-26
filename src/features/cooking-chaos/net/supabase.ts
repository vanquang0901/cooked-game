import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { LinkStatus, Transport } from "./transport";

const EVENT = "m";

/**
 * Đường truyền qua Supabase Realtime: mỗi phòng là một kênh broadcast công khai.
 *
 * Dùng publishable key sẵn có của trang, không cần đăng nhập và không đụng tới database: tin
 * nhắn chỉ đi qua máy chủ Realtime rồi tới máy kia, không được lưu lại. Kênh công khai nên ai
 * biết mã phòng cũng nghe và gửi được; tầng giao thức vì thế kiểm tra mọi tin nhận về.
 */
export class SupabaseTransport implements Transport {
  onMessage: ((msg: unknown) => void) | null = null;
  onStatus: ((status: LinkStatus) => void) | null = null;
  private client = createClient();
  private channel: RealtimeChannel | null = null;
  private joined = false;

  constructor(private topic: string) {}

  open() {
    return new Promise<void>((resolve, reject) => {
      const channel = this.client.channel(this.topic, { config: { broadcast: { self: false, ack: false } } });
      this.channel = channel;
      let settled = false;
      channel.on("broadcast", { event: EVENT }, ({ payload }) => this.onMessage?.(payload));
      channel.subscribe((status, err) => {
        if (this.channel !== channel) return;
        const ok = status === "SUBSCRIBED";
        this.joined = ok;
        if (settled) {
          // Sau lần vào đầu tiên, thư viện tự thử vào lại kênh khi rớt; mình chỉ báo lên.
          this.onStatus?.(ok ? "open" : "down");
        } else if (ok) {
          settled = true;
          resolve();
        } else if (status !== "CLOSED") {
          settled = true;
          reject(err ?? new Error(status));
        }
      });
    });
  }

  send(msg: unknown) {
    // Chưa vào kênh thì bỏ tin: thư viện sẽ gửi vòng qua HTTP, vừa chậm vừa tốn hạn mức.
    if (!this.joined || !this.channel) return;
    void this.channel.send({ type: "broadcast", event: EVENT, payload: msg });
  }

  close() {
    const channel = this.channel;
    this.channel = null;
    this.joined = false;
    if (channel) void this.client.removeChannel(channel);
  }
}
