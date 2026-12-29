import { describe, expect, it } from "vitest";
import type { RtcSignal } from "../net/protocol";
import type { Role } from "../net/room";
import { BEACON_MS, CONNECT_MS, MAX_TRIES, SHAKY_MS, VoiceLink, WANT_GAP_MS, type PeerLike } from "./link";

/** Kết nối WebRTC giả: ghi lại những gì được gọi, và cho test tự bấm "đã nối", "rớt"... */
class FakePeer {
  connectionState = "new";
  onicecandidate: ((e: { candidate: { toJSON(): RTCIceCandidateInit } | null }) => void) | null = null;
  ontrack: ((e: { track: unknown }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  closed = false;
  local: string | null = null;
  remote: string | null = null;
  added: string[] = [];
  /** Tiếng đang gửi đi, null là không gửi. */
  sending: unknown = null;
  swaps = 0;
  transceivers: { direction: string; sender: { replaceTrack(t: unknown): Promise<void> } }[] = [];

  constructor(public id: number) {}

  private transceiver(direction: string) {
    const tr = {
      direction,
      sender: {
        replaceTrack: (t: unknown) => {
          this.sending = t;
          this.swaps++;
          return Promise.resolve();
        },
      },
    };
    this.transceivers.push(tr);
    return tr;
  }
  addTransceiver(_kind: string, init: { direction: string }) {
    return this.transceiver(init.direction);
  }
  getTransceivers() {
    return this.transceivers;
  }
  createOffer() {
    return Promise.resolve({ type: "offer", sdp: `offer-${this.id}` });
  }
  createAnswer() {
    return Promise.resolve({ type: "answer", sdp: `answer-${this.id}` });
  }
  setLocalDescription(d: { sdp: string }) {
    this.local = d.sdp;
    return Promise.resolve();
  }
  setRemoteDescription(d: { type: string; sdp: string }) {
    if (d.type === "offer") this.transceiver("recvonly");
    this.remote = d.sdp;
    return Promise.resolve();
  }
  addIceCandidate(c: RTCIceCandidateInit) {
    if (!this.remote) return Promise.reject(new Error("chưa có mô tả của bên kia"));
    this.added.push(c.candidate ?? "");
    return Promise.resolve();
  }
  close() {
    this.closed = true;
  }

  /** Trình duyệt báo tình trạng kết nối vừa đổi. */
  state(s: string) {
    this.connectionState = s;
    this.onconnectionstatechange?.();
  }
  /** Trình duyệt vừa tìm ra một đường đi. */
  ice(candidate: string) {
    this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate }) } });
  }
  hear(track: unknown) {
    this.ontrack?.({ track });
  }
}

const MIC = { id: "mic" } as unknown as MediaStreamTrack;
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

function setup() {
  let now = 0;
  let nextId = 0;
  /** Mọi tin đã gửi, theo thứ tự: [người gửi, tin]. */
  const log: [Role, RtcSignal][] = [];
  /** Kênh phòng đang rớt: tin gửi đi không tới. */
  const net = { cut: false };

  const make = (role: Role) => {
    const side = {
      link: null as unknown as VoiceLink,
      peers: [] as FakePeer[],
      heard: [] as unknown[],
      other: null as VoiceLink | null,
      get peer() {
        return side.peers[side.peers.length - 1];
      },
    };
    side.link = new VoiceLink({
      role,
      now: () => now,
      send: (sig) => {
        const copy = JSON.parse(JSON.stringify(sig)) as RtcSignal;
        log.push([role, copy]);
        if (!net.cut) side.other?.receive(copy);
      },
      makePeer: () => {
        const p = new FakePeer(++nextId);
        side.peers.push(p);
        return p as unknown as PeerLike;
      },
      onTrack: (t) => side.heard.push(t),
      onChange: () => {},
    });
    return side;
  };
  const host = make("host");
  const guest = make("guest");
  host.other = guest.link;
  guest.other = host.link;

  /** Các máy đang chạy: mỗi máy được gõ nhịp một lần mỗi giây. */
  const running = [host.link, guest.link];
  /** Cho thời gian trôi, gõ nhịp mỗi giây như khi chạy thật. */
  const advance = async (ms: number) => {
    for (let t = 0; t < ms; t += 1000) {
      now += 1000;
      for (const link of running) link.tick();
      await settle();
    }
  };
  const sent = (t: RtcSignal["t"]) => log.filter(([, s]) => s.t === t);
  /** Hai trình duyệt báo đã nối xong. */
  const connect = () => {
    host.peer.state("connected");
    guest.peer.state("connected");
  };
  return { host, guest, log, net, running, advance, sent, connect, now: () => now };
}

