import { describe, expect, it } from "vitest";
import { LEVELS } from "../data/levels";
import { WARES } from "../data/ingredients";
import { Bot } from "../sim/bot";
import { approach } from "../sim/pilot";
import { EMPTY_INPUT, Sim } from "../sim/world";
import type { ChefInput, Item, LevelDef, Station } from "../types";
import { applySnapshot, encodeSnapshot, type Snapshot } from "./snapshot";

const DT = 1 / 60;

const BASE: LevelDef = {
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

/** Đi qua mạng nghĩa là đi qua JSON: mọi thứ không phải dữ liệu thuần sẽ lộ ra ở đây. */
const wire = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const near = (a: number, b: number, eps: number, what: string) => expect(Math.abs(a - b), `${what}: ${a} so với ${b}`).toBeLessThanOrEqual(eps);

function sameItem(a: Item | null, b: Item | null, what: string) {
  if (!a || !b) {
    expect(a, what).toBe(b);
    return;
  }
  if (a.kind === "ing" && b.kind === "ing") {
    expect({ ...b, chop: 0 }, what).toEqual({ ...a, chop: 0 });
    near(a.chop, b.chop, 0.001, `${what} chop`);
  } else if (a.kind === "ware" && b.kind === "ware") {
    expect({ ...b, cook: 0 }, what).toEqual({ ...a, cook: 0 });
    near(a.cook, b.cook, 0.01, `${what} cook`);
  } else {
    expect(b, what).toEqual(a);
  }
}

/** Máy khách phải thấy đúng căn bếp của chủ phòng, sai lệch chỉ ở mức làm tròn. */
function expectSame(host: Sim, guest: Sim) {
  near(host.time, guest.time, 0.01, "time");
  near(host.elapsed, guest.elapsed, 0.001, "elapsed");
  expect(guest.score).toBe(host.score);
  expect(guest.combo).toBe(host.combo);
  expect(guest.over).toBe(host.over);
  expect(guest.stats).toEqual(host.stats);
  expect(guest.plateCounts()).toEqual(host.plateCounts());
  expect(guest.mods).toEqual(host.mods);
  expect(guest.chaos?.id).toBe(host.chaos?.id);
  if (host.chaos && guest.chaos) {
    near(host.chaos.t, guest.chaos.t, 0.01, "chaos.t");
    expect(guest.chaos.at).toBe(host.chaos.at);
    near(host.chaos.fix, guest.chaos.fix, 0.001, "chaos.fix");
  }
  expect(guest.spin.n).toBe(host.spin.n);
  if (host.level.twist?.kind === "carousel") near(host.spin.t, guest.spin.t, 0.01, "spin.t");
  expect(guest.zone === null).toBe(host.zone === null);
  if (host.zone && guest.zone) {
    const { t: ht, ...hz } = host.zone;
    const { t: gt, ...gz } = guest.zone;
    expect(gz).toEqual(hz);
    near(ht, gt, 0.01, "zone.t");
  }

  host.chefs.forEach((h, i) => {
    const g = guest.chefs[i];
    near(h.x, g.x, 0.001, `chef ${i} x`);
    near(h.z, g.z, 0.001, `chef ${i} z`);
    near(h.vx, g.vx, 0.01, `chef ${i} vx`);
    near(h.vz, g.vz, 0.01, `chef ${i} vz`);
    near(h.dir, g.dir, 0.001, `chef ${i} dir`);
    near(Math.max(0, h.dashT), g.dashT, 0.01, `chef ${i} dashT`);
    sameItem(h.held, g.held, `chef ${i} held`);
    expect(g.workOn, `chef ${i} workOn`).toBe(h.workOn);
    expect(g.target, `chef ${i} target`).toEqual(h.target);
    expect(g.promptGrab, `chef ${i} promptGrab`).toBe(h.promptGrab);
    expect(g.promptWork, `chef ${i} promptWork`).toBe(h.promptWork);
    expect(g.pulse, `chef ${i} pulse`).toBe(h.pulse);
    expect(g.skin).toBe(h.skin);
  });

  host.stations.forEach((h, i) => {
    const g = guest.stations[i];
    const what = `trạm ${h.kind}#${i}`;
    sameItem(h.item, g.item, what);
    expect(g.contents, what).toEqual(h.contents);
    expect(g.cookState, what).toBe(h.cookState);
    expect(g.bare, `${what} bare`).toBe(h.bare);
    near(h.cook, g.cook, 0.01, `${what} cook`);
    near(h.wash, g.wash, 0.001, `${what} wash`);
    expect(g.dirty, what).toBe(h.dirty);
    expect(g.clean, what).toBe(h.clean);
    // Phần tĩnh không đi qua mạng mà vẫn phải khớp, vì hai máy dựng từ cùng một màn.
    expect([g.kind, g.c, g.r, g.face, g.ing, g.ware], what).toEqual([h.kind, h.c, h.r, h.face, h.ing, h.ware]);
  });

  expect(guest.floor.length).toBe(host.floor.length);
  host.floor.forEach((h, i) => {
    const g = guest.floor[i];
    expect(g.id).toBe(h.id);
    sameItem(h.item, g.item, `sàn ${i}`);
    near(h.x, g.x, 0.001, `sàn ${i} x`);
    near(h.z, g.z, 0.001, `sàn ${i} z`);
  });

  expect(guest.shots.length).toBe(host.shots.length);
  host.shots.forEach((h, i) => {
    const g = guest.shots[i];
    sameItem(h.item, g.item, `đồ bay ${i}`);
    near(h.x, g.x, 0.001, `đồ bay ${i} x`);
    near(h.z, g.z, 0.001, `đồ bay ${i} z`);
    near(h.dist, g.dist, 0.001, `đồ bay ${i} dist`);
    expect([g.range, g.by]).toEqual([h.range, h.by]);
  });

  expect(guest.orders.length).toBe(host.orders.length);
  host.orders.forEach((h, i) => {
    const g = guest.orders[i];
    expect([g.id, g.recipe, g.vip]).toEqual([h.id, h.recipe, h.vip]);
    near(h.t, g.t, 0.01, `đơn ${i} t`);
    near(h.total, g.total, 0.01, `đơn ${i} total`);
  });

  expect(guest.thief.state).toBe(host.thief.state);
  if (host.thief.state !== "none") {
    near(host.thief.x, guest.thief.x, 0.001, "trộm x");
    near(host.thief.z, guest.thief.z, 0.001, "trộm z");
    near(host.thief.dir, guest.thief.dir, 0.001, "trộm dir");
    expect(guest.thief.scared).toBe(host.thief.scared);
    sameItem(host.thief.loot, guest.thief.loot, "đồ trộm");
  }
}

/** Một cặp máy: chủ phòng chạy luật chơi, khách chỉ nhận snapshot. Seed khác nhau để chắc rằng khách không tự tính gì. */
function pair(over: Partial<LevelDef> = {}, level: LevelDef = BASE) {
  const def = { ...level, ...over };
  const host = new Sim({ level: def, skins: ["cat", "frog"], seed: 7 });
  const guest = new Sim({ level: def, skins: ["cat", "frog"], seed: 999 });
  let ticks = 0;
  let biggest = 0;
  const sync = () => {
    const snap = encodeSnapshot(host);
    biggest = Math.max(biggest, JSON.stringify(snap).length);
    applySnapshot(guest, wire(snap));
    expectSame(host, guest);
  };
  /** Mỗi bước mô phỏng; cứ 4 bước (15 lần/giây như khi chơi thật) lại gửi một snapshot và so hai máy. */
  const tick = (inputs: ChefInput[] = [EMPTY_INPUT, EMPTY_INPUT]) => {
    host.step(DT, inputs);
    host.events.length = 0;
    if (++ticks % 4 === 0) sync();
  };
  /** Đi tới trạm bằng input thật rồi bấm một phím (hoặc chỉ đi tới nếu `key` là null). */
  const use = (station: Station, key: "grab" | "work" | null, chefId = 0) => {
    for (let i = 0; i < 900; i++) {
      const { input, ready } = approach(host, host.chefs[chefId], station);
      if (ready && !key) return;
      const inputs = [EMPTY_INPUT, EMPTY_INPUT];
      inputs[chefId] = ready && key ? { ...EMPTY_INPUT, [key]: true } : input;
      tick(inputs);
      if (ready) return;
    }
    throw new Error(`không tới được trạm ${station.kind}`);
  };
  const waitFor = (pred: () => boolean, maxSeconds = 60) => {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (pred()) return;
      tick();
    }
    throw new Error("hết thời gian chờ");
  };
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) tick();
  };
  const kind = (k: Station["kind"], n = 0) => host.stations.filter((s) => s.kind === k)[n];
  const crate = (ing: string) => host.stations.find((s) => s.kind === "crate" && s.ing === ing)!;
  return { host, guest, sync, tick, use, wait, waitFor, kind, crate, biggest: () => biggest };
}

