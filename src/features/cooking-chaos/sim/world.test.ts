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
  const send = (chefId: number, input: ChefInput) => {
    const inputs = [EMPTY_INPUT, EMPTY_INPUT];
    inputs[chefId] = input;
    tick(inputs);
  };
  /**
   * Đi tới đứng trước trạm bằng input thật và chờ đầu bếp dừng hẳn. Còn đang trôi mà bấm thì cú bấm
   * có thể rơi vào trạm bên cạnh, vì mục tiêu được chọn lại sau mỗi bước di chuyển.
   */
  const face = (station: Station, chefId = 0) => {
    const chef = sim.chefs[chefId];
    let still = 0;
    for (let i = 0; i < 900; i++) {
      const { input, ready } = approach(sim, chef, station);
      if (!ready) {
        still = 0;
        send(chefId, input);
        continue;
      }
      if (++still >= 6 && Math.hypot(chef.vx, chef.vz) < 0.02) return;
      send(chefId, EMPTY_INPUT);
    }
    throw new Error(`không tới được trạm ${station.kind} (${station.c},${station.r})`);
  };
  /** Đi tới trạm bằng input thật rồi bấm một phím. */
  const use = (station: Station, key: "grab" | "work", chefId = 0) => {
    face(station, chefId);
    send(chefId, { ...EMPTY_INPUT, [key]: true });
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
  /** Đi tới đứng trước trạm (không bấm gì) rồi trả về gợi ý đang hiện cho phím Lấy/Đặt. */
  const prompt = (station: Station, chefId = 0) => {
    face(station, chefId);
    // Gợi ý chỉ được tính lại vài bước một lần.
    for (let i = 0; i < 6; i++) tick();
    face(station, chefId);
    return sim.chefs[chefId].promptGrab;
  };
  const crate = (ing: string) => find((s) => s.kind === "crate" && s.ing === ing);
  const kind = (k: Station["kind"], n = 0) => sim.stations.filter((s) => s.kind === k)[n];
  const at = (c: number, r: number) => find((s) => s.c === c && s.r === r);
  return { sim, log, tick, use, wait, waitFor, prompt, crate, kind, find, at };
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

describe("nhấc nồi và chảo khỏi bếp", () => {
  /** Bếp thử có một cái chảo; trứng đã vào chảo và đã chín. */
  const friedEgg = () => {
    const g = make({ recipes: ["banhmi_trung"] });
    g.use(g.crate("egg"), "grab");
    g.use(g.kind("stove"), "grab");
    g.waitFor(() => g.kind("stove").cookState === "done", WARES.pan.cookTime + 1);
    return g;
  };

  it("tay không bấm Lấy ở chảo là cầm cả chảo đi, bếp còn trơ trọi", () => {
    const g = friedEgg();
    const stove = g.kind("stove");
    expect(g.prompt(stove)).toBe("Nhấc chảo");
    g.use(stove, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan", cookState: "done", contents: [{ ing: "egg", state: "cooked" }] });
    expect(stove.bare).toBe(true);
    expect(stove.contents).toHaveLength(0);
    expect(stove.cookState).toBe("idle");
    expect(g.log.some((e) => e.type === "pickup")).toBe(true);
    // Bếp trơ trọi không cho lấy gì thêm, cũng không nhận nguyên liệu.
    g.use(g.at(3, 0), "grab");
    expect(g.at(3, 0).item).toMatchObject({ kind: "ware", ware: "pan" });
    expect(g.prompt(stove)).toBeNull();
    g.use(g.crate("egg"), "grab");
    g.use(stove, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ing", ing: "egg" });
    expect(stove.contents).toHaveLength(0);
  });

  it("bưng chảo tới chỗ đĩa, đổ ra, trả chảo về bếp rồi giao món", () => {
    const g = friedEgg();
    g.wait(2);
    const stove = g.kind("stove");
    const table = g.at(3, 0);
    // Xếp sẵn một đĩa bánh mì trên bàn.
    g.use(g.kind("rack"), "grab");
    g.use(g.crate("bread"), "grab");
    g.use(table, "grab");
    expect(table.item).toMatchObject({ kind: "plate", contents: [{ ing: "bread", state: "raw" }] });

    g.use(stove, "grab");
    expect(g.prompt(table)).toBe("Đổ ra đĩa");
    g.use(table, "grab");
    expect(table.item).toMatchObject({ kind: "plate", contents: [{ ing: "bread" }, { ing: "egg", state: "cooked" }] });
    // Chảo vẫn trên tay nhưng đã trống.
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan", contents: [], cookState: "idle" });
    expect(g.log.some((e) => e.type === "plateUp")).toBe(true);

    expect(g.prompt(stove)).toBe("Đặt chảo lên bếp");
    g.use(stove, "grab");
    expect(g.sim.chefs[0].held).toBeNull();
    expect(stove.bare).toBe(false);
    expect(stove.cookState).toBe("idle");

    g.use(table, "grab");
    g.use(g.kind("window"), "grab");
    expect(g.sim.stats.served).toBe(1);
    // Chảo dùng lại được như thường.
    g.use(g.crate("egg"), "grab");
    g.use(stove, "grab");
    expect(stove.cookState).toBe("cooking");
  });

  it("cầm đĩa thì vẫn múc đồ chín ra đĩa, chảo ở lại trên bếp", () => {
    const g = friedEgg();
    const stove = g.kind("stove");
    g.use(g.kind("rack"), "grab");
    g.use(g.crate("bread"), "grab");
    expect(g.prompt(stove)).toBe("Múc ra đĩa");
    g.use(stove, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "plate", contents: [{ ing: "bread" }, { ing: "egg", state: "cooked" }] });
    expect(stove.bare).toBe(false);
    expect(stove.contents).toHaveLength(0);
  });

  it("rời lửa thì ngừng chín và ngừng cháy, đặt lại bếp là nấu tiếp", () => {
    const g = make({ recipes: ["banhmi_trung"] });
    const stove = g.kind("stove");
    g.use(g.crate("egg"), "grab");
    g.use(stove, "grab");
    g.wait(2);
    g.use(stove, "grab");
    const pan = g.sim.chefs[0].held;
    if (pan?.kind !== "ware") throw new Error("chưa nhấc được chảo");
    const cooked = pan.cook;
    expect(cooked).toBeGreaterThan(1.5);
    expect(pan.cookState).toBe("cooking");
    g.wait(WARES.pan.cookTime + WARES.pan.burnTime + 5);
    expect(pan.cook).toBe(cooked);
    expect(pan.contents).toEqual([{ ing: "egg", state: "raw" }]);

    g.use(stove, "grab");
    expect(stove.cookState).toBe("cooking");
    expect(stove.cook).toBeGreaterThanOrEqual(cooked);
    g.wait(1);
    expect(stove.cookState).toBe("cooking");
    g.waitFor(() => stove.cookState === "done", WARES.pan.cookTime - cooked + 0.5);

    // Chín rồi mà nhấc ra khỏi bếp thì để bao lâu cũng không khét.
    g.use(stove, "grab");
    g.wait(WARES.pan.burnTime + 6);
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", cookState: "done", contents: [{ ing: "egg", state: "cooked" }] });
    expect(g.log.some((e) => e.type === "burn")).toBe(false);
  });

  it("chảo kê trên bàn: cầm đĩa tới múc được, tay không thì nhấc lên lại", () => {
    const g = friedEgg();
    const table = g.at(3, 0);
    g.use(g.kind("stove"), "grab");
    g.use(table, "grab");
    expect(g.sim.chefs[0].held).toBeNull();
    g.use(g.kind("rack"), "grab");
    g.use(g.crate("bread"), "grab");
    expect(g.prompt(table)).toBe("Múc ra đĩa");
    g.use(table, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "plate", contents: [{ ing: "bread" }, { ing: "egg" }] });
    expect(table.item).toMatchObject({ kind: "ware", contents: [] });
    g.use(g.at(0, 1), "grab");
    expect(g.prompt(table)).toBe("Nhấc chảo");
    g.use(table, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan" });
  });

  it("đồ chưa chín thì không đổ ra đĩa được", () => {
    const g = make({ recipes: ["banhmi_trung"] });
    const table = g.at(3, 0);
    g.use(g.kind("rack"), "grab");
    g.use(table, "grab");
    g.use(g.crate("egg"), "grab");
    g.use(g.kind("stove"), "grab");
    g.wait(1);
    g.use(g.kind("stove"), "grab");
    expect(g.prompt(table)).toBeNull();
    g.use(table, "grab");
    expect(table.item).toMatchObject({ kind: "plate", contents: [] });
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", contents: [{ ing: "egg", state: "raw" }] });
  });

  it("đổ bỏ đồ trong chảo vào thùng rác, chảo còn nguyên trên tay", () => {
    const g = make({ recipes: ["banhmi_trung"] });
    g.use(g.crate("egg"), "grab");
    g.use(g.kind("stove"), "grab");
    g.wait(1);
    g.use(g.kind("stove"), "grab");
    expect(g.prompt(g.kind("trash"))).toBe("Đổ bỏ");
    g.use(g.kind("trash"), "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan", contents: [], cook: 0, cookState: "idle" });
    expect(g.log.some((e) => e.type === "trash")).toBe(true);
    // Chảo trống không còn gì để đổ.
    expect(g.prompt(g.kind("trash"))).toBeNull();
  });

  it("chảo không kê lên thớt, không giao ở quầy, và chỉ về đúng loại bếp của nó", () => {
    const g = make({ recipes: ["comtam_trung"], map: ["#rg#BBLKFP#", "#.........W", "#.........D", "T.1..me.2.#"] });
    const pan = g.find((s) => s.ware === "pan");
    const pot = g.find((s) => s.ware === "pot");
    // Nhấc nồi cơm ra kê lên bàn để bếp nồi trơ trọi.
    g.use(g.crate("rice"), "grab");
    g.use(pot, "grab");
    g.use(pot, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", ware: "pot", contents: [{ ing: "rice" }] });
    g.use(g.at(0, 1), "grab");
    expect(pot.bare).toBe(true);

    g.use(g.crate("egg"), "grab");
    g.use(pan, "grab");
    g.use(pan, "grab");
    const held = () => g.sim.chefs[0].held;
    expect(held()).toMatchObject({ kind: "ware", ware: "pan" });
    for (const station of [g.kind("board", 0), g.kind("window"), g.kind("rack"), g.kind("sink"), pot]) {
      expect(g.prompt(station)).toBeNull();
      g.use(station, "grab");
      expect(held()).toMatchObject({ kind: "ware", ware: "pan" });
    }
    expect(pot.bare).toBe(true);
    g.use(pan, "grab");
    expect(held()).toBeNull();
    expect(pan.bare).toBe(false);
  });

  it("nồi rời bếp vẫn nhận thêm nguyên liệu nhưng chỉ chín khi lên bếp lại", () => {
    const g = make({ recipes: ["comtam"], map: ["#rg#BB#LKP#", "#.........W", "#.........D", "T.1..mc.2.#"] });
    const pot = g.kind("stove");
    const table = g.at(3, 0);
    g.use(g.crate("rice"), "grab");
    g.use(pot, "grab");
    g.use(pot, "grab");
    g.use(table, "grab");
    expect(table.item).toMatchObject({ kind: "ware", ware: "pot", contents: [{ ing: "rice", state: "raw" }] });

    // Thịt đã thái bỏ vào nồi đang kê trên bàn.
    g.use(g.crate("meat"), "grab");
    g.use(g.kind("board", 0), "work");
    g.waitFor(() => g.sim.chefs[0].workOn === -1, 6);
    g.use(g.kind("board", 0), "grab");
    expect(g.prompt(table)).toBe("Cho vào nồi");
    g.use(table, "grab");
    expect(g.sim.chefs[0].held).toBeNull();
    const item = table.item;
    if (item?.kind !== "ware") throw new Error("nồi không còn trên bàn");
    expect(item.contents).toHaveLength(2);
    const cooked = item.cook;
    g.wait(WARES.pot.cookTime + 2);
    expect(item.cook).toBe(cooked);
    expect(item.cookState).toBe("cooking");

    g.use(table, "grab");
    g.use(pot, "grab");
    expect(pot.bare).toBe(false);
    g.waitFor(() => pot.cookState === "done", WARES.pot.cookTime + 1);
    expect(pot.contents.every((q) => q.state === "cooked")).toBe(true);
  });

  it("đồ cháy thì vẫn dọn bằng tay, không nhấc chảo", () => {
    const g = make({ recipes: ["banhmi_trung"] });
    const stove = g.kind("stove");
    g.use(g.crate("egg"), "grab");
    g.use(stove, "grab");
    g.waitFor(() => stove.cookState === "burnt", WARES.pan.cookTime + WARES.pan.burnTime + 6);
    expect(g.prompt(stove)).toBe("Dọn đồ cháy");
    g.use(stove, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ing", state: "burnt" });
    expect(stove.bare).toBe(false);
  });

  it("dụng cụ gắn liền với bếp (xửng hấp) thì vẫn lấy ra từng món", () => {
    const g = make({ recipes: ["banhbeo"], map: ["#js#BB#LKS#", "#.........W", "#.........D", "T.1..rc.2.#"] });
    const steamer = g.kind("stove");
    g.use(g.crate("bot"), "grab");
    g.use(steamer, "grab");
    g.waitFor(() => steamer.cookState === "done", WARES.steamer.cookTime + 1);
    expect(g.prompt(steamer)).toBe("Lấy ra");
    g.use(steamer, "grab");
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ing", ing: "bot", state: "cooked" });
    expect(steamer.bare).toBe(false);
  });

  it("ném nguyên liệu trúng bếp trơ trọi thì rơi xuống sàn", () => {
    const g = friedEgg();
    const stove = g.kind("stove");
    g.use(stove, "grab");
    g.use(g.at(3, 0), "grab");
    g.use(g.crate("egg"), "grab");
    // Đứng ngay dưới bếp, lùi một chút rồi quay mặt lên bắc và ném.
    g.prompt(stove);
    for (let i = 0; i < 20; i++) g.tick([{ ...EMPTY_INPUT, mz: 1 }]);
    for (let i = 0; i < 6; i++) g.tick([{ ...EMPTY_INPUT, mz: -0.2 }]);
    g.tick([{ ...EMPTY_INPUT, work: true }]);
    expect(g.sim.shots).toHaveLength(1);
    g.wait(1);
    expect(stove.contents).toHaveLength(0);
    expect(g.sim.floor.some((f) => f.item.kind === "ing" && f.item.ing === "egg")).toBe(true);
  });

  it("tên trộm không tha nồi chảo đi", () => {
    const g = friedEgg();
    g.use(g.kind("stove"), "grab");
    g.use(g.at(3, 0), "grab");
    g.sim.chefs[0].x = -50;
    g.sim.startChaos("thief");
    g.waitFor(() => g.sim.thief.state === "none", 40);
    expect(g.at(3, 0).item).toMatchObject({ kind: "ware", ware: "pan", contents: [{ ing: "egg", state: "cooked" }] });
    expect(g.sim.thief.loot).toBeNull();
  });

  it("đặt chảo xuống sàn rồi nhặt lên lại", () => {
    const g = friedEgg();
    g.use(g.kind("stove"), "grab");
    // Quay lưng lại dãy bếp, bước ra giữa sàn (trước mặt không có trạm nào) rồi đặt xuống.
    for (let i = 0; i < 13; i++) g.tick([{ ...EMPTY_INPUT, mz: 1 }]);
    for (let i = 0; i < 10; i++) g.tick();
    expect(g.sim.chefs[0].target).toBeNull();
    g.tick([{ ...EMPTY_INPUT, grab: true }]);
    expect(g.sim.chefs[0].held).toBeNull();
    expect(g.sim.floor).toHaveLength(1);
    expect(g.sim.floor[0].item).toMatchObject({ kind: "ware", ware: "pan" });
    for (let i = 0; i < 8; i++) g.tick();
    expect(g.sim.chefs[0].promptGrab).toBe("Nhặt");
    g.tick([{ ...EMPTY_INPUT, grab: true }]);
    expect(g.sim.chefs[0].held).toMatchObject({ kind: "ware", ware: "pan", cookState: "done" });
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
