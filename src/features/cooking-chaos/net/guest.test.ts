import { describe, expect, it } from "vitest";
import { approach } from "../sim/pilot";
import { EMPTY_INPUT, Sim } from "../sim/world";
import type { ChefInput, LevelDef, Station } from "../types";
import { GuestView, INTERP_DELAY, Track, type Sample } from "./guest";
import { InputSender, RemoteInput, type InputWire } from "./protocol";
import { encodeSnapshot, type Snapshot } from "./snapshot";

const DT = 1 / 60;
/** Quãng đường đi bộ và lướt trong một bước mô phỏng (ô). */
const WALK = 4.3 * DT;
const DASH = 10.5 * DT;

const LEVEL: LevelDef = {
  id: "test",
  land: "saigon",
  name: "Test",
  tagline: "",
  tip: "",
  map: ["#rt#BB#LKF#", "#.........W", "#.........D", "T.1..be.2.#"],
  time: 600,
  recipes: ["goi", "banhmi_trung"],
  plates: 3,
  orderEvery: [5, 5],
  patience: 300,
  maxOrders: 3,
  chaos: null,
  stars: [10, 20, 30],
  mood: "morning",
};

const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const go = (mx: number, mz: number): ChefInput => ({ ...EMPTY_INPUT, mx, mz });

interface LinkOptions {
  /** Độ trễ mỗi chiều, tính bằng số bước mô phỏng (1 bước = 16,7 ms). */
  lag?: number;
  /** Mỗi tin trễ thêm ngẫu nhiên từ 0 tới ngần này bước. */
  jitter?: number;
  /** Tỉ lệ snapshot bị rớt giữa đường. */
  loss?: number;
  level?: Partial<LevelDef>;
}

/**
 * Hai máy nối với nhau qua một đường truyền có độ trễ: chủ phòng chạy luật chơi và gửi snapshot
 * 15 lần mỗi giây, khách gửi phím bấm và tự dự đoán, đúng như vòng lặp trong `runtime/game.ts`.
 */