describe("snapshot: bếp biến đổi và sự kiện mới", () => {
  const RING: [number, number][] = [
    [4, 0],
    [5, 0],
    [7, 0],
    [8, 0],
  ];

  it("mâm xoay: khách thấy các trạm đổi chỗ đúng như chủ phòng, kể cả khi vào giữa chừng", () => {
    const g = pair({ twist: { kind: "carousel", name: "Mâm", ring: RING, every: 3 } });
    const rack = g.kind("rack");
    expect([rack.c, rack.r]).toEqual([7, 0]);
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "grab");
    g.waitFor(() => g.host.spin.n === 2, 10);
    g.sync();
    expect([rack.c, rack.r]).toEqual([4, 0]);
    const board = g.guest.stations[g.kind("board", 0).id];
    expect([board.c, board.r]).toEqual([7, 0]);
    expect(board.item).toMatchObject({ kind: "ing", ing: "rau" });
    for (const s of g.guest.stations) expect(g.guest.tileAt(s.c, s.r)).toBe(s.id);

    // Một máy khách mới toanh nhận snapshot đầu tiên khi mâm đã xoay hai nấc.
    const late = new Sim({ level: g.host.level, skins: ["cat", "frog"], seed: 5 });
    applySnapshot(late, wire(encodeSnapshot(g.host)));
    expect(late.stations.map((s) => [s.c, s.r, s.face])).toEqual(g.host.stations.map((s) => [s.c, s.r, s.face]));
    for (const s of late.stations) expect(late.tileAt(s.c, s.r)).toBe(s.id);
  });

  it("mảng sàn ngập: khách biết lúc báo trước, lúc ngập và lúc rút, nên dự đoán bước đi khớp với chủ phòng", () => {
    const g = pair({ twist: { kind: "zone", effect: "flood", size: [11, 4], every: [2, 2], last: 3 } });
    g.waitFor(() => g.host.zone?.on === false, 5);
    g.sync();
    expect(g.guest.zone).toMatchObject({ effect: "flood", on: false, c0: 0, r0: 0, c1: 10, r1: 3 });
    expect(g.guest.groundAt(5.5, 1.5)).toBeNull();
    g.waitFor(() => g.host.zone?.on === true, 5);
    g.sync();
    expect(g.guest.groundAt(5.5, 1.5)).toBe("wet");
    // Cùng một input, hai máy đi cùng một quãng: khách lội chậm y như chủ phòng.
    const input = { ...EMPTY_INPUT, mx: 1 };
    const x0 = g.guest.chefs[0].x;
    for (let i = 0; i < 20; i++) {
      g.guest.moveChef(g.guest.chefs[0], input, DT);
      g.host.step(DT, [input, EMPTY_INPUT]);
    }
    g.host.events.length = 0;
    expect(g.guest.chefs[0].x - x0).toBeGreaterThan(0.2);
    expect(g.guest.chefs[0].x).toBeCloseTo(g.host.chefs[0].x, 3);
    g.waitFor(() => g.host.zone === null, 6);
    g.sync();
    expect(g.guest.zone).toBeNull();
    expect(g.guest.groundAt(5.5, 1.5)).toBeNull();
  });

  it("vỡ ống nước và hết hàng: khách biết trạm nào dính, vũng nước rộng tới đâu, sửa được mấy phần", () => {
    const g = pair();
    g.host.startChaos("pipe");
    g.wait(3);
    g.sync();
    expect(g.guest.chaos?.at).toBe(g.kind("sink").id);
    expect(g.guest.leak!.r).toBeCloseTo(g.host.leak!.r, 1);
    g.use(g.kind("sink"), "work");
    g.wait(1);
    g.sync();
    expect(g.guest.chaos!.fix).toBeGreaterThan(0.3);
    expect(g.guest.chefs[0].workOn).toBe(g.kind("sink").id);
    g.waitFor(() => g.host.chaos === null, 5);
    g.sync();
    expect(g.guest.leak).toBeNull();
    expect(g.guest.score).toBe(g.host.score);

    g.host.startChaos("shortage");
    g.sync();
    const out = g.host.stations.find((s) => g.host.soldOut(s))!;
    expect(g.guest.soldOut(g.guest.stations[out.id])).toBe(true);
    g.host.startChaos("dizzy");
    g.sync();
    expect(g.guest.mods.dizzy).toBe(true);
  });

  it("snapshot hỏng về bếp biến đổi bị từ chối nguyên vẹn", () => {
    const g = pair({ twist: { kind: "carousel", name: "Mâm", ring: RING, every: 3 } });
    g.wait(1);
    g.sync();
    const before = encodeSnapshot(g.guest);
    const good = wire(encodeSnapshot(g.host));
    for (const tw of [[1.5, 2], [-1, 2], [Number.NaN, 1]]) {
      expect(() => applySnapshot(g.guest, { ...good, tw, s: 4242 })).toThrow();
      expect(encodeSnapshot(g.guest)).toEqual(before);
    }
    expect(() => applySnapshot(g.guest, { ...good, tw: undefined as unknown as number[] })).toThrow();
  });
});