/** Hai người đã ở trong phòng. */
async function together() {
  const t = setup();
  t.host.link.setPresent(true);
  t.guest.link.setPresent(true);
  await settle();
  return t;
}

/** Khách bật mic và cuộc gọi đã nối xong. */
async function talking() {
  const t = await together();
  t.guest.link.setTrack(MIC);
  await settle();
  t.connect();
  return t;
}

describe("voice: bắt tay", () => {
  it("chưa ai bật mic thì không có cuộc gọi nào", async () => {
    const { host, guest, advance, sent } = await together();
    await advance(10_000);
    expect(host.peers).toHaveLength(0);
    expect(guest.peers).toHaveLength(0);
    expect(sent("offer")).toHaveLength(0);
    expect(host.link.status).toBe("idle");
  });

  it("khách bật mic: chủ phòng mời, khách nhận lời, hai máy nối được", async () => {
    const { host, guest, sent, connect } = await together();
    guest.link.setTrack(MIC);
    await settle();
    expect(host.link.peerMic).toBe(true);
    expect(sent("offer").map(([who]) => who)).toEqual(["host"]);
    expect(sent("answer").map(([who]) => who)).toEqual(["guest"]);
    expect(guest.peer.remote).toBe(host.peer.local);
    expect(host.peer.remote).toBe(guest.peer.local);
    // Khách gửi tiếng của mình đi; chủ phòng chưa bật mic nên chỉ nghe.
    expect(guest.peer.sending).toBe(MIC);
    expect(guest.peer.transceivers[0].direction).toBe("sendrecv");
    expect(host.peer.sending).toBeNull();
    expect(host.link.status).toBe("connecting");
    connect();
    expect(host.link.status).toBe("connected");
    expect(guest.link.status).toBe("connected");
  });

  it("chủ phòng bật mic khi khách chưa bật: khách vẫn nghe được", async () => {
    const { host, guest, connect } = await together();
    host.link.setTrack(MIC);
    await settle();
    connect();
    expect(guest.link.peerMic).toBe(true);
    expect(guest.link.status).toBe("connected");
    expect(host.peer.sending).toBe(MIC);
    expect(guest.peer.sending).toBeNull();
    guest.peer.hear("tiếng chủ phòng");
    expect(guest.heard).toEqual(["tiếng chủ phòng"]);
  });

  it("bật mic trước khi người kia vào: có người là gọi ngay", async () => {
    const { host, guest, sent } = setup();
    host.link.setTrack(MIC);
    host.link.setPresent(false);
    await settle();
    expect(host.peers).toHaveLength(0);
    host.link.setPresent(true);
    guest.link.setPresent(true);
    await settle();
    expect(sent("offer")).toHaveLength(1);
    expect(guest.peer.remote).toBe(host.peer.local);
  });

  it("bật tắt mic khi đang có cuộc gọi không phải bắt tay lại", async () => {
    const { host, guest, sent } = await talking();
    host.link.setTrack(MIC);
    await settle();
    expect(host.peer.sending).toBe(MIC);
    guest.link.setTrack(null);
    await settle();
    expect(guest.peer.sending).toBeNull();
    expect(host.link.peerMic).toBe(false);
    expect(sent("offer")).toHaveLength(1);
    expect(host.peers).toHaveLength(1);
    expect(host.link.status).toBe("connected");
  });

  it("cả hai tắt mic: chủ phòng đóng cuộc gọi và khách đóng theo", async () => {
    const { host, guest, sent } = await talking();
    guest.link.setTrack(null);
    await settle();
    expect(sent("off")).toHaveLength(1);
    expect(host.peer.closed).toBe(true);
    expect(guest.peer.closed).toBe(true);
    expect(host.link.status).toBe("idle");
    expect(guest.link.status).toBe("idle");
    expect(guest.heard[guest.heard.length - 1]).toBeNull();
  });
});