function link(opts: LinkOptions = {}) {
  const lag = opts.lag ?? 3;
  const level = { ...LEVEL, ...opts.level };
  const host = new Sim({ level, skins: ["cat", "frog"], seed: 7 });
  const sim = new Sim({ level, skins: ["cat", "frog"], seed: 999 });
  let view = new GuestView(sim, 1);
  const sender = new InputSender();
  const remote = new RemoteInput();
  let up: { at: number; d: InputWire }[] = [];
  let down: { at: number; snap: Snapshot; ack: number }[] = [];
  let now = 0;
  let rand = 12345;
  const rnd = () => {
    rand = (rand * 1664525 + 1013904223) >>> 0;
    return rand / 2 ** 32;
  };
  const delay = () => lag + (opts.jitter ? Math.floor(rnd() * (opts.jitter + 1)) : 0);
  const stats = { sent: 0, applied: 0, maxStep: 0, maxGap: 0 };
  /** true = khách đang rớt mạng: không tin nào đi qua được cả hai chiều. */
  let cut = false;

  const tick = (mine: ChefInput = EMPTY_INPUT, theirs: ChefInput = EMPTY_INPUT) => {
    now++;
    // --- máy khách
    let latest: (typeof down)[number] | null = null;
    down = down.filter((m) => {
      if (m.at > now) return true;
      if (!latest || m.snap.e >= latest.snap.e) latest = m;
      return false;
    });
    const got = latest as (typeof down)[number] | null;
    if (got) {
      view.apply(got.snap, got.ack);
      stats.applied++;
    }
    const me = sim.chefs[1];
    const bx = me.x;
    const bz = me.z;
    const w = sender.update(mine, view.tick, DT, me.target);
    if (w && !cut) {
      up.push({ at: now + delay(), d: wire(w) });
      stats.sent++;
    }
    view.predict(mine, DT);
    sim.events.length = 0;
    view.frame(DT);
    stats.maxStep = Math.max(stats.maxStep, Math.hypot(me.x - bx, me.z - bz));

    // --- máy chủ phòng
    up = up.filter((m) => {
      if (m.at > now) return true;
      remote.receive(m.d);
      return false;
    });
    host.step(DT, [theirs, remote.read()]);
    host.events.length = 0;
    if (now % 4 === 0 && !cut && !(opts.loss && rnd() < opts.loss)) {
      down.push({ at: now + delay(), snap: wire(encodeSnapshot(host)), ack: remote.ack });
    }
    stats.maxGap = Math.max(stats.maxGap, gap());
  };

  /** Khoảng cách giữa chỗ khách thấy mình đứng và chỗ chủ phòng tính. */
  const gap = () => Math.hypot(sim.chefs[1].x - host.chefs[1].x, sim.chefs[1].z - host.chefs[1].z);
  const run = (seconds: number, mine?: ChefInput, theirs?: ChefInput) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) tick(mine, theirs);
  };
  /** Khách tự lái đầu bếp của mình tới một trạm (nhìn trên màn hình của chính khách) rồi bấm phím. */
  const use = (station: Station, key: "grab" | "work" | null) => {
    for (let i = 0; i < 900; i++) {
      const { input, ready } = approach(sim, sim.chefs[1], sim.stations[station.id]);
      if (ready) {
        if (key) tick({ ...EMPTY_INPUT, [key]: true });
        return;
      }
      tick(input);
    }
    throw new Error(`không tới được trạm ${station.kind}`);
  };
  const waitFor = (pred: () => boolean, maxSeconds = 3) => {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (pred()) return i;
      tick();
    }
    throw new Error("hết thời gian chờ");
  };
  const crate = (ing: string) => host.stations.find((s) => s.kind === "crate" && s.ing === ing)!;
  const kind = (k: Station["kind"], n = 0) => host.stations.filter((s) => s.kind === k)[n];
  /** Khách tải lại trang: mất hết trạng thái, dựng lại căn bếp từ đầu rồi chờ snapshot. */
  const rejoin = () => {
    const fresh = new Sim({ level, skins: ["cat", "frog"], seed: 31337 });
    Object.assign(sim, fresh);
    view = new GuestView(sim, 1);
    sender.reset();
    remote.reset();
    up = [];
    down = [];
  };
  return {
    host,
    sim,
    stats,
    tick,
    run,
    use,
    waitFor,
    gap,
    crate,
    kind,
    rejoin,
    get view() {
      return view;
    },
    setCut: (on: boolean) => (cut = on),
  };
}