describe("snapshot: mã hóa rồi chép lại", () => {
  it("căn bếp lúc mới mở giống hệt nhau và snapshot rất gọn", () => {
    const g = pair();
    g.sync();
    expect(g.guest.stations.find((s) => s.kind === "rack")?.clean).toBe(3);
    expect(JSON.stringify(encodeSnapshot(g.host)).length).toBeLessThan(400);
  });

  it("mã hóa lại trạng thái đã chép cho ra đúng snapshot ban đầu", () => {
    const g = pair();
    g.wait(2);
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "work");
    g.wait(0.4);
    const snap = wire(encodeSnapshot(g.host));
    applySnapshot(g.guest, snap);
    expect(encodeSnapshot(g.guest)).toEqual(snap);
  });

  it("hai đầu bếp nấu trọn một ca: thái, nấu, xếp đĩa, giao, rửa đĩa", () => {
    const g = pair();
    g.wait(2);
    // Đầu bếp 0 làm gỏi, đầu bếp 1 ốp la.
    g.use(g.crate("rau"), "grab", 0);
    g.use(g.crate("egg"), "grab", 1);
    g.use(g.kind("board", 0), "work", 0);
    g.use(g.kind("stove"), "grab", 1);
    g.sync();
    expect(g.guest.stations[g.kind("stove").id].cookState).toBe("cooking");
    // Bếp nằm sát quầy giao món: đầu bếp 1 tránh ra chỗ thùng rác để không chắn lối đầu bếp 0.
    g.use(g.kind("trash"), null, 1);
    g.waitFor(() => g.host.chefs[0].workOn === -1, 5);
    g.sync();
    expect(g.guest.stations[g.kind("board", 0).id].item).toMatchObject({ ing: "rau", state: "chopped" });

    g.use(g.crate("tomato"), "grab", 0);
    g.use(g.kind("board", 1), "work", 0);
    g.waitFor(() => g.host.chefs[0].workOn === -1, 5);
    g.use(g.kind("rack"), "grab", 0);
    g.use(g.kind("board", 0), "grab", 0);
    g.use(g.kind("board", 1), "grab", 0);
    g.sync();
    expect(g.guest.chefs[0].held).toMatchObject({ kind: "plate", contents: [{ ing: "rau" }, { ing: "tomato" }] });
    // Bảo đảm có khách gọi gỏi, bất kể seed sinh ra đơn nào trước.
    g.host.orders = [{ id: 9001, recipe: "goi", t: 100, total: 100, vip: false }];
    g.use(g.kind("window"), "grab", 0);
    g.sync();
    expect(g.guest.score).toBe(g.host.score);
    expect(g.guest.score).toBeGreaterThan(0);
    expect(g.guest.stats.served).toBe(1);

    // Đĩa bẩn quay về, đầu bếp 1 mang đi rửa.
    g.waitFor(() => g.kind("return").item !== null, 10);
    g.use(g.kind("return"), "grab", 1);
    g.use(g.kind("sink"), "work", 1);
    g.wait(0.5);
    g.sync();
    expect(g.guest.stations[g.kind("sink").id].wash).toBeGreaterThan(0);
    expect(g.guest.plateCounts().washing).toBe(1);
    g.waitFor(() => g.host.chefs[1].workOn === -1, 6);
    g.sync();
    expect(g.guest.plateCounts()).toMatchObject({ clean: 3, dirty: 0, washing: 0 });
    expect(g.biggest()).toBeLessThan(1200);
  });

  it("trạm trống lại khi món đồ được lấy đi", () => {
    const g = pair();
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "grab");
    g.sync();
    expect(g.guest.stations[g.kind("board", 0).id].item).toMatchObject({ ing: "rau" });
    g.use(g.kind("board", 0), "grab");
    g.sync();
    expect(g.guest.stations[g.kind("board", 0).id].item).toBeNull();
    expect(g.guest.chefs[0].held).toMatchObject({ ing: "rau" });
  });

  it("đồ ăn cháy khét rồi bếp được dọn sạch", () => {
    const g = pair();
    g.use(g.crate("egg"), "grab");
    g.use(g.kind("stove"), "grab");
    g.waitFor(() => g.kind("stove").cookState === "burnt", WARES.pan.cookTime + WARES.pan.burnTime + 6);
    g.sync();
    expect(g.guest.stations[g.kind("stove").id]).toMatchObject({ cookState: "burnt", contents: [{ ing: "egg", state: "burnt" }] });
    g.use(g.kind("stove"), "grab");
    g.sync();
    expect(g.guest.stations[g.kind("stove").id]).toMatchObject({ cookState: "idle", contents: [], cook: 0 });
    expect(g.guest.chefs[0].held).toMatchObject({ kind: "ing", state: "burnt" });
  });

  it("nhấc chảo đi: bếp trơ trọi, chảo trên tay, kê lên bàn, rơi xuống sàn rồi về lại bếp", () => {
    const g = pair();
    const stove = g.kind("stove");
    const table = g.host.stations.find((s) => s.kind === "counter" && s.c === 3 && s.r === 0)!;
    /** Đứng yên hẳn trước trạm rồi mới bấm, để cú bấm không rơi vào trạm bên cạnh. */
    const press = (station: Station) => {
      g.use(station, null);
      g.wait(0.25);
      g.use(station, "grab");
      g.sync();
    };
    press(g.crate("egg"));
    press(stove);
    g.wait(2);
    press(stove);
    expect(g.guest.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan", cookState: "cooking", contents: [{ ing: "egg", state: "raw" }] });
    expect(g.guest.stations[stove.id]).toMatchObject({ bare: true, contents: [], cookState: "idle" });
    // Chảo rời bếp thì ngừng chín ở cả hai máy.
    g.wait(8);
    expect(g.guest.chefs[0].held).toMatchObject({ kind: "ware", cookState: "cooking" });

    press(table);
    expect(g.guest.stations[table.id].item).toMatchObject({ kind: "ware", ware: "pan", contents: [{ ing: "egg" }] });
    expect(g.guest.chefs[0].held).toBeNull();
    expect(g.guest.stations[stove.id].bare).toBe(true);

    // Người chơi rớt mạng lúc đang bưng chảo: chảo nằm lại trên sàn, ai nhặt cũng được.
    press(table);
    g.host.benchChef(0);
    g.sync();
    expect(g.guest.floor).toHaveLength(1);
    expect(g.guest.floor[0].item).toMatchObject({ kind: "ware", ware: "pan" });
    g.wait(0.3);
    g.tick([{ ...EMPTY_INPUT, grab: true }]);
    g.sync();
    expect(g.host.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan" });

    press(stove);
    expect(g.guest.stations[stove.id]).toMatchObject({ bare: false, cookState: "cooking" });
    g.waitFor(() => stove.cookState === "done", WARES.pan.cookTime);
    g.sync();
    expect(g.guest.stations[stove.id].contents).toEqual([{ ing: "egg", state: "cooked" }]);
    expect(g.biggest()).toBeLessThan(900);
  });

  it("đồ đang bay, đồ rơi trên sàn và mục tiêu là món trên sàn", () => {
    const g = pair();
    g.use(g.crate("tomato"), "grab");
    for (let i = 0; i < 20; i++) g.tick([{ ...EMPTY_INPUT, mz: 1 }]);
    // Quay sang đông rồi ném dọc lối đi: quả cà chua bay hết tầm rồi rơi xuống sàn.
    for (let i = 0; i < 30; i++) g.tick([{ ...EMPTY_INPUT, mx: 0.2 }]);
    g.tick([{ ...EMPTY_INPUT, work: true }]);
    g.sync();
    expect(g.guest.shots).toHaveLength(1);
    expect(g.guest.chefs[0].held).toBeNull();
    g.wait(1);
    g.sync();
    expect(g.guest.shots).toHaveLength(0);
    expect(g.guest.floor).toHaveLength(1);
    // Đi tới nhặt: lúc đứng cạnh, mục tiêu là món trên sàn.
    const f = g.host.floor[0];
    for (let i = 0; i < 240 && g.host.chefs[0].target?.type !== "floor"; i++) {
      const c = g.host.chefs[0];
      const d = Math.hypot(f.x - c.x, f.z - c.z) || 1;
      g.tick([{ ...EMPTY_INPUT, mx: (f.x - c.x) / d, mz: (f.z - c.z) / d }]);
    }
    g.sync();
    expect(g.guest.chefs[0].target).toEqual({ type: "floor", id: f.id });
  });

  it("tên trộm vào bếp, ôm đồ rồi biến mất", () => {
    const g = pair();
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "grab");
    g.host.chefs[0].x = -50;
    g.host.chefs[1].x = -60;
    g.host.startChaos("thief");
    g.host.events.length = 0;
    g.sync();
    expect(g.guest.thief.state).toBe("in");
    expect(g.guest.chaos?.id).toBe("thief");
    g.waitFor(() => g.host.thief.loot !== null, 30);
    g.sync();
    expect(g.guest.thief.loot).toMatchObject({ ing: "rau" });
    g.waitFor(() => g.host.thief.state === "none", 30);
    g.wait(0.2);
    g.sync();
    expect(g.guest.thief).toMatchObject({ state: "none", loot: null });
    expect(g.guest.chaos).toBeNull();
  });

  it("các sự kiện hỗn loạn đổi luật chơi ở cả hai máy", () => {
    const g = pair();
    for (const id of ["slippery", "blackout", "bigfire", "rush", "vip"] as const) {
      g.host.startChaos(id);
      g.host.events.length = 0;
      g.sync();
      expect(g.guest.chaos?.id).toBe(id);
      expect(g.guest.mods).toEqual(g.host.mods);
    }
    expect(g.guest.orders.some((o) => o.vip)).toBe(true);
  });

  it("hết giờ: điểm, số sao và thống kê khớp nhau", () => {
    const g = pair({ time: 3 });
    g.host.score = 23;
    g.wait(3.2);
    g.sync();
    expect(g.guest.over).toBe(true);
    expect(g.guest.time).toBe(0);
    expect(g.guest.starsFor(g.guest.score)).toBe(g.host.starsFor(g.host.score));
    expect(g.guest.starThresholds()).toEqual(g.host.starThresholds());
  });

  it("snapshot hỏng bị từ chối và không làm bẩn trạng thái đang có", () => {
    const g = pair();
    g.wait(2);
    g.use(g.crate("rau"), "grab");
    g.sync();
    const before = encodeSnapshot(g.guest);
    const good = wire(encodeSnapshot(g.host));
    const broken: Snapshot[] = [
      { ...good, ch: [good.ch[0]] },
      { ...good, sn: [[999, 0, 0, 0, 0, 0, 0, 0]] },
      { ...good, sn: [[0, [0, 5, 4000, 0], 0, 0, 0, 0, 0, 0]] },
      { ...good, fl: [[[3, 9, 99, 0, 0], 1, 1]] },
      { ...good, or: [[1, 99, 5, 5, 0]] },
      { ...good, fl: [[[7, 1, 1], 1, 1]] },
      { ...good, x: [42, 1, 1, -1, 0] },
      { ...good, x: [0, 1, 1, 999, 0] },
    ];
    for (const snap of broken) {
      expect(() => applySnapshot(g.guest, { ...snap, s: 12345 })).toThrow();
      expect(encodeSnapshot(g.guest)).toEqual(before);
    }
  });
});