describe("voice: đường đi giữa hai máy", () => {
  it("đường đi tìm được ở máy này được gửi sang máy kia", async () => {
    const { host, guest } = await talking();
    host.peer.ice("h1");
    guest.peer.ice("g1");
    await settle();
    expect(guest.peer.added).toEqual(["h1"]);
    expect(host.peer.added).toEqual(["g1"]);
  });

  it("đường đi tới trước lời mời được giữ lại rồi mới nạp", async () => {
    const { host, guest } = await together();
    guest.link.receive({ t: "ice", n: 1, c: { candidate: "sớm" } });
    host.link.setTrack(MIC);
    await settle();
    expect(guest.peer.added).toEqual(["sớm"]);
  });

  it("tin của cuộc gọi cũ bị bỏ", async () => {
    const { host, guest, connect } = await talking();
    const first = host.peer;
    // Cuộc gọi đầu hỏng, chủ phòng gọi lại.
    first.state("failed");
    await settle();
    connect();
    expect(host.peers).toHaveLength(2);
    expect(guest.peers).toHaveLength(2);
    guest.link.receive({ t: "ice", n: 1, c: { candidate: "cũ" } });
    guest.link.receive({ t: "offer", n: 1, sdp: "offer-cũ" });
    host.link.receive({ t: "answer", n: 1, sdp: "answer-cũ" });
    await settle();
    expect(guest.peers).toHaveLength(2);
    expect(guest.peer.added).toEqual([]);
    expect(host.peer.remote).toBe(guest.peer.local);
    // Kết nối cũ đã bỏ mà còn báo tình trạng thì không ảnh hưởng gì.
    first.state("failed");
    expect(host.link.status).toBe("connected");
  });
});