describe("máy khách: dự đoán bước đi của chính mình", () => {
  it("bấm là đi ngay, không chờ một vòng mạng", () => {
    const l = link({ lag: 6 });
    l.run(0.5);
    const x0 = l.sim.chefs[1].x;
    // Trễ 100 ms mỗi chiều: sau 3 khung hình chủ phòng còn chưa biết khách bấm phím.
    for (let i = 0; i < 3; i++) l.tick(go(-1, 0));
    expect(l.host.chefs[1].x).toBe(x0);
    expect(x0 - l.sim.chefs[1].x).toBeGreaterThan(WALK);
  });

  it("đi một quãng rồi dừng: hai máy thấy đầu bếp ở cùng một chỗ", () => {
    const l = link({ lag: 3 });
    l.run(0.3);
    l.run(0.8, go(-1, 0));
    l.run(0.5, go(-0.7, -0.7));
    l.run(0.4, go(1, 0));
    l.run(0.6);
    expect(l.gap()).toBeLessThan(0.03);
    // Trong lúc đi, khách đi trước chủ phòng đúng bằng quãng đường của một vòng mạng, không hơn.
    expect(l.stats.maxGap).toBeLessThan(WALK * (3 * 2 + 6));
    // Không có cú giật nào: mỗi khung hình chỉ nhích cỡ một bước đi.
    expect(l.stats.maxStep).toBeLessThan(WALK * 1.6);
  });

  it("chạy đâm vào tường và góc bàn vẫn khớp", () => {
    const l = link({ lag: 4 });
    l.run(0.2);
    l.run(1.2, go(1, 1));
    l.run(1.0, go(-1, -1));
    l.run(0.8, go(0, -1));
    l.run(0.6);
    expect(l.gap()).toBeLessThan(0.03);
    expect(l.stats.maxStep).toBeLessThan(WALK * 1.6);
  });

  it("lướt cũng được dự đoán và không bị kéo giật lại", () => {
    const l = link({ lag: 4 });
    // Lên hàng giữa bếp cho thoáng đường rồi mới lướt sang trái.
    l.run(0.3, go(0, -1));
    l.run(0.3);
    const x0 = l.sim.chefs[1].x;
    l.tick({ ...go(-1, 0), dash: true });
    l.run(0.2, go(-1, 0));
    // Khách thấy mình lướt ngay trong 0,2 giây đầu, trước khi snapshot nào kịp xác nhận.
    expect(x0 - l.sim.chefs[1].x).toBeGreaterThan(1.5);
    l.run(0.4, go(-1, 0));
    l.run(0.6);
    expect(l.gap()).toBeLessThan(0.03);
    expect(l.host.chefs[1].dashCd).toBe(0);
    expect(l.stats.maxStep).toBeLessThan(DASH * 1.5);
  });

  it("mạng chập chờn (trễ thất thường, rớt snapshot) vẫn không giật và vẫn về đúng chỗ", () => {
    const l = link({ lag: 5, jitter: 6, loss: 0.3 });
    l.run(0.3);
    const moves = [go(-1, 0), go(0, -1), go(1, 0), go(-0.7, 0.7), go(0, 0), go(1, -1), go(-1, 0)];
    for (let i = 0; i < 40; i++) l.run(0.25, moves[i % moves.length]);
    expect(l.stats.maxStep).toBeLessThan(WALK * 2.5);
    l.run(1);
    expect(l.gap()).toBeLessThan(0.03);
  });

  it("chen vào đầu bếp kia: chủ phòng quyết định, khách được nắn về nhẹ nhàng", () => {
    const l = link({ lag: 4 });
    const spawn = { x: l.host.chefs[0].x, z: l.host.chefs[0].z };
    // Khách vòng lên hàng giữa, chạy sang trái rồi đâm xuống chỗ đầu bếp của chủ phòng đang đứng.
    l.run(0.3, go(0, -1));
    l.run(1.35, go(-1, 0));
    l.run(0.7, go(0, 1));
    l.run(0.8);
    expect(Math.hypot(l.host.chefs[0].x - spawn.x, l.host.chefs[0].z - spawn.z)).toBeGreaterThan(0.05);
    expect(l.gap()).toBeLessThan(0.03);
    expect(Math.hypot(l.host.chefs[0].x - l.host.chefs[1].x, l.host.chefs[0].z - l.host.chefs[1].z)).toBeGreaterThanOrEqual(0.59);
    expect(l.stats.maxStep).toBeLessThan(WALK * 2.5);
  });

  it("lệch quá xa (ví dụ vừa hết rớt mạng) thì nhảy thẳng về chỗ thật", () => {
    const l = link({ lag: 3 });
    l.run(0.3, go(0, -1));
    l.run(0.3);
    l.setCut(true);
    // Khách vẫn bấm đi nhưng chủ phòng không nhận được gì: hai máy lệch nhau vài ô.
    l.run(1.2, go(-1, 0));
    expect(l.gap()).toBeGreaterThan(3);
    l.setCut(false);
    l.run(0.5);
    expect(l.gap()).toBeLessThan(0.03);
  });
});