describe("snapshot trên các màn thật", () => {
  /** PRNG nhỏ để hai đầu bếp chạy lung tung và bấm phím ngẫu nhiên nhưng lặp lại được. */
  function rng(seed: number) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  for (const level of LEVELS) {
    it(`màn "${level.name}": 40 giây bấm loạn, hai máy vẫn thấy cùng một căn bếp`, () => {
      const g = pair({}, level);
      // Seed theo tên màn: các màn cùng kích thước bản đồ không dùng chung một chuỗi phím.
      const rand = rng([...level.id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7));
      const inputs: ChefInput[] = [
        { ...EMPTY_INPUT },
        { ...EMPTY_INPUT },
      ];
      let busy = 0;
      for (let t = 0; t < 40 * 60; t++) {
        for (const input of inputs) {
          if (rand() < 0.04) {
            input.mx = Math.round(rand() * 2 - 1);
            input.mz = Math.round(rand() * 2 - 1);
          }
          input.grab = rand() < 0.05;
          input.work = rand() < 0.03;
          input.dash = rand() < 0.01;
        }
        // Thỉnh thoảng gây rối để snapshot gặp đủ loại trạng thái.
        if (t === 600 && level.chaos) g.host.startChaos("thief");
        if (t === 1500) g.host.startChaos("bigfire");
        g.tick(inputs.map((i) => ({ ...i })));
        // Đếm suốt cả trận chứ không chỉ ở giây cuối: bấm loạn có lúc tay trắng, bếp trống.
        if (t % 30 === 0) busy = Math.max(busy, g.host.stations.filter((s) => s.item || s.contents.length).length + g.host.floor.length + g.host.chefs.filter((c) => c.held).length);
      }
      g.sync();
      // Hai người bấm loạn cũng phải làm ra được vài thứ, nếu không bài test này chẳng kiểm tra gì.
      expect(busy).toBeGreaterThan(0);
      expect(g.biggest()).toBeLessThan(2500);
    });
  }
});

