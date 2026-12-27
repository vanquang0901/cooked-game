import { describe, expect, it } from "vitest";
import type { ChefInput } from "../types";
import {
  AWAY_MS,
  HOST_GONE_MS,
  INPUT_KEEPALIVE,
  InputSender,
  JOIN_TIMEOUT_MS,
  LOST_MS,
  NET_VERSION,
  RemoteInput,
  makeRoomCode,
  normalizeRoomCode,
  parseMsg,
  type InputWire,
  type RoomState,
  type RtcSignal,
  type SnapMsg,
} from "./protocol";
import { Room, type CloseReason, type Role } from "./room";
import type { LinkStatus, Transport } from "./transport";

/** Kênh phát sóng giả ngay trong bộ nhớ: gửi là tới liền, và cắt được mạng theo ý muốn. */
class Hub {
  ports = new Set<Port>();
  log: unknown[] = [];
  port() {
    return new Port(this);
  }
}

class Port implements Transport {
  onMessage: ((msg: unknown) => void) | null = null;
  onStatus: ((status: LinkStatus) => void) | null = null;
  /** true = máy này đang rớt mạng: không gửi được và không nhận được gì. */
  cut = false;
  constructor(private hub: Hub) {}
  open() {
    this.hub.ports.add(this);
    return Promise.resolve();
  }
  send(msg: unknown) {
    if (this.cut || !this.hub.ports.has(this)) return;
    const data = JSON.parse(JSON.stringify(msg)) as unknown;
    this.hub.log.push(data);
    for (const p of [...this.hub.ports]) if (p !== this && !p.cut) p.onMessage?.(data);
  }
  close() {
    this.hub.ports.delete(this);
  }
}

const SKINS = ["cat", "frog", "rabbit", "pig"];

function setup() {
  const hub = new Hub();
  let now = 0;
  const rooms: Room[] = [];
  const make = (role: Role, skin = "cat", id?: string) => {
    const port = hub.port();
    const seen = {
      states: [] as [RoomState, RoomState | null][],
      peers: [] as [boolean, string][],
      inputs: [] as [number, InputWire][],
      snaps: [] as SnapMsg[],
      pauses: [] as boolean[],
      signals: [] as RtcSignal[],
      closed: [] as CloseReason[],
    };
    const room = new Room({
      role,
      code: "ABCDE",
      transport: port,
      skin,
      skins: SKINS,
      level: 2,
      id,
      now: () => now,
      autoTick: false,
      hooks: {
        change: () => {},
        state: (next, prev) => seen.states.push([next, prev]),
        peer: (present, why) => seen.peers.push([present, why]),
        input: (round, d) => seen.inputs.push([round, d]),
        snap: (msg) => seen.snaps.push(msg),
        pause: (on) => seen.pauses.push(on),
        signal: (d) => seen.signals.push(d),
        closed: (reason) => seen.closed.push(reason),
      },
    });
    rooms.push(room);
    return { room, port, seen };
  };
  /** Cho thời gian trôi, gõ nhịp các phòng 4 lần mỗi giây như khi chạy thật. */
  const advance = (ms: number, who: Room[] = rooms) => {
    for (let t = 0; t < ms; t += 250) {
      now += 250;
      for (const r of who) r.tick();
    }
  };
  /** Tab ẩn lâu: trình duyệt chỉ cho timer của những phòng này chạy mỗi phút một lần. */
  const throttled = (ms: number, asleep: Room[], awake: Room[] = []) => {
    for (let t = 0; t < ms; t += 250) {
      now += 250;
      for (const r of awake) r.tick();
      if ((t + 250) % 60_000 === 0) for (const r of asleep) r.tick();
    }
  };
  return { hub, make, advance, throttled, now: () => now };
}

async function joined() {
  const t = setup();
  const host = t.make("host", "cat");
  await host.room.open();
  const guest = t.make("guest", "frog");
  await guest.room.open();
  return { ...t, host, guest };
}

