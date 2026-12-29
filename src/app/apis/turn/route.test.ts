import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TURN_TTL } from "@/lib/turn/cloudflare";

// Route dùng chung khung với các API cần đăng nhập; ở đây không cần tới phần đó.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: () => Promise.resolve(null) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => Promise.resolve({}) }));

import { POST } from "./route";

const ICE = [
  { urls: ["stun:stun.cloudflare.com:3478"] },
  { urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "user-abc", credential: "pass-xyz" },
];

function call(headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) {
  const request = new NextRequest("http://localhost:3210/apis/turn", { method: "POST", headers });
  return POST(request, { params: Promise.resolve({}) });
}

function configure(reply: () => Promise<Response>) {
  vi.stubEnv("CLOUDFLARE_TURN_KEY_ID", "key-1");
  vi.stubEnv("CLOUDFLARE_TURN_API_TOKEN", "bi-mat");
  const send = vi.fn<typeof fetch>(() => reply());
  vi.stubGlobal("fetch", send);
  return send;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /apis/turn", () => {
  it("có khóa Cloudflare: trả về máy chủ chuyển tiếp, không lộ token, không cho cache", async () => {
    const send = configure(() => Promise.resolve(new Response(JSON.stringify({ iceServers: ICE }), { status: 201 })));
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ data: { iceServers: ICE, ttl: TURN_TTL } });
    expect(text).not.toContain("bi-mat");
    expect(send).toHaveBeenCalledTimes(1);
    expect(String(send.mock.calls[0][0])).toContain("/keys/key-1/credentials/generate-ice-servers");
  });

  it("chưa cấu hình: trả danh sách rỗng để client dùng STUN, không gọi Cloudflare", async () => {
    vi.stubEnv("CLOUDFLARE_TURN_KEY_ID", "");
    vi.stubEnv("CLOUDFLARE_TURN_API_TOKEN", "");
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { iceServers: [], ttl: 0 } });
    expect(send).not.toHaveBeenCalled();
  });

  it("Cloudflare lỗi: báo 502 và không lộ chi tiết lỗi hay token", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    configure(() => Promise.resolve(new Response("invalid token bi-mat", { status: 401 })));
    const res = await call();
    expect(res.status).toBe(502);
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe("turn_unavailable");
    expect(text).not.toContain("bi-mat");
  });

  it("gọi từ trang khác hoặc không rõ nguồn: từ chối, không xin khóa", async () => {
    const send = configure(() => Promise.resolve(new Response(JSON.stringify({ iceServers: ICE }), { status: 201 })));
    const strangers: Record<string, string>[] = [{ "sec-fetch-site": "cross-site", origin: "https://evil.example" }, {}];
    for (const headers of strangers) {
      const res = await call(headers);
      expect(res.status).toBe(403);
    }
    expect(send).not.toHaveBeenCalled();
  });
});
