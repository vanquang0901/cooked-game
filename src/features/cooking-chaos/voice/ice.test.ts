import { describe, expect, it } from "vitest";
import { FRESH_MS, IceSource, RETRY_MS, STUN_ONLY } from "./ice";

const TURN = { urls: ["turn:turn.example.com:3478?transport=udp"], username: "u", credential: "p" };
const STUN = { urls: ["stun:stun.example.com:3478"] };

function setup(reply: () => Promise<unknown>) {
  let now = 0;
  let calls = 0;
  const ice = new IceSource({
    now: () => now,
    fetch: () => {
      calls++;
      return reply();
    },
  });
  return {
    ice,
    calls: () => calls,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe("máy chủ ICE cho voice", () => {
  it("chưa hỏi server lần nào thì đã có sẵn STUN để gọi", () => {
    const { ice, calls } = setup(() => Promise.resolve(null));
    expect(ice.servers).toEqual(STUN_ONLY);
    expect(ice.relay).toBe(false);
    expect(ice.fresh).toBe(false);
    expect(calls()).toBe(0);
  });

  it("server có TURN: dùng danh sách của server", async () => {
    const { ice } = setup(() => Promise.resolve({ data: { iceServers: [STUN, TURN], ttl: 43_200 } }));
    await ice.refresh();
    expect(ice.servers).toEqual([STUN, TURN]);
    expect(ice.relay).toBe(true);
    expect(ice.fresh).toBe(true);
  });

  it("server chưa cấu hình TURN: vẫn gọi bằng STUN, không hỏi lại liên tục", async () => {
    const { ice, calls, advance } = setup(() => Promise.resolve({ data: { iceServers: [], ttl: 0 } }));
    await ice.refresh();
    expect(ice.servers).toEqual(STUN_ONLY);
    expect(ice.relay).toBe(false);
    advance(FRESH_MS - 1000);
    await ice.refresh();
    expect(calls()).toBe(1);
  });

  it("nhiều nơi cùng cần một lúc thì chỉ hỏi server một lần", async () => {
    const { ice, calls } = setup(() => new Promise((r) => setTimeout(() => r({ data: { iceServers: [TURN], ttl: 43_200 } }), 5)));
    await Promise.all([ice.refresh(), ice.refresh(), ice.refresh()]);
    expect(calls()).toBe(1);
    await ice.refresh();
    expect(calls()).toBe(1);
  });

  it("cấu hình cũ thì hỏi lại để khóa TURN luôn còn hạn dài", async () => {
    const { ice, calls, advance } = setup(() => Promise.resolve({ data: { iceServers: [TURN], ttl: 43_200 } }));
    await ice.refresh();
    advance(FRESH_MS + 1);
    expect(ice.fresh).toBe(false);
    await ice.refresh();
    expect(calls()).toBe(2);
  });

  it("khóa sống ngắn thì hỏi lại khi mới đi được nửa đời", async () => {
    const { ice, advance } = setup(() => Promise.resolve({ data: { iceServers: [TURN], ttl: 600 } }));
    await ice.refresh();
    advance(299_000);
    expect(ice.fresh).toBe(true);
    advance(2000);
    expect(ice.fresh).toBe(false);
  });

  it("không hỏi được server: gọi bằng STUN, lát sau thử lại", async () => {
    let fail = true;
    const { ice, calls, advance } = setup(() => (fail ? Promise.reject(new Error("mất mạng")) : Promise.resolve({ data: { iceServers: [TURN], ttl: 43_200 } })));
    await ice.refresh();
    expect(ice.servers).toEqual(STUN_ONLY);
    // Vừa hỏng xong thì chưa hỏi lại ngay, kẻo mỗi tin tới lại hỏi một lần.
    await ice.refresh();
    expect(calls()).toBe(1);
    fail = false;
    advance(RETRY_MS + 1);
    await ice.refresh();
    expect(calls()).toBe(2);
    expect(ice.relay).toBe(true);
  });

  it("đang có khóa TURN mà lần hỏi lại bị hỏng thì giữ khóa cũ", async () => {
    let fail = false;
    const { ice, advance } = setup(() => (fail ? Promise.reject(new Error("502")) : Promise.resolve({ data: { iceServers: [TURN], ttl: 43_200 } })));
    await ice.refresh();
    fail = true;
    advance(FRESH_MS + 1);
    await ice.refresh();
    expect(ice.servers).toEqual([TURN]);
  });

  it("server trả về thứ lạ thì coi như chưa có TURN", async () => {
    for (const body of [null, "x", { data: null }, { data: { iceServers: [{ urls: ["turn:a"] }] } }, { iceServers: [TURN] }]) {
      const { ice } = setup(() => Promise.resolve(body));
      await ice.refresh();
      expect(ice.servers).toEqual(STUN_ONLY);
    }
  });
});