describe("phòng chơi: bắt tay", () => {
  it("khách nhập đúng mã thì vào được và nhận trạng thái phòng của chủ phòng", async () => {
    const { host, guest } = await joined();
    expect(host.room.status).toBe("open");
    expect(guest.room.status).toBe("open");
    expect(host.room.peer).toBe(true);
    expect(guest.room.peer).toBe(true);
    expect(host.seen.peers).toEqual([[true, "joined"]]);
    expect(guest.room.state).toEqual(host.room.state);
    expect(guest.room.state).toMatchObject({ level: 2, skins: ["cat", "frog"], phase: "lobby" });
    expect(guest.seen.states).toHaveLength(1);
    expect(guest.seen.states[0][1]).toBeNull();
    expect([host.room.seat, guest.room.seat]).toEqual([0, 1]);
  });

  it("hai người chọn trùng đầu bếp thì chủ phòng xếp cho khách đầu bếp khác", async () => {
    const t = setup();
    const host = t.make("host", "frog");
    await host.room.open();
    const guest = t.make("guest", "frog");
    await guest.room.open();
    expect(guest.room.state.skins).toEqual(["frog", "cat"]);
    // Khách đổi sang đầu bếp hợp lệ thì được; đòi đúng đầu bếp của chủ phòng thì không.
    guest.room.setSkin("pig");
    expect(host.room.state.skins).toEqual(["frog", "pig"]);
    expect(guest.room.state.skins).toEqual(["frog", "pig"]);
    guest.room.setSkin("frog");
    expect(host.room.state.skins[1]).not.toBe("frog");
    guest.room.setSkin("khong-co");
    expect(SKINS).toContain(host.room.state.skins[1]);
    // Chủ phòng đổi sang đầu bếp khách đang dùng: khách bị dời sang đầu bếp khác.
    host.room.setSkin(host.room.state.skins[1]);
    expect(host.room.state.skins[0]).not.toBe(host.room.state.skins[1]);
    expect(guest.room.state).toEqual(host.room.state);
  });

  it("nhập mã của phòng không tồn tại thì báo không tìm thấy sau vài giây", async () => {
    const t = setup();
    const guest = t.make("guest");
    await guest.room.open();
    t.advance(JOIN_TIMEOUT_MS - 500);
    expect(guest.room.status).toBe("connecting");
    t.advance(1000);
    expect(guest.seen.closed).toEqual(["not-found"]);
    expect(guest.room.status).toBe("closed");
    // Trong lúc chờ, lời chào được gửi lại mỗi giây phòng khi chủ phòng vào kênh chậm hơn.
    expect(t.hub.log.filter((m) => (m as { k: string }).k === "hello").length).toBeGreaterThan(5);
  });

  it("chủ phòng mở kênh chậm hơn khách vẫn ghép được nhờ lời chào gửi lại", async () => {
    const t = setup();
    const guest = t.make("guest");
    await guest.room.open();
    t.advance(2000);
    const host = t.make("host");
    await host.room.open();
    t.advance(1000);
    expect(guest.room.status).toBe("open");
    expect(host.room.peer).toBe(true);
  });

  it("phòng chỉ có hai chỗ: người thứ ba bị từ chối", async () => {
    const { make, host, guest } = await joined();
    const third = make("guest", "pig");
    await third.room.open();
    expect(third.seen.closed).toEqual(["full"]);
    expect(host.room.peer).toBe(true);
    expect(guest.room.status).toBe("open");
  });

  it("máy chạy phiên bản giao thức khác bị từ chối", async () => {
    const t = setup();
    const host = t.make("host");
    await host.room.open();
    const guest = t.make("guest", "frog", "guest-old");
    // Giả làm một bản game cũ: tự gửi lời chào với số phiên bản khác.
    guest.port.send = ((send) => (msg: unknown) => send.call(guest.port, (msg as { k: string }).k === "hello" ? { ...(msg as object), v: NET_VERSION + 1 } : msg))(guest.port.send);
    await guest.room.open();
    expect(guest.seen.closed).toEqual(["version"]);
    expect(host.room.peer).toBe(false);
  });
});

