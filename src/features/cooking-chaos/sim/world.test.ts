import { describe, expect, it } from "vitest";
import { CRATE_CHARS, LEVELS } from "../data/levels";
import { INGS, WARES } from "../data/ingredients";
import { RECIPES } from "../data/recipes";
import type { ChefInput, LevelDef, SimEvent, Station } from "../types";
import { approach } from "./pilot";
import { EMPTY_INPUT, Sim } from "./world";

const DT = 1 / 60;

const BASE: LevelDef = {
  id: "test",
  land: "saigon",
  name: "Test",
  tagline: "",
  tip: "",
  map: ["#rt#BB#LKF#", "#.........W", "#.........D", "T.1..be.2.#"],
  time: 600,
  recipes: ["goi"],
  plates: 2,
  orderEvery: [5, 5],
  patience: 300,
  maxOrders: 3,
  chaos: null,
  stars: [10, 20, 30],
  mood: "morning",
};

function make(over: Partial<LevelDef> = {}, skins = ["cat"]) {
  const sim = new Sim({ level: { ...BASE, ...over }, skins, seed: 7 });
  const log: SimEvent[] = [];
  const tick = (inputs: ChefInput[] = [EMPTY_INPUT, EMPTY_INPUT]) => {
    sim.step(DT, inputs);
    log.push(...sim.events);
    sim.events.length = 0;
  };
  const find = (pred: (s: Station) => boolean) => {
    const s = sim.stations.find(pred);
    if (!s) throw new Error("không tìm thấy trạm");
    return s;
  };
  /** Đi tới trạm bằng input thật rồi bấm một phím. */
  const use = (station: Station, key: "grab" | "work", chefId = 0) => {
    for (let i = 0; i < 900; i++) {
      const { input, ready } = approach(sim, sim.chefs[chefId], station);
      if (ready) {
        const inputs = [EMPTY_INPUT, EMPTY_INPUT];
        inputs[chefId] = { ...EMPTY_INPUT, [key]: true };
        tick(inputs);
        return;
      }
      const inputs = [EMPTY_INPUT, EMPTY_INPUT];
      inputs[chefId] = input;
      tick(inputs);
    }
    throw new Error(`không tới được trạm ${station.kind} (${station.c},${station.r})`);
  };
  const wait = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) tick();
  };
  const waitFor = (pred: () => boolean, maxSeconds = 60) => {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (pred()) return;
      tick();
    }
    throw new Error("hết thời gian chờ");
  };
  const crate = (ing: string) => find((s) => s.kind === "crate" && s.ing === ing);
  const kind = (k: Station["kind"], n = 0) => sim.stations.filter((s) => s.kind === k)[n];
  return { sim, log, tick, use, wait, waitFor, crate, kind, find };
}

describe("vòng chơi cơ bản", () => {
  it("lấy rau củ, thái, xếp đĩa, giao món và nhận tiền", () => {
    const g = make();
    g.wait(2);
    expect(g.sim.orders.length).toBeGreaterThan(0);

    g.use(g.crate("rau"), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ing", ing: "rau", state: "raw" });
    g.use(g.kind("board", 0), "work");
    g.waitFor(() => g.sim.chefs[0].workOn === -1, 5);
    expect(g.kind("board", 0).item).toMatchObject({ ing: "rau", state: "chopped" });

    g.use(g.crate("tomato"), "grab");
    g.use(g.kind("board", 1), "work");
    g.waitFor(() => g.sim.chefs[0].workOn === -1, 5);

    g.use(g.kind("rack"), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "plate" });
    g.use(g.kind("board", 0), "grab");
    g.use(g.kind("board", 1), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "plate", contents: [{ ing: "rau" }, { ing: "tomato" }] });

    g.use(g.kind("window"), "grab");
    expect(g.sim.chefs[0].held).toBeNull();
    expect(g.sim.stats.served).toBe(1);
    expect(g.sim.score).toBeGreaterThanOrEqual(RECIPES.goi.price);
    expect(g.log.some((e) => e.type === "serve")).toBe(true);
  });

  it("đĩa bẩn quay lại, rửa xong thì về giá đĩa sạch", () => {
    const g = make();
    g.wait(2);
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "work");
    g.waitFor(() => g.sim.chefs[0].workOn === -1, 5);
    g.use(g.crate("tomato"), "grab");
    g.use(g.kind("board", 1), "work");
    g.waitFor(() => g.sim.chefs[0].workOn === -1, 5);
    g.use(g.kind("rack"), "grab");
    g.use(g.kind("board", 0), "grab");
    g.use(g.kind("board", 1), "grab");
    g.use(g.kind("window"), "grab");
    expect(g.sim.plateCounts()).toMatchObject({ clean: 1, dirty: 0 });

    g.waitFor(() => g.kind("return").item !== null, 10);
    expect(g.sim.plateCounts()).toMatchObject({ clean: 1, dirty: 1 });
    g.use(g.kind("return"), "grab");
    g.use(g.kind("sink"), "work");
    g.waitFor(() => g.sim.chefs[0].workOn === -1, 6);
    expect(g.sim.plateCounts()).toMatchObject({ clean: 2, dirty: 0, washing: 0 });
  });

  it("không giao được món chưa ai gọi, và đĩa vẫn còn trên tay", () => {
    const g = make({ recipes: ["goi", "banhmi_trung"] });
    g.sim.orders = [];
    g.use(g.kind("rack"), "grab");
    g.use(g.crate("bread"), "grab");
    g.use(g.kind("window"), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "plate" });
    expect(g.sim.stats.served).toBe(0);
  });

  it("đĩa từ chối nguyên liệu không thuộc món nào trong thực đơn", () => {
    const g = make();
    g.use(g.kind("rack"), "grab");
    g.use(g.crate("bread"), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "plate", contents: [] });
  });

  it("đơn hết hạn thì trừ tiền và mất chuỗi", () => {
    const g = make({ patience: 3 });
    g.sim.score = 30;
    g.sim.combo = 4;
    g.waitFor(() => g.log.some((e) => e.type === "expire"), 20);
    expect(g.sim.score).toBe(24);
    expect(g.sim.combo).toBe(0);
    expect(g.sim.stats.failed).toBe(1);
  });
});