describe("máy khách: thao tác qua mạng", () => {
  it("lấy nguyên liệu, thái, rồi bỏ đi: kết quả hiện ra sau một vòng mạng", () => {
    const l = link({ lag: 4 });
    l.run(0.3);
    l.use(l.crate("rau"), "grab");
    const waited = l.waitFor(() => l.sim.chefs[1].held !== null);
    // 4 bước lên + tới 4 bước chờ nhịp snapshot + 4 bước xuống.
    expect(waited).toBeLessThanOrEqual(14);
    expect(l.host.chefs[1].held).toMatchObject({ kind: "ing", ing: "rau" });
    expect(l.sim.chefs[1].held).toMatchObject({ kind: "ing", ing: "rau" });

    l.use(l.kind("board", 0), "work");
    l.waitFor(() => l.sim.chefs[1].workOn >= 0);
    const board = l.kind("board", 0).id;
    expect(l.sim.stations[board].item).toMatchObject({ ing: "rau" });

    // Bước đi là bỏ thớt ngay trên máy mình, và snapshot cũ (còn ghi "đang thái") không bật lại.
    l.run(0.1);
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) {
      l.tick(go(0, 1));
      seen.push(l.sim.chefs[1].workOn);
    }
    expect(seen.every((w) => w === -1)).toBe(true);
    l.run(0.5);
    expect(l.host.chefs[1].workOn).toBe(-1);
    expect(l.gap()).toBeLessThan(0.03);
  });

  it("thái xong trên máy chủ phòng thì máy khách cũng thấy xong", () => {
    const l = link({ lag: 3 });
    l.run(0.3);
    l.use(l.crate("rau"), "grab");
    l.waitFor(() => l.sim.chefs[1].held !== null);
    l.use(l.kind("board", 1), "work");
    const board = l.kind("board", 1).id;
    l.waitFor(() => l.host.stations[board].item?.kind === "ing" && l.host.stations[board].item.state === "chopped", 6);
    l.run(0.3);
    expect(l.sim.stations[board].item).toMatchObject({ ing: "rau", state: "chopped" });
    expect(l.sim.chefs[1].workOn).toBe(-1);
  });

  it("mỗi cú bấm chỉ có tác dụng một lần dù tin nhắn tới trễ thất thường", () => {
    const l = link({ lag: 3, jitter: 5 });
    l.run(0.3);
    l.use(l.crate("rau"), "grab");
    l.waitFor(() => l.sim.chefs[1].held !== null);
    // Nếu cú bấm bị tính hai lần thì rau vừa lấy sẽ bị đặt ngược lại hoặc rơi xuống sàn.
    l.run(1);
    expect(l.host.chefs[1].held).toMatchObject({ ing: "rau" });
    expect(l.host.floor).toHaveLength(0);
  });
});

