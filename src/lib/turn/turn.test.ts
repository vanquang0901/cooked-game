import { describe, expect, it } from "vitest";
import { isSameOrigin } from "@/lib/api/same-origin";
import { TURN_TTL, mintIceServers } from "./cloudflare";
import { cleanIceServers, hasRelay } from "./ice-servers";

/** Nội dung Cloudflare trả về khi cấp khóa, theo đúng tài liệu của họ. */
const CLOUDFLARE_BODY = {
  iceServers: [
    { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] },
    {
      urls: [
        "turn:turn.cloudflare.com:3478?transport=udp",
        "turn:turn.cloudflare.com:3478?transport=tcp",
        "turns:turn.cloudflare.com:5349?transport=tcp",
        "turns:turn.cloudflare.com:443?transport=tcp",
      ],
      username: "user-abc",
      credential: "pass-xyz",
    },
  ],
};

describe("lọc máy chủ ICE", () => {
  it("giữ nguyên danh sách đúng dạng của Cloudflare", () => {
    const servers = cleanIceServers(CLOUDFLARE_BODY.iceServers);
    expect(servers).toEqual(CLOUDFLARE_BODY.iceServers);
    expect(hasRelay(servers)).toBe(true);
  });

  it("bỏ mục sai dạng thay vì để trình duyệt từ chối cả cấu hình", () => {
    const servers = cleanIceServers([
      { urls: "stun:stun.example.com:3478" },
      { urls: ["turn:turn.example.com:3478"] },
      { urls: ["turn:turn.example.com:3478"], username: "u", credential: 42 },
      { urls: ["https://evil.example.com", 7, "stun:ok.example.com"] },
      { urls: [] },
      null,
      "stun:stun.example.com",
    ]);
    expect(servers).toEqual([{ urls: ["stun:stun.example.com:3478"] }, { urls: ["stun:ok.example.com"] }]);
    expect(hasRelay(servers)).toBe(false);
  });

  it("không phải danh sách thì coi như rỗng", () => {
    for (const raw of [undefined, null, {}, "stun:a", 3]) expect(cleanIceServers(raw)).toEqual([]);
  });
});

describe("xin khóa TURN từ Cloudflare", () => {
  const reply = (body: unknown, status = 201) => {
    const calls: { url: string; init: RequestInit }[] = [];
    const send = ((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(new Response(JSON.stringify(body), { status }));
    }) as unknown as typeof fetch;
    return { calls, send };
  };

  it("gọi đúng API với token ở header và trả về danh sách dùng được ngay", async () => {
    const { calls, send } = reply(CLOUDFLARE_BODY);
    const servers = await mintIceServers({ keyId: "key 1", token: "secret", fetch: send });
    expect(servers).toEqual(CLOUDFLARE_BODY.iceServers);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://rtc.live.cloudflare.com/v1/turn/keys/key%201/credentials/generate-ice-servers");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.headers).toMatchObject({ Authorization: "Bearer secret" });
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ ttl: TURN_TTL });
    // Token không được lọt vào đường dẫn hay nội dung gửi đi.
    expect(calls[0].url + String(calls[0].init.body)).not.toContain("secret");
  });

  it("Cloudflare từ chối thì báo lỗi", async () => {
    const { send } = reply({ error: "unauthorized" }, 401);
    await expect(mintIceServers({ keyId: "k", token: "t", fetch: send })).rejects.toThrow("401");
  });

  it("trả về mà không có máy chủ chuyển tiếp nào thì cũng là lỗi", async () => {
    for (const body of [{ iceServers: [CLOUDFLARE_BODY.iceServers[0]] }, { iceServers: "x" }, {}, null]) {
      const { send } = reply(body);
      await expect(mintIceServers({ keyId: "k", token: "t", fetch: send })).rejects.toThrow("chuyển tiếp");
    }
  });
});

describe("chỉ nhận yêu cầu từ chính trang của game", () => {
  const h = (init: Record<string, string>) => new Headers(init);

  it("trình duyệt báo cùng nguồn thì nhận, khác nguồn thì từ chối", () => {
    expect(isSameOrigin(h({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOrigin(h({ "sec-fetch-site": "cross-site", origin: "https://game.example", host: "game.example" }))).toBe(false);
    expect(isSameOrigin(h({ "sec-fetch-site": "same-site" }))).toBe(false);
    expect(isSameOrigin(h({ "sec-fetch-site": "none" }))).toBe(false);
  });

  it("trình duyệt cũ không gửi Sec-Fetch-Site: so nguồn gọi với tên miền đang phục vụ", () => {
    expect(isSameOrigin(h({ origin: "https://game.example", host: "game.example" }))).toBe(true);
    expect(isSameOrigin(h({ origin: "http://localhost:3210", host: "localhost:3210" }))).toBe(true);
    expect(isSameOrigin(h({ origin: "https://game.example", host: "internal:3000", "x-forwarded-host": "game.example" }))).toBe(true);
    expect(isSameOrigin(h({ origin: "https://evil.example", host: "game.example" }))).toBe(false);
    expect(isSameOrigin(h({ origin: "khong-phai-url", host: "game.example" }))).toBe(false);
  });

  it("không có header nào để nhận biết thì từ chối", () => {
    expect(isSameOrigin(h({}))).toBe(false);
    expect(isSameOrigin(h({ host: "game.example" }))).toBe(false);
  });
});