describe("phòng chơi: trạng thái và tin trong trận", () => {
  it("chỉ chủ phòng đổi được trạng thái phòng, khách nhận ngay", async () => {
    const { host, guest } = await joined();
    host.room.setState({ level: 4, intro: true });
    expect(guest.room.state).toMatchObject({ level: 4, intro: true });
    expect(guest.seen.states.at(-1)?.[1]).toMatchObject({ level: 2, intro: false });
    guest.room.setState({ level: 0 });
    expect(guest.room.state.level).toBe(4);
    expect(host.room.state.level).toBe(4);
    host.room.setState({ phase: "countdown", round: 1, seed: 42 });
    expect(guest.room.state).toMatchObject({ phase: "countdown", round: 1, seed: 42 });
  });

  it("phím bấm đi từ khách lên chủ phòng, snapshot đi từ chủ phòng xuống khách", async () => {
    const { host, guest } = await joined();
    guest.room.sendInput(3, [10, 100, 0, 1, 0, 0]);
    expect(host.seen.inputs).toEqual([[3, [10, 100, 0, 1, 0, 0]]]);
    const snap = { t: 1, e: 2, s: 3, c: 0, o: 0, x: 0, st: [0, 0, 0, 0, 0, 0], ch: [], sn: [], fl: [], sh: [], or: [], th: 0 } as const;
    host.room.sendSnap(3, 12, snap as never, [{ type: "tick", left: 3 }]);
    expect(guest.seen.snaps).toHaveLength(1);
    expect(guest.seen.snaps[0]).toMatchObject({ r: 3, a: 12, ev: [{ type: "tick", left: 3 }] });
    // Sai chiều thì không có gì xảy ra.
    host.room.sendInput(3, [1, 0, 0, 0, 0, 0]);
    guest.room.sendSnap(3, 0, snap as never, []);
    expect(host.seen.inputs).toHaveLength(1);
    expect(guest.seen.snaps).toHaveLength(1);
  });

  it("tin của người lạ trong kênh bị bỏ qua", async () => {
    const { hub, host, guest } = await joined();
    const stranger = hub.port();
    await stranger.open();
    stranger.send({ k: "in", from: "nguoi-la", r: 0, d: [1, 100, 100, 5, 5, 5] });
    stranger.send({ k: "pause", from: "nguoi-la", on: true });
    stranger.send({ k: "bye", from: "nguoi-la" });
    stranger.send({ k: "state", from: "nguoi-la", state: { ...host.room.state, level: 0 } });
    stranger.send({ k: "snap", from: "nguoi-la", r: 0, a: 0, d: {}, ev: [] });
    stranger.send("rác");
    stranger.send({ k: "in" });
    expect(host.seen.inputs).toHaveLength(0);
    expect(host.seen.pauses).toHaveLength(0);
    expect(host.room.peer).toBe(true);
    expect(guest.room.state.level).toBe(2);
    expect(guest.seen.snaps).toHaveLength(0);
    expect(guest.room.status).toBe("open");
  });

  it("tín hiệu voice đi cả hai chiều, và chỉ giữa hai người trong phòng", async () => {
    const { hub, host, guest } = await joined();
    host.room.sendSignal({ t: "offer", n: 1, sdp: "v=0" });
    guest.room.sendSignal({ t: "answer", n: 1, sdp: "v=0" });
    guest.room.sendSignal({ t: "ice", n: 1, c: { candidate: "candidate:1", sdpMid: "0" } });
    expect(guest.seen.signals).toEqual([{ t: "offer", n: 1, sdp: "v=0" }]);
    expect(host.seen.signals).toEqual([
      { t: "answer", n: 1, sdp: "v=0" },
      { t: "ice", n: 1, c: { candidate: "candidate:1", sdpMid: "0" } },
    ]);
    // Người lạ biết mã phòng chen lời mời vào kênh: cả hai máy đều bỏ qua.
    const stranger = hub.port();
    await stranger.open();
    stranger.send({ k: "rtc", from: "stranger", d: { t: "offer", n: 2, sdp: "v=0" } });
    expect(guest.seen.signals).toHaveLength(1);
    expect(host.seen.signals).toHaveLength(2);
  });

  it("chưa có ai trong phòng thì tín hiệu voice không được gửi đi", async () => {
    const t = setup();
    const host = t.make("host");
    await host.room.open();
    host.room.sendSignal({ t: "mic", on: true });
    expect(t.hub.log).toEqual([]);
  });

  it("khách xin tạm dừng, chủ phòng là người quyết định", async () => {
    const { host, guest } = await joined();
    guest.room.requestPause(true);
    guest.room.requestPause(false);
    expect(host.seen.pauses).toEqual([true, false]);
  });

  it("đo được độ trễ khứ hồi và báo cho cả hai máy", async () => {
    const { host, guest, advance } = await joined();
    advance(5000);
    // Kênh giả gửi tức thì nên độ trễ là 0, nhưng phải đo được chứ không còn là null.
    expect(guest.room.rtt).toBe(0);
    expect(host.room.rtt).toBe(0);
  });
});