describe("máy khách: bấm phím theo thứ mình thấy", () => {
  /** Khách chạy tới thùng rau, bấm Lấy ngay khung hình vừa thấy thùng sáng lên, rồi mang ra thùng rác bỏ. */
  function cycles(l: ReturnType<typeof link>, n: number) {
    let ok = 0;
    for (let i = 0; i < n; i++) {
      l.use(l.crate("rau"), "grab");
      l.run(0.5);
      l.use(l.kind("trash"), "grab");
      l.run(0.5);
      if (l.host.floor.length === 0 && l.host.stats.thrown === 0 && !l.host.chefs[1].held) ok++;
      // Dọn lại cho vòng sau nếu vòng này hỏng.
      l.host.floor.length = 0;
      l.host.chefs[1].held = null;
    }
    return ok;
  }

  it("mạng chập chờn, bấm ngay lúc vừa tới nơi: cú bấm vẫn trúng thứ đang sáng trên màn hình", () => {
    const l = link({ lag: 4, jitter: 5 });
    l.run(0.3);
    expect(cycles(l, 12)).toBe(12);
    expect(l.host.stats.thrown).toBe(0);
  });

  it("vừa chạy ngang qua vừa bấm ngay lúc trạm sáng lên: lấy đúng thứ ở trạm đó", () => {
    // Trường hợp khó nhất: đầu bếp bên chủ phòng luôn đi sau một nhịp, nên lúc cú bấm tới nơi thì bên
    // đó trạm chưa kịp "sáng". Nhờ gửi kèm đích nhắm, kết quả vẫn đúng với thứ khách thấy.
    const l = link({ lag: 4, jitter: 5 });
    const tomato = l.crate("tomato");
    l.run(0.3);
    l.run(0.45, go(0, -1));
    let ok = 0;
    for (let i = 0; i < 20; i++) {
      l.run(0.5 + (i % 7) * 0.07, go(1, -0.3));
      for (let k = 0; k < 200; k++) {
        const t = l.sim.chefs[1].target;
        const lit = t?.type === "station" && t.id === tomato.id;
        l.tick({ ...go(-1, -0.3), grab: lit });
        if (lit) break;
      }
      l.run(0.2, go(-1, -0.3));
      l.run(0.7);
      const held = l.host.chefs[1].held;
      if (held?.kind === "ing" && held.ing === "tomato") ok++;
      // Bỏ đồ đi để vòng sau lại tay không.
      l.host.chefs[1].held = null;
      l.run(0.3);
    }
    expect(ok).toBeGreaterThanOrEqual(19);
  });

  it("đứng trước thớt bấm Làm là thái, không bao giờ thành ném", () => {
    const l = link({ lag: 5, jitter: 6 });
    l.run(0.3);
    for (let i = 0; i < 6; i++) {
      l.use(l.crate("tomato"), "grab");
      l.waitFor(() => l.sim.chefs[1].held !== null);
      l.use(l.kind("board", i % 2), "work");
      l.waitFor(() => l.host.stations[l.kind("board", i % 2).id].item !== null, 1);
      l.waitFor(() => l.host.chefs[1].workOn < 0, 6);
      l.use(l.kind("board", i % 2), "grab");
      l.waitFor(() => l.sim.chefs[1].held !== null);
      l.use(l.kind("trash"), "grab");
      l.waitFor(() => l.sim.chefs[1].held === null);
    }
    expect(l.host.stats.thrown).toBe(0);
    expect(l.host.floor).toHaveLength(0);
  });

  it("không nhắm vào đâu mà bấm Lấy thì đặt xuống sàn, đúng như khách thấy", () => {
    const l = link({ lag: 4 });
    l.run(0.3);
    l.use(l.crate("rau"), "grab");
    l.waitFor(() => l.sim.chefs[1].held !== null);
    // Chạy chéo ra giữa bếp, không còn trạm nào trước mặt.
    l.run(0.45, go(1, 1));
    l.run(0.3);
    expect(l.sim.chefs[1].target).toBeNull();
    l.tick({ ...EMPTY_INPUT, grab: true });
    l.waitFor(() => l.sim.floor.length === 1);
    expect(l.host.chefs[1].held).toBeNull();
  });

  it("hướng nhìn của đầu bếp cũng được nắn cho khớp với chủ phòng", () => {
    const l = link({ lag: 5, jitter: 6, loss: 0.2 });
    l.run(0.3);
    // Nhiều cú nhấp phím ngắn: mỗi máy xoay đầu bếp một lượng hơi khác nhau vì tin tới trễ thất thường.
    const taps = [go(-1, 0), go(0, -1), go(1, 0), go(0, 1), go(-1, -1), go(1, 1)];
    for (let i = 0; i < 30; i++) {
      l.run(0.05, taps[i % taps.length]);
      l.run(0.12);
    }
    l.run(1);
    const off = Math.atan2(Math.sin(l.sim.chefs[1].dir - l.host.chefs[1].dir), Math.cos(l.sim.chefs[1].dir - l.host.chefs[1].dir));
    expect(Math.abs(off)).toBeLessThan(0.06);
    expect(l.gap()).toBeLessThan(0.03);
  });
});