describe("nấu trên bếp", () => {
  it("trứng chín trong chảo, múc ra đĩa bánh mì rồi giao", () => {
    const g = make({ recipes: ["banhmi_trung"] });
    g.wait(2);
    g.use(g.crate("egg"), "grab");
    g.use(g.kind("stove"), "grab");
    expect(g.kind("stove").cookState).toBe("cooking");
    g.use(g.kind("rack"), "grab");
    g.use(g.crate("bread"), "grab");
    g.waitFor(() => g.kind("stove").cookState === "done", WARES.pan.cookTime + 1);
    g.use(g.kind("stove"), "grab");
    expect(g.kind("stove").contents).toHaveLength(0);
    g.use(g.kind("window"), "grab");
    expect(g.sim.stats.served).toBe(1);
  });

  it("để quá lâu thì cháy khét, phải dọn và bỏ rác", () => {
    const g = make({ recipes: ["banhmi_trung"] });
    g.use(g.crate("egg"), "grab");
    g.use(g.kind("stove"), "grab");
    g.waitFor(() => g.kind("stove").cookState === "burnt", WARES.pan.cookTime + WARES.pan.burnTime + 6);
    expect(g.log.some((e) => e.type === "burn")).toBe(true);
    g.use(g.kind("stove"), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ing", state: "burnt" });
    expect(g.kind("stove").cookState).toBe("idle");
    g.use(g.kind("trash"), "grab");
    expect(g.sim.chefs[0].held).toBeNull();
  });

  it("chảo không nhận thịt chưa thái", () => {
    const g = make({ recipes: ["banhmi_thit"], map: ["#rm#BB#LKF#", "#.........W", "#.........D", "T.1..be.2.#"] });
    g.use(g.crate("meat"), "grab");
    g.use(g.kind("stove"), "grab");
    expect(g.kind("stove").contents).toHaveLength(0);
    expect(g.sim.chefs[0].held).toMatchObject({ ing: "meat", state: "raw" });
  });
});

describe("ném đồ và tên trộm", () => {
  it("ném nguyên liệu bay thẳng lên bàn phía trước", () => {
    const g = make();
    g.use(g.crate("tomato"), "grab");
    // Lùi xuống một ô rồi quay mặt lên bắc và ném.
    for (let i = 0; i < 20; i++) g.tick([{ ...EMPTY_INPUT, mz: 1 }]);
    for (let i = 0; i < 6; i++) g.tick([{ ...EMPTY_INPUT, mz: -0.2 }]);
    g.tick([{ ...EMPTY_INPUT, work: true }]);
    expect(g.sim.shots).toHaveLength(1);
    g.wait(1);
    expect(g.sim.shots).toHaveLength(0);
    // Thùng cà chua nhận lại quả cà chua sống, không rơi ra sàn.
    expect(g.sim.floor).toHaveLength(0);
    expect(g.sim.stats.thrown).toBe(1);
  });

  it("tên trộm lấy đồ trên bàn rồi chuồn nếu không ai cản", () => {
    const g = make();
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "grab");
    // Đầu bếp "đi vắng": đưa hẳn ra ngoài bản đồ để không vô tình đuổi trộm.
    g.sim.chefs[0].x = -50;
    g.sim.startChaos("thief");
    g.waitFor(() => g.sim.thief.state === "none", 40);
    expect(g.log.some((e) => e.type === "thiefGrab")).toBe(true);
    expect(g.log.find((e) => e.type === "thiefEscaped")).toMatchObject({ withLoot: true });
    expect(g.kind("board", 0).item).toBeNull();
    g.tick();
    expect(g.sim.chaos).toBeNull();
  });

  it("đứng canh ngay cạnh món đồ thì tên trộm không lấy được", () => {
    const g = make();
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "grab");
    g.sim.startChaos("thief");
    g.waitFor(() => g.sim.thief.state === "none", 40);
    expect(g.kind("board", 0).item).toMatchObject({ ing: "rau" });
    expect(g.sim.stats.thiefScared).toBe(1);
  });

  it("chạm vào tên trộm thì nó đánh rơi đồ và bỏ chạy", () => {
    const g = make();
    g.use(g.crate("rau"), "grab");
    g.use(g.kind("board", 0), "grab");
    const chef = g.sim.chefs[0];
    const home = { x: chef.x, z: chef.z };
    chef.x = -50;
    g.sim.startChaos("thief");
    g.waitFor(() => g.sim.thief.loot !== null, 30);
    chef.x = home.x;
    chef.z = home.z;
    const th = g.sim.thief;
    for (let i = 0; i < 600 && !th.scared && th.state !== "none"; i++) {
      const dx = th.x - chef.x;
      const dz = th.z - chef.z;
      const d = Math.hypot(dx, dz) || 1;
      g.tick([{ ...EMPTY_INPUT, mx: dx / d, mz: dz / d }]);
    }
    expect(th.scared).toBe(true);
    expect(g.sim.floor.some((f) => f.item.kind === "ing")).toBe(true);
    expect(g.sim.stats.thiefScared).toBe(1);
    expect(g.sim.score).toBe(5);
  });
});