describe("phòng chơi: mất kết nối", () => {
  it("khách rớt mạng: chủ phòng biết sau vài giây, khách có mạng lại thì ghép tiếp", async () => {
    const { host, guest, advance } = await joined();
    advance(3000);
    guest.port.cut = true;
    advance(LOST_MS - 1000);
    expect(host.room.peer).toBe(true);
    advance(3000);
    expect(host.room.peer).toBe(false);
    expect(host.seen.peers.at(-1)).toEqual([false, "lost"]);
    // Mạng của khách trở lại trước khi khách bỏ cuộc: nhịp hỏi thăm kế tiếp nối lại hai máy.
    guest.port.cut = false;
    advance(2500);
    expect(host.room.peer).toBe(true);
    expect(host.seen.peers.at(-1)).toEqual([true, "joined"]);
    expect(guest.room.status).toBe("open");
  });

  it("khách bấm rời phòng: chủ phòng biết ngay và nhận được khách mới", async () => {
    const { make, host, guest } = await joined();
    guest.room.leave();
    expect(host.room.peer).toBe(false);
    expect(host.seen.peers.at(-1)).toEqual([false, "left"]);
    expect(guest.seen.closed).toEqual([]);
    const next = make("guest", "pig");
    await next.room.open();
    expect(next.room.status).toBe("open");
    expect(host.room.state.skins).toEqual(["cat", "pig"]);
  });

  it("khách tải lại trang rồi vào lại giữa trận: nhận đúng trận đang chơi", async () => {
    const { make, host, guest, advance } = await joined();
    host.room.setState({ phase: "play", round: 3, seed: 77, level: 1 });
    guest.port.cut = true;
    advance(LOST_MS + 1000);
    expect(host.room.peer).toBe(false);
    const back = make("guest", "frog");
    await back.room.open();
    expect(back.room.status).toBe("open");
    expect(back.seen.states[0][0]).toMatchObject({ phase: "play", round: 3, seed: 77, level: 1 });
    expect(host.seen.peers.at(-1)).toEqual([true, "joined"]);
    // Khách cũ (nếu còn sống ở đâu đó) không còn chỗ trong phòng nữa.
    guest.port.cut = false;
    advance(2500);
    expect(guest.seen.closed).toEqual(["full"]);
  });

  it("chủ phòng bấm rời: khách được báo ngay", async () => {
    const { host, guest } = await joined();
    host.room.leave();
    expect(guest.seen.closed).toEqual(["host-left"]);
    expect(guest.room.status).toBe("closed");
  });

  it("chủ phòng mất hút: khách thấy báo chờ rồi tự về sau khoảng 12 giây", async () => {
    const { host, guest, advance } = await joined();
    host.room.setState({ phase: "play", round: 1 });
    advance(1000);
    host.port.cut = true;
    advance(3000);
    expect(guest.room.waiting).toBe(true);
    expect(guest.seen.closed).toEqual([]);
    advance(HOST_GONE_MS);
    expect(guest.seen.closed).toEqual(["host-lost"]);
  });

  it("chủ phòng chỉ chập chờn một lúc thì trận vẫn tiếp tục", async () => {
    const { host, guest, advance } = await joined();
    host.room.setState({ phase: "play", round: 1 });
    host.port.cut = true;
    advance(4000);
    expect(guest.room.waiting).toBe(true);
    host.port.cut = false;
    advance(2500);
    expect(guest.room.waiting).toBe(false);
    expect(guest.room.status).toBe("open");
    expect(host.room.peer).toBe(true);
  });
});