describe("voice: trục trặc", () => {
  it("không nối được: thử lại vài lần rồi báo hỏng, bật lại mic thì thử lại từ đầu", async () => {
    const { host, guest, advance, sent } = await together();
    guest.link.setTrack(MIC);
    await advance((CONNECT_MS + 2000) * (MAX_TRIES + 1));
    expect(host.link.status).toBe("failed");
    expect(guest.link.status).toBe("failed");
    const tries = sent("offer").length;
    expect(tries).toBe(MAX_TRIES);
    // Đã thôi thì không gọi nữa, kẻo quấy rầy mãi.
    await advance(60_000);
    expect(sent("offer")).toHaveLength(tries);
    guest.link.setTrack(null);
    await settle();
    expect(guest.link.status).toBe("idle");
    expect(host.link.status).toBe("idle");
    guest.link.setTrack(MIC);
    await settle();
    expect(sent("offer")).toHaveLength(tries + 1);
    expect(host.link.status).toBe("connecting");
  });

  it("đường truyền chập chờn rồi tự hồi thì giữ nguyên cuộc gọi", async () => {
    const { host, guest, advance, sent } = await talking();
    host.peer.state("disconnected");
    expect(host.link.status).toBe("connecting");
    await advance(SHAKY_MS - 2000);
    host.peer.state("connected");
    await advance(SHAKY_MS);
    expect(host.link.status).toBe("connected");
    expect(host.peers).toHaveLength(1);
    expect(guest.peers).toHaveLength(1);
    expect(sent("offer")).toHaveLength(1);
  });

  it("đường truyền đứt hẳn thì gọi lại", async () => {
    const { host, guest, advance, connect } = await talking();
    host.peer.state("disconnected");
    guest.peer.state("disconnected");
    await advance(SHAKY_MS + 2000);
    expect(host.peers).toHaveLength(2);
    expect(guest.peers).toHaveLength(2);
    expect(host.peers[0].closed).toBe(true);
    expect(guest.peer.sending).toBe(MIC);
    connect();
    expect(guest.link.status).toBe("connected");
  });

  it("khách tải lại trang: máy mới xin gọi lại và nghe được ngay", async () => {
    const t = await talking();
    const { host, advance, sent } = t;
    host.link.setTrack(MIC);
    await settle();
    // Máy khách mới chưa biết gì: không có cuộc gọi, chưa bật mic.
    const log: RtcSignal[] = [];
    const peers: FakePeer[] = [];
    const fresh = new VoiceLink({
      role: "guest",
      now: t.now,
      send: (sig) => {
        log.push(sig);
        host.link.receive(sig);
      },
      makePeer: () => {
        const p = new FakePeer(100 + peers.length);
        peers.push(p);
        return p as unknown as PeerLike;
      },
      onTrack: () => {},
      onChange: () => {},
    });
    host.other = fresh;
    t.guest.link.dispose();
    t.running[1] = fresh;
    fresh.setPresent(true);
    // Khách mới báo mic đang tắt; chủ phòng vẫn bật mic nên cuộc gọi phải được dựng lại.
    await advance(BEACON_MS + WANT_GAP_MS + 2000);
    expect(log.some((s) => s.t === "want")).toBe(true);
    expect(peers).toHaveLength(1);
    expect(peers[0].remote).toBe(host.peer.local);
    expect(sent("offer").length).toBeGreaterThanOrEqual(2);
  });

  it("tin báo mic bị rớt vẫn tới nhờ được nhắc lại", async () => {
    const { host, guest, net, advance, sent } = await together();
    net.cut = true;
    guest.link.setTrack(MIC);
    await settle();
    expect(host.link.peerMic).toBe(false);
    net.cut = false;
    await advance(1000);
    expect(host.link.peerMic).toBe(true);
    expect(sent("offer")).toHaveLength(1);
    expect(guest.peer.remote).toBe(host.peer.local);
  });

  it("tin đóng cuộc gọi bị rớt: khách không kéo chủ phòng gọi lại mãi", async () => {
    const { host, guest, net, advance, sent } = await talking();
    host.link.setTrack(MIC);
    guest.link.setTrack(null);
    await settle();
    net.cut = true;
    host.link.setTrack(null);
    await settle();
    net.cut = false;
    expect(host.peer.closed).toBe(true);
    expect(guest.peer.closed).toBe(false);
    // Bên khách thấy đường truyền đứt, bỏ cuộc gọi; không ai bật mic nên không xin gọi lại.
    guest.peer.state("disconnected");
    await advance(SHAKY_MS + 2000);
    expect(guest.peer.closed).toBe(true);
    expect(guest.link.status).toBe("idle");
    expect(sent("offer")).toHaveLength(1);
  });

  it("người kia vắng mặt thì không gọi, cuộc gọi đang chạy vẫn được giữ", async () => {
    const { host, guest, advance, sent } = await talking();
    host.link.setPresent(false);
    await advance(10_000);
    expect(host.peers).toHaveLength(1);
    expect(host.peer.closed).toBe(false);
    expect(host.link.status).toBe("connected");
    // Cuộc gọi hỏng lúc người kia vắng: chờ họ có mặt lại rồi mới gọi.
    host.peer.state("failed");
    await advance(5000);
    expect(host.peers).toHaveLength(1);
    host.link.setPresent(true);
    await settle();
    expect(host.peers).toHaveLength(2);
    expect(guest.peers).toHaveLength(2);
    expect(sent("offer")).toHaveLength(2);
  });

  it("trình duyệt không có WebRTC: báo hỏng chứ không vỡ", async () => {
    const changes: string[] = [];
    const link = new VoiceLink({
      role: "host",
      now: () => 0,
      send: () => {},
      makePeer: () => {
        throw new Error("không có RTCPeerConnection");
      },
      onTrack: () => {},
      onChange: () => changes.push(link.status),
    });
    link.setPresent(true);
    link.setTrack(MIC);
    await settle();
    link.tick();
    expect(link.status).toBe("failed");
    expect(changes).toContain("failed");
  });
});