describe("luật chơi: đích nhắm do người chơi chỉ định", () => {
  const sim = () => new Sim({ level: LEVEL, skins: ["cat", "frog"], seed: 3 });
  const idle = [EMPTY_INPUT, EMPTY_INPUT];

  it("trạm trong tầm tay thì dùng đúng trạm được chỉ, dù đầu bếp đang quay đi hướng khác", () => {
    const s = sim();
    const crate = s.stations.find((x) => x.kind === "crate" && x.ing === "bread")!;
    // Đầu bếp 2 xuất phát ngay cạnh thùng trứng và thùng bánh mì nhưng đang quay mặt xuống dưới.
    const chef = s.chefs[1];
    chef.x = crate.c + 0.5;
    chef.z = crate.r - 0.45;
    chef.dir = Math.PI;
    s.step(DT, idle);
    expect(chef.target).toBeNull();
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, grab: true, aim: { type: "station", id: crate.id } }]);
    expect(chef.held).toMatchObject({ kind: "ing", ing: "bread" });
    // Đầu bếp quay hẳn về phía trạm vừa dùng.
    s.step(DT, idle);
    expect(chef.target).toEqual({ type: "station", id: crate.id });
  });

  it("trạm ngoài tầm tay thì bỏ qua, không với được qua cả căn bếp", () => {
    const s = sim();
    const far = s.stations.find((x) => x.kind === "crate" && x.ing === "rau")!;
    const chef = s.chefs[1];
    s.step(DT, idle);
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, grab: true, aim: { type: "station", id: far.id } }]);
    expect(chef.held).toBeNull();
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, grab: true, aim: { type: "station", id: 9999 } }]);
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, grab: true, aim: { type: "floor", id: 9999 } }]);
    expect(chef.held).toBeNull();
  });

  it("nhắm vào thứ ngoài tầm tay thì cú bấm bị bỏ, không biến thành ném hay đặt xuống sàn", () => {
    const s = sim();
    const far = s.stations.find((x) => x.kind === "board")!;
    const chef = s.chefs[1];
    chef.held = { kind: "ing", ing: "tomato", state: "raw" } as typeof chef.held;
    s.step(DT, idle);
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, work: true, aim: { type: "station", id: far.id } }]);
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, grab: true, aim: { type: "station", id: far.id } }]);
    expect(s.stats.thrown).toBe(0);
    expect(s.shots).toHaveLength(0);
    expect(s.floor).toHaveLength(0);
    expect(chef.held).not.toBeNull();
    // Còn chủ ý không nhắm gì (aim: null) thì vẫn ném như thường.
    s.step(DT, [EMPTY_INPUT, { ...EMPTY_INPUT, work: true, aim: null }]);
    expect(s.stats.thrown).toBe(1);
  });

  it("không gửi đích nhắm thì luật chơi y như cũ", () => {
    const a = sim();
    const b = sim();
    const crate = a.stations.find((x) => x.kind === "crate" && x.ing === "egg")!;
    for (let i = 0; i < 240; i++) {
      const { input, ready } = approach(a, a.chefs[1], crate);
      const inp = ready ? { ...EMPTY_INPUT, grab: true } : input;
      a.step(DT, [EMPTY_INPUT, inp]);
      b.step(DT, [EMPTY_INPUT, inp]);
      if (ready) break;
    }
    expect(a.chefs[1].held).toMatchObject({ ing: "egg" });
    expect(encodeSnapshot(b)).toEqual(encodeSnapshot(a));
  });
});