describe("snapshot: các vùng đất mới", () => {
  // Mỗi vùng một màn có dụng cụ nấu riêng: bot nấu thật trên máy chủ phòng, máy khách phải thấy y hệt.
  const cases: [string, string[]][] = [
    ["pq-hoang-hon", ["flip", "side2", "done"]],
    ["dl-suong-som", ["idle", "cooking", "done"]],
    ["tn-buon-sang", ["cooking", "done"]],
    ["hn-hang-manh", ["idle", "cooking", "done"]],
    ["hl-ben-thuyen", ["cooking", "done"]],
    ["tb-suong-nui", ["cooking", "done"]],
  ];
  for (const [id, states] of cases) {
    it(`${id}: khách thấy đúng mọi trạng thái nấu`, () => {
      const level = LEVELS.find((l) => l.id === id)!;
      const g = pair({ chaos: null }, level);
      const bot = new Bot(g.host, 0);
      const seen = new Set<string>();
      for (let i = 0; i < 75 * 60; i++) {
        g.tick([bot.step(), EMPTY_INPUT]);
        for (const s of g.guest.stations) if (s.kind === "stove" && s.contents.length > 0) seen.add(s.cookState);
      }
      g.sync();
      for (const st of states) expect(seen.has(st), `khách chưa từng thấy trạng thái "${st}"`).toBe(true);
      expect(g.host.stats.served).toBeGreaterThan(0);
      expect(g.guest.stats.served).toBe(g.host.stats.served);
      // Snapshot vẫn phải gọn dù bếp có thêm nhiều loại trạm.
      expect(g.biggest()).toBeLessThan(2600);
    });
  }
});