describe("phòng chơi: tab bị trình duyệt cho ngủ", () => {
  it("cả hai tab ẩn vài phút rồi mở lại: vẫn còn trong phòng, không ai bị coi là mất", async () => {
    const { host, guest, advance, throttled } = await joined();
    advance(3000);
    throttled(200_000, [host.room, guest.room]);
    advance(3000);
    expect(guest.seen.closed).toEqual([]);
    expect(guest.room.status).toBe("open");
    expect(host.room.peer).toBe(true);
    expect(host.seen.peers).toEqual([[true, "joined"]]);
    expect(guest.room.waiting).toBe(false);
  });

  it("chỉ tab của khách ẩn lâu: chủ phòng thấy khách mất, khách mở lại tab là tự vào tiếp", async () => {
    const { host, guest, advance, throttled } = await joined();
    advance(3000);
    throttled(150_000, [guest.room], [host.room]);
    expect(host.seen.peers.some(([present, why]) => !present && why === "lost")).toBe(true);
    // Khách chưa hề tự rời phòng dù suốt lúc ngủ chỉ nghe được chủ phòng mỗi phút một lần.
    expect(guest.seen.closed).toEqual([]);
    advance(2500);
    expect(guest.room.status).toBe("open");
    expect(host.room.peer).toBe(true);
    expect(host.seen.peers.at(-1)).toEqual([true, "joined"]);
  });

  it("chỉ tab của chủ phòng ẩn lâu: khách vẫn được trả lời đều nên không ai mất ai", async () => {
    const { host, guest, throttled, advance } = await joined();
    advance(3000);
    throttled(200_000, [host.room], [guest.room]);
    expect(guest.seen.closed).toEqual([]);
    expect(guest.room.waiting).toBe(false);
    expect(host.seen.peers).toEqual([[true, "joined"]]);
  });

  it("khách xin tạm dừng rồi chuyển tab: chủ phòng chờ lâu hơn trước khi báo rớt mạng", async () => {
    const { host, guest, advance, throttled } = await joined();
    host.room.setState({ phase: "play", round: 1 });
    advance(1000);
    host.room.setState({ phase: "paused", pausedBy: 1 });
    throttled(120_000, [guest.room], [host.room]);
    expect(host.room.peer).toBe(true);
    expect(host.seen.peers).toEqual([[true, "joined"]]);
    // Còn nếu khách mất hẳn thì hết thời gian chờ vẫn báo.
    guest.port.cut = true;
    advance(AWAY_MS + 1000, [host.room]);
    expect(host.seen.peers.at(-1)).toEqual([false, "lost"]);
  });

  it("máy khách ngủ dậy mà chủ phòng đã đi thật: vẫn phát hiện được sau khoảng 12 giây", async () => {
    const { host, guest, advance, throttled } = await joined();
    advance(3000);
    host.port.cut = true;
    throttled(120_000, [guest.room]);
    expect(guest.seen.closed).toEqual([]);
    advance(HOST_GONE_MS + 1000, [guest.room]);
    expect(guest.seen.closed).toEqual(["host-lost"]);
  });
});