describe("máy khách: những thứ do chủ phòng điều khiển", () => {
  it("đầu bếp của chủ phòng trượt đều giữa các snapshot thay vì nhảy cóc", () => {
    const l = link({ lag: 3 });
    // Chủ phòng lên hàng giữa bếp (đường dài, không vướng thùng hàng) rồi chạy một mạch sang phải.
    l.run(0.3, EMPTY_INPUT, go(0, -1));
    l.run(0.5);
    const steps: number[] = [];
    let last = l.sim.chefs[0].x;
    for (let i = 0; i < 90; i++) {
      l.tick(EMPTY_INPUT, go(1, 0));
      steps.push(l.sim.chefs[0].x - last);
      last = l.sim.chefs[0].x;
    }
    // Bỏ nửa giây đầu (lấy đà và độ trễ nội suy), phần còn lại mỗi khung hình nhích gần đúng một bước.
    const steady = steps.slice(30, 75);
    for (const s of steady) {
      expect(s).toBeGreaterThan(WALK * 0.5);
      expect(s).toBeLessThan(WALK * 1.5);
    }
    // Hình vẽ đi sau vị trí thật một quãng cỡ độ trễ mạng + độ trễ nội suy, không hơn.
    const behind = l.host.chefs[0].x - l.sim.chefs[0].x;
    expect(behind).toBeGreaterThan(0);
    expect(behind).toBeLessThan(4.3 * (INTERP_DELAY + (3 + 4 + 2) * DT));
    l.run(0.6);
    expect(Math.abs(l.host.chefs[0].x - l.sim.chefs[0].x)).toBeLessThan(0.01);
    expect(Math.abs(l.host.chefs[0].dir - l.sim.chefs[0].dir)).toBeLessThan(0.01);
  });

  it("rớt vài snapshot liên tiếp thì đầu bếp kia đứng chờ chứ không trôi đi mất", () => {
    const l = link({ lag: 3 });
    l.run(0.3, EMPTY_INPUT, go(0, -1));
    l.run(0.5);
    l.run(0.5, EMPTY_INPUT, go(1, 0));
    l.setCut(true);
    const before = l.sim.chefs[0].x;
    l.run(0.8, EMPTY_INPUT, go(1, 0));
    // Chỉ đoán tiếp theo đà cũ một đoạn rất ngắn.
    expect(l.sim.chefs[0].x - before).toBeLessThan(4.3 * (INTERP_DELAY + 0.1 + 0.15));
    l.setCut(false);
    l.run(0.6);
    expect(Math.abs(l.host.chefs[0].x - l.sim.chefs[0].x)).toBeLessThan(0.01);
  });

  it("món bị ném bay mượt trên máy khách và rơi đúng chỗ", () => {
    const l = link({ lag: 3 });
    l.run(0.3);
    l.use(l.crate("rau"), "grab");
    l.waitFor(() => l.sim.chefs[1].held !== null);
    // Lùi xuống hàng giữa bếp, quay mặt sang phải rồi ném dọc căn bếp (bấm Làm khi đang cầm nguyên liệu).
    l.run(0.3, go(0, 1));
    l.run(0.2, go(1, 0));
    l.run(0.2);
    l.tick({ ...EMPTY_INPUT, work: true });
    l.waitFor(() => l.sim.shots.length > 0, 1);
    const xs: number[] = [];
    while (l.sim.shots.length > 0 && xs.length < 120) {
      xs.push(l.sim.shots[0].x);
      l.tick();
    }
    expect(xs.length).toBeGreaterThan(5);
    // Bay một mạch sang phải với tốc độ đều: không giật lùi, không đứng hình giữa đường.
    const FLY = 11 * DT;
    for (let i = 1; i < xs.length; i++) {
      const step = xs[i] - xs[i - 1];
      expect(step).toBeGreaterThanOrEqual(-1e-6);
      expect(step).toBeLessThan(FLY * 1.6);
      // Vài khung cuối món có thể đã tới đích và đang chờ chủ phòng báo rơi vào đâu.
      if (i < xs.length - 6) expect(step).toBeGreaterThan(FLY * 0.5);
    }
    expect(xs[xs.length - 1] - xs[0]).toBeGreaterThan(3);
    l.run(0.5);
    expect(l.host.shots).toHaveLength(0);
    expect(l.sim.floor.length + l.sim.stations.filter((s) => s.item).length).toBe(l.host.floor.length + l.host.stations.filter((s) => s.item).length);
    expect(l.sim.chefs[1].held).toBeNull();
  });

  it("khách vào lại giữa trận: snapshot đầu tiên dựng lại nguyên căn bếp", () => {
    const l = link({ lag: 3 });
    l.run(0.3);
    l.use(l.crate("rau"), "grab");
    l.waitFor(() => l.sim.chefs[1].held !== null);
    l.run(1, go(-1, 0), go(1, 0));
    l.rejoin();
    expect(l.sim.chefs[1].held).toBeNull();
    l.run(0.5);
    expect(l.gap()).toBeLessThan(0.03);
    expect(l.sim.chefs[1].held).toMatchObject({ ing: "rau" });
    expect(Math.abs(l.sim.time - l.host.time)).toBeLessThan(0.3);
    // Và đi tiếp bình thường sau khi vào lại.
    l.run(0.5, go(0, -1));
    l.run(0.5);
    expect(l.gap()).toBeLessThan(0.03);
  });

  it("snapshot hỏng bị từ chối mà không làm hỏng trận đang chơi", () => {
    const l = link({ lag: 3 });
    l.run(1, go(-1, 0));
    const x = l.sim.chefs[1].x;
    const bad = wire(encodeSnapshot(l.host)) as unknown as { ch: unknown };
    bad.ch = [[1, 2]];
    expect(() => l.view.apply(bad as unknown as Snapshot, 0)).toThrow();
    expect(l.sim.chefs[1].x).toBe(x);
    l.run(0.6);
    expect(l.gap()).toBeLessThan(0.03);
  });
});