describe("dữ liệu màn chơi", () => {
  for (const level of LEVELS) {
    it(`màn "${level.name}" hợp lệ và mọi trạm đều tới được`, () => {
      expect(new Set(level.map.map((row) => row.length)).size).toBe(1);
      const sim = new Sim({ level, skins: ["cat", "frog"] });
      const start = sim.chefs[0];
      const c0 = Math.floor(start.x);
      const r0 = Math.floor(start.z);
      for (const s of sim.stations) {
        const reachable = [
          [0, 1],
          [1, 0],
          [-1, 0],
          [0, -1],
        ].some(([dc, dr]) => {
          const c = s.c + dc;
          const r = s.r + dr;
          return (c === c0 && r === r0) || sim.findPath(c0, r0, c, r) !== null;
        });
        // Bàn góc chỉ để trang trí thì không cần tới được.
        if (s.kind !== "counter") expect(reachable, `${s.kind} (${s.c},${s.r})`).toBe(true);
      }
      for (const need of ["rack", "sink", "window", "return", "trash"] as const) {
        expect(sim.stations.some((s) => s.kind === need), need).toBe(true);
      }
      const crates = new Set(sim.stations.filter((s) => s.kind === "crate").map((s) => s.ing));
      const wares = new Set(sim.stations.filter((s) => s.kind === "stove").map((s) => s.ware));
      for (const id of level.recipes) {
        for (const p of RECIPES[id].contents) {
          expect(crates.has(p.ing), `thiếu thùng ${p.ing} cho ${id}`).toBe(true);
          const def = INGS[p.ing];
          const needsPrep = p.state === "chopped" || (p.state === "cooked" && def.cookFrom === "chopped");
          if (needsPrep) expect(sim.stations.some((s) => s.kind === def.prep!.at), `thiếu ${def.prep!.at} cho ${p.ing}`).toBe(true);
          if (def.cookIn.length) expect(def.cookIn.some((w) => wares.has(w)), `thiếu bếp cho ${p.ing}`).toBe(true);
        }
      }
      expect(Object.values(CRATE_CHARS)).toContain("rau");
      expect(level.stars[0]).toBeLessThan(level.stars[1]);
      expect(level.stars[1]).toBeLessThan(level.stars[2]);
    });
  }
});