describe("mã phòng và kiểm tra tin nhắn", () => {
  it("mã phòng dễ đọc, gõ kiểu nào cũng nhận ra", () => {
    for (let i = 0; i < 200; i++) {
      const code = makeRoomCode();
      expect(code).toMatch(/^[A-HJ-KM-NP-Z2-9]{5}$/);
      expect(normalizeRoomCode(` ${code.slice(0, 2).toLowerCase()}-${code.slice(2)} `)).toBe(code);
    }
    expect(normalizeRoomCode("ABC")).toBeNull();
    expect(normalizeRoomCode("ABCDEF")).toBeNull();
    expect(normalizeRoomCode("AB0DE")).toBeNull();
    expect(normalizeRoomCode("ABIDE")).toBeNull();
  });

  it("tin sai dạng không lọt qua", () => {
    const state: RoomState = { level: 0, intro: false, skins: ["cat", "frog"], phase: "lobby", round: 0, seed: 0, pausedBy: -1 };
    expect(parseMsg({ k: "state", from: "a", state })).not.toBeNull();
    expect(parseMsg({ k: "state", from: "a", state: { ...state, phase: "hack" } })).toBeNull();
    expect(parseMsg({ k: "state", from: "a", state: { ...state, skins: ["cat"] } })).toBeNull();
    expect(parseMsg({ k: "state", state })).toBeNull();
    expect(parseMsg({ k: "hello", from: "a", v: "1", skin: "cat" })).toBeNull();
    expect(parseMsg({ k: "in", from: "a", r: 1, d: "x" })).toBeNull();
    expect(parseMsg({ k: "snap", from: "a", r: 1, a: 0, d: null, ev: [] })).toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "mic", on: true } })).not.toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "ice", n: 1, c: { candidate: "" } } })).not.toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "mic", on: 1 } })).toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "offer", n: 1, sdp: "" } })).toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "offer", n: 1, sdp: "x".repeat(30_000) } })).toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "ice", n: 1, c: null } })).toBeNull();
    expect(parseMsg({ k: "rtc", from: "a", d: { t: "hack" } })).toBeNull();
    expect(parseMsg({ k: "rtc", from: "a" })).toBeNull();
    expect(parseMsg({ k: "la", from: "a" })).toBeNull();
    expect(parseMsg(null)).toBeNull();
    expect(parseMsg("hello")).toBeNull();
  });
});