describe("Track: nội suy giữa các mốc", () => {
  const out: Sample = { x: 0, z: 0, a: 0 };

  it("chưa có mốc nào thì báo là chưa vẽ được", () => {
    const t = new Track();
    expect(t.empty).toBe(true);
    expect(t.sample(1, out)).toBe(false);
  });

  it("nằm giữa hai mốc thì lấy điểm ở giữa", () => {
    const t = new Track();
    t.push(1, 0, 0, 0);
    t.push(2, 4, -2, 1);
    expect(t.sample(1.5, out)).toBe(true);
    expect(out).toEqual({ x: 2, z: -1, a: 0.5 });
    t.sample(1.25, out);
    expect(out.x).toBeCloseTo(1);
  });

  it("trước mốc đầu thì đứng ở mốc đầu, quá mốc cuối thì chỉ đoán thêm 0,1 giây", () => {
    const t = new Track();
    t.push(1, 0, 0, 0);
    t.push(2, 4, 0, 0);
    t.sample(0, out);
    expect(out.x).toBe(0);
    t.sample(2.05, out);
    expect(out.x).toBeCloseTo(4.2);
    t.sample(9, out);
    expect(out.x).toBeCloseTo(4.4);
  });

  it("góc quay đi theo đường ngắn nhất qua mốc ±180°", () => {
    const t = new Track();
    t.push(0, 0, 0, Math.PI - 0.1);
    t.push(1, 0, 0, -Math.PI + 0.1);
    t.sample(0.5, out);
    expect(Math.abs(Math.abs(out.a) - Math.PI)).toBeLessThan(1e-9);
  });

  it("snapshot trùng giờ (đang tạm dừng) chỉ cập nhật mốc cuối, và chỉ giữ 8 mốc gần nhất", () => {
    const t = new Track();
    t.push(1, 0, 0, 0);
    t.push(1, 5, 0, 0);
    t.sample(1, out);
    expect(out.x).toBe(5);
    for (let i = 2; i < 20; i++) t.push(i, i, 0, 0);
    t.sample(0, out);
    expect(out.x).toBe(12);
  });
});