describe("phím bấm qua mạng", () => {
  const idle: ChefInput = { mx: 0, mz: 0, grab: false, work: false, dash: false };

  it("mỗi cú bấm tới chủ phòng đúng một lần, kể cả khi tin bị gửi lặp hoặc rớt", () => {
    const sender = new InputSender();
    const remote = new RemoteInput();
    const sent: InputWire[] = [];
    let presses = 0;
    let grabs = 0;
    // Khách chơi 10 giây ở 60 khung/giây, cứ 37 khung bấm Lấy một lần.
    for (let f = 0; f < 600; f++) {
      const press = f % 37 === 5;
      if (press) presses++;
      const wire = sender.update({ ...idle, mx: f % 120 < 60 ? 1 : 0, grab: press }, f, 1 / 60);
      if (wire) {
        sent.push(wire);
        // Mạng tệ: rớt một phần ba số tin, số còn lại có tin tới hai lần.
        if (sent.length % 3 !== 0) {
          remote.receive(wire);
          if (sent.length % 4 === 0) remote.receive(wire);
        }
      }
      if (remote.read().grab) grabs++;
    }
    expect(presses).toBeGreaterThan(10);
    expect(grabs).toBe(presses);
    // Không đổi phím thì chỉ gửi nhịp giữ kết nối, không gửi mỗi khung hình.
    expect(sent.length).toBeLessThan(600 / (INPUT_KEEPALIVE * 60) + presses * 2 + 20);
  });

  it("hướng đi được kẹp trong [-1, 1] và tự về 0 khi khách im lặng quá nửa giây", () => {
    const remote = new RemoteInput();
    remote.receive([0, 900, -900, 0, 0, 0]);
    expect(remote.read()).toMatchObject({ mx: 1, mz: -1 });
    for (let i = 0; i < 40; i++) remote.read();
    expect(remote.read()).toMatchObject({ mx: 0, mz: 0 });
    // Tin sai dạng bị bỏ qua.
    remote.receive([1, Number.NaN, 0, 0, 0, 0]);
    remote.receive("x" as never);
    expect(remote.read()).toMatchObject({ mx: 0, mz: 0, grab: false });
  });

  it("ack là bước dự đoán của khách mà mô phỏng đã tính tới", () => {
    const remote = new RemoteInput();
    expect(remote.ack).toBe(-1);
    remote.receive([100, 0, 0, 0, 0, 0]);
    expect(remote.ack).toBe(100);
    remote.read();
    remote.read();
    expect(remote.ack).toBe(102);
    remote.receive([110, 0, 0, 0, 0, 0]);
    remote.read();
    expect(remote.ack).toBe(111);
  });

  it("tin tới sai thứ tự không làm một cú bấm bị tính hai lần", () => {
    const remote = new RemoteInput();
    let grabs = 0;
    const read = (n: number) => {
      for (let i = 0; i < n; i++) if (remote.read().grab) grabs++;
    };
    remote.receive([10, 0, 0, 0, 0, 0]);
    read(3);
    // Tin "đã bấm Lấy" (bước 14) tới trước, rồi tin cũ hơn (bước 12, chưa bấm) mới tới.
    remote.receive([14, 0, 0, 1, 0, 0]);
    read(2);
    remote.receive([12, 100, 0, 0, 0, 0]);
    read(2);
    // Hướng đi của tin cũ cũng không được ghi đè lên tin mới.
    expect(remote.read()).toMatchObject({ mx: 0, mz: 0 });
    remote.receive([26, 0, 0, 1, 0, 0]);
    read(5);
    expect(grabs).toBe(1);
    // Khách chơi lại từ đầu (số bước lùi hẳn về 0): nhận bình thường.
    remote.receive([5000, 0, 0, 1, 0, 0]);
    read(2);
    remote.receive([0, 0, 0, 0, 0, 0]);
    remote.receive([4, 0, 0, 1, 0, 0]);
    read(3);
    expect(grabs).toBe(2);
  });

  it("mất tín hiệu rồi có lại giữa trận: các cú bấm cũ không bị bấm lại", () => {
    const remote = new RemoteInput();
    const presses = () => {
      let n = 0;
      for (let i = 0; i < 12; i++) {
        const r = remote.read();
        n += Number(r.grab) + Number(r.work) + Number(r.dash);
      }
      return n;
    };
    remote.receive([10, 100, 0, 3, 2, 1]);
    expect(presses()).toBe(6);
    // Chủ phòng coi khách là đã mất, rồi khách (vẫn trận đó, vẫn bộ đếm đó) có tín hiệu lại.
    remote.resync();
    expect(remote.read()).toMatchObject({ mx: 0, mz: 0 });
    remote.receive([400, 0, 100, 3, 2, 1]);
    expect(presses()).toBe(0);
    expect(remote.read()).toMatchObject({ mx: 0, mz: 1 });
    // Từ đó trở đi lại đếm bình thường.
    remote.receive([420, 0, 0, 4, 2, 1]);
    expect(presses()).toBe(1);
  });

  it("khách tải lại trang giữa trận: bước đếm bắt đầu lại từ 0 vẫn được nhận ngay", () => {
    const remote = new RemoteInput();
    remote.receive([300, 100, 0, 2, 0, 0]);
    remote.resync();
    remote.receive([3, 0, -100, 0, 0, 0]);
    expect(remote.read()).toMatchObject({ mx: 0, mz: -1, grab: false });
    remote.receive([9, 0, -100, 1, 0, 0]);
    expect(remote.read().grab).toBe(true);
  });

  it("khách vào lại với bộ đếm về 0 thì không bị bấm hộ phím nào", () => {
    const remote = new RemoteInput();
    remote.receive([0, 0, 0, 7, 3, 2]);
    for (let i = 0; i < 10; i++) remote.read();
    remote.receive([0, 0, 0, 0, 0, 0]);
    expect(remote.read()).toMatchObject({ grab: false, work: false, dash: false });
    remote.receive([1, 0, 0, 1, 0, 0]);
    expect(remote.read().grab).toBe(true);
    expect(remote.read().grab).toBe(false);
  });
});
