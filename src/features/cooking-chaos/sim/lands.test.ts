import { describe, expect, it } from "vitest";
import { LEVELS } from "../data/levels";
import { ING_IDS, INGS, WARES } from "../data/ingredients";
import { RECIPES, RECIPE_IDS } from "../data/recipes";
import { contentsKey } from "../data/ingredients";
import type { ChefInput, LevelDef, SimEvent, Station } from "../types";
import { runBot } from "./bot";
import { approach } from "./pilot";
import { EMPTY_INPUT, Sim } from "./world";

describe("thực đơn", () => {
  it("không có hai món nào trùng nguyên liệu", () => {
    const keys = RECIPE_IDS.map((id) => contentsKey(RECIPES[id].contents));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("mỗi phần của mỗi món đều làm ra được từ nguyên liệu sống", () => {
    for (const id of RECIPE_IDS) {
      for (const p of RECIPES[id].contents) {
        const def = INGS[p.ing];
        if (p.state === "raw") continue;
        if (p.state === "chopped") expect(def.prep, `${id}: ${p.ing} không sơ chế được`).not.toBeNull();
        if (p.state === "cooked") {
          expect(def.cookIn.length, `${id}: ${p.ing} không nấu được`).toBeGreaterThan(0);
          if (def.cookFrom === "chopped") expect(def.prep, `${id}: ${p.ing}`).not.toBeNull();
        }
      }
    }
  });

  it("nguyên liệu nào cũng có mặt trong ít nhất một món", () => {
    const used = new Set(RECIPE_IDS.flatMap((id) => RECIPES[id].contents.map((p) => p.ing)));
    for (const ing of ING_IDS) expect(used.has(ing), ing).toBe(true);
  });

  it("dụng cụ nấu nào cũng có mặt trong ít nhất một màn", () => {
    const used = new Set(LEVELS.flatMap((l) => new Sim({ level: l, skins: ["cat"] }).stations.map((s) => s.ware)));
    for (const ware of Object.keys(WARES)) expect(used.has(ware as keyof typeof WARES), ware).toBe(true);
  });
});

// ------------------------------------------------------------ cách chế biến mới

const DT = 1 / 60;

/** Một căn bếp thử nghiệm nhỏ: một đầu bếp, điều khiển hoàn toàn bằng input thật. */
function kitchen(map: string[]) {
  const level: LevelDef = {
    id: "test",
    land: "saigon",
    name: "Test",
    tagline: "",
    tip: "",
    map,
    time: 900,
    recipes: ["goi"],
    plates: 2,
    orderEvery: [900, 900],
    patience: 900,
    maxOrders: 1,
    chaos: null,
    stars: [10, 20, 30],
    mood: "morning",
  };
  const sim = new Sim({ level, skins: ["cat"], seed: 5 });
  const seen: SimEvent["type"][] = [];
  const tick = (input: ChefInput = EMPTY_INPUT) => {
    sim.step(DT, [input]);
    for (const e of sim.events) seen.push(e.type);
    sim.events.length = 0;
  };
  /** Đi tới đứng yên trước trạm, mặt quay vào nó. */
  const face = (station: Station) => {
    const chef = sim.chefs[0];
    for (let i = 0; i < 900; i++) {
      const { input, ready } = approach(sim, chef, station);
      if (!ready) {
        tick(input);
        continue;
      }
      // Vừa chạm tầm với thì còn chênh vênh: bước thêm vài nhịp về phía trạm như người chơi vẫn
      // làm, rồi đứng hẳn lại. Nếu không, đà trượt có thể đưa trạm ra khỏi tầm ngay nhịp bấm phím.
      const dx = station.c + 0.5 - chef.x;
      const dz = station.r + 0.5 - chef.z;
      const d = Math.hypot(dx, dz) || 1;
      for (let n = 0; n < 6; n++) tick({ ...EMPTY_INPUT, mx: (dx / d) * 0.5, mz: (dz / d) * 0.5 });
      for (let n = 0; n < 12; n++) tick();
      if (approach(sim, chef, station).ready) return;
    }
    throw new Error(`không tới được trạm ${station.kind}`);
  };
  /** Đi tới trạm rồi bấm một phím đúng một nhịp. */
  const press = (station: Station, key: "grab" | "work") => {
    face(station);
    tick({ ...EMPTY_INPUT, [key]: true });
  };
  /** Gợi ý phím Làm việc khi đứng trước một trạm (gợi ý chỉ làm mới vài nhịp một lần). */
  const prompt = (station: Station) => {
    face(station);
    for (let i = 0; i < 6; i++) tick();
    return sim.chefs[0].promptWork;
  };
  const wait = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) tick();
  };
  const waitFor = (pred: () => boolean, maxSeconds = 60) => {
    for (let i = 0; i < maxSeconds * 60; i++) {
      if (pred()) return i / 60;
      tick();
    }
    throw new Error("hết thời gian chờ");
  };
  const crate = (ing: string) => sim.stations.find((s) => s.kind === "crate" && s.ing === ing)!;
  const ware = (w: string, n = 0) => sim.stations.filter((s) => s.ware === w)[n];
  const kind = (k: Station["kind"]) => sim.stations.find((s) => s.kind === k)!;
  /** Lấy nguyên liệu, sơ chế trên thớt nếu cần, rồi bỏ vào dụng cụ nấu. */
  const load = (ing: string, into: Station, chop = false) => {
    press(crate(ing), "grab");
    if (chop) {
      const board = kind("board");
      press(board, "grab");
      press(board, "work");
      waitFor(() => board.item?.kind === "ing" && board.item.state === "chopped");
      press(board, "grab");
    }
    press(into, "grab");
  };
  return { sim, seen, tick, face, press, prompt, wait, waitFor, crate, ware, kind, load, chef: sim.chefs[0] };
}

describe("vỉ nướng than: phải lật giữa chừng", () => {
  const MAP = ["#sm#G#B#", "#.1....#", "#......#"];

  it("nướng nửa chừng thì dừng lại chờ lật; lật xong nướng tiếp tới chín", () => {
    const k = kitchen(MAP);
    const grill = k.ware("grill");
    k.load("tom", grill);
    expect(grill.cookState).toBe("cooking");
    k.waitFor(() => grill.cookState === "flip");
    expect(grill.cook).toBeCloseTo(WARES.grill.cookTime / 2, 1);
    expect(k.seen).toContain("flipWait");
    expect(grill.contents[0].state).toBe("raw");
    expect(k.prompt(grill)).toBe("Lật");

    k.press(grill, "work");
    expect(grill.cookState).toBe("side2");
    expect(k.seen).toContain("flip");
    k.waitFor(() => grill.cookState === "done");
    expect(grill.contents[0]).toEqual({ ing: "tom", state: "cooked" });
  });

  it("lật được cả khi tay đang cầm đồ", () => {
    const k = kitchen(MAP);
    const grill = k.ware("grill");
    k.load("tom", grill);
    k.press(k.crate("meat"), "grab");
    k.waitFor(() => grill.cookState === "flip");
    k.press(grill, "work");
    expect(grill.cookState).toBe("side2");
    expect(k.chef.held).toMatchObject({ kind: "ing", ing: "meat" });
  });

  it("không ai lật thì cháy một mặt", () => {
    const k = kitchen(MAP);
    const grill = k.ware("grill");
    k.load("tom", grill);
    k.waitFor(() => grill.cookState === "flip");
    k.wait(WARES.grill.flip! - 0.3);
    expect(grill.cookState).toBe("flip");
    k.wait(0.6);
    expect(grill.cookState).toBe("burnt");
    expect(grill.contents[0].state).toBe("burnt");
    expect(k.seen).toContain("burn");
  });

  it("chín rồi mà để quên trên vỉ thì vẫn cháy như chảo", () => {
    const k = kitchen(MAP);
    const grill = k.ware("grill");
    k.load("tom", grill);
    k.waitFor(() => grill.cookState === "flip");
    k.press(grill, "work");
    k.waitFor(() => grill.cookState === "done");
    k.wait(WARES.grill.burnTime + 0.3);
    expect(grill.cookState).toBe("burnt");
  });
});

describe("máy xay sinh tố: bỏ đồ vào rồi phải bấm bật máy", () => {
  const MAP = ["#da#X#B#", "#.1....#", "#......#"];

  it("không bấm thì không chạy; bật rồi thì xay xong và không bao giờ cháy", () => {
    const k = kitchen(MAP);
    const blender = k.ware("blender");
    k.load("dau", blender);
    expect(blender.cookState).toBe("idle");
    k.wait(5);
    expect(blender.cookState).toBe("idle");
    expect(blender.cook).toBe(0);
    expect(k.prompt(blender)).toBe(WARES.blender.workLabel);

    k.press(blender, "work");
    expect(blender.cookState).toBe("cooking");
    expect(k.seen).toContain("wareStart");
    const took = k.waitFor(() => blender.cookState === "done");
    expect(took).toBeCloseTo(WARES.blender.cookTime, 0);
    expect(blender.contents[0]).toEqual({ ing: "dau", state: "cooked" });
    k.wait(40);
    expect(blender.cookState).toBe("done");
    expect(k.seen).not.toContain("burn");
  });

  it("bỏ được hai loại trái cây trước khi bật; máy đang chạy thì không bỏ thêm được", () => {
    const k = kitchen(MAP);
    const blender = k.ware("blender");
    k.load("dau", blender);
    k.load("bo", blender, true);
    expect(blender.contents.map((p) => p.ing)).toEqual(["dau", "bo"]);
    k.press(blender, "work");
    k.waitFor(() => blender.cookState === "done");
    expect(blender.contents.every((p) => p.state === "cooked")).toBe(true);

    const k2 = kitchen(MAP);
    const b2 = k2.ware("blender");
    k2.load("dau", b2);
    // Cầm sẵn bơ đã thái, bật máy (bật được cả khi tay bận), rồi thử nhét thêm vào.
    const board = k2.kind("board");
    k2.press(k2.crate("bo"), "grab");
    k2.press(board, "work");
    k2.waitFor(() => board.item?.kind === "ing" && board.item.state === "chopped");
    k2.press(board, "grab");
    k2.press(b2, "work");
    expect(b2.cookState).toBe("cooking");
    k2.press(b2, "grab");
    expect(b2.cookState).toBe("cooking");
    expect(b2.contents.map((p) => p.ing)).toEqual(["dau"]);
    expect(k2.chef.held).toMatchObject({ kind: "ing", ing: "bo" });
  });
});

describe("lò than quạt tay: chỉ chín khi có người quạt", () => {
  const MAP = ["#y#Q#B##", "#.1....#", "#......#"];

  it("đặt chả lên mà không quạt thì không chín; quạt đủ lâu mới chín, và không cháy", () => {
    const k = kitchen(MAP);
    const brazier = k.ware("brazier");
    k.load("cha", brazier);
    k.wait(6);
    expect(brazier.cook).toBe(0);
    expect(brazier.cookState).toBe("idle");
    expect(k.prompt(brazier)).toBe(WARES.brazier.workLabel);

    k.press(brazier, "work");
    expect(k.chef.workOn).toBe(brazier.id);
    k.wait(2);
    expect(brazier.cook).toBeGreaterThan(1.8);
    expect(brazier.cook).toBeLessThan(2.2);
    expect(k.seen).toContain("fan");

    // Bỏ đi chỗ khác: than nguội, tiến độ đứng yên.
    for (let i = 0; i < 30; i++) k.tick({ ...EMPTY_INPUT, mz: 1 });
    expect(k.chef.workOn).toBe(-1);
    const paused = brazier.cook;
    k.wait(4);
    expect(brazier.cook).toBe(paused);

    k.press(brazier, "work");
    k.waitFor(() => brazier.cookState === "done");
    expect(k.chef.workOn).toBe(-1);
    expect(brazier.contents[0]).toEqual({ ing: "cha", state: "cooked" });
    k.wait(40);
    expect(brazier.cookState).toBe("done");
  });
});

describe("cối giã và cối xay", () => {
  it("cối giã: mỗi lần bấm là một nhát, đủ số nhát mới nhuyễn", () => {
    const k = kitchen(["#4#M###", "#.1...#", "#.....#"]);
    const mortar = k.kind("mortar");
    k.press(k.crate("mucmai"), "grab");
    k.press(mortar, "grab");
    const taps = INGS.mucmai.prep!.time;
    for (let i = 0; i < taps - 1; i++) k.press(mortar, "work");
    k.wait(3);
    // Đứng chờ không giúp gì: phải tự tay giã.
    expect(mortar.item).toMatchObject({ kind: "ing", ing: "mucmai", state: "raw" });
    expect(k.chef.workOn).toBe(-1);
    k.press(mortar, "work");
    expect(mortar.item).toMatchObject({ kind: "ing", ing: "mucmai", state: "chopped" });
    expect(k.seen.filter((e) => e === "chop").length).toBe(taps);
    expect(k.seen).toContain("chopDone");
  });

  it("cối xay: bấm một lần rồi đứng xay tới khi xong, và chỉ xay được cà phê", () => {
    const k = kitchen(["#kr#A#B#", "#.1....#", "#......#"]);
    const grinder = k.kind("grinder");
    k.press(k.crate("caphe"), "grab");
    k.press(grinder, "grab");
    k.press(grinder, "work");
    const took = k.waitFor(() => grinder.item?.kind === "ing" && grinder.item.state === "chopped");
    expect(took).toBeCloseTo(INGS.caphe.prep!.time, 0);
    k.press(grinder, "grab");

    // Rau không xay được bằng cối xay cà phê.
    k.press(k.kind("board"), "grab");
    k.press(k.crate("rau"), "grab");
    k.press(grinder, "grab");
    k.press(grinder, "work");
    k.wait(3);
    expect(grinder.item).toMatchObject({ kind: "ing", ing: "rau", state: "raw" });
  });
});

describe("dụng cụ nấu không cháy và sức chứa", () => {
  it("xửng hấp, phin, gác bếp: chín rồi để bao lâu cũng không cháy", () => {
    for (const [map, ing, ware, chop] of [
      [["#j#S#B##", "#.1....#", "#......#"], "bot", "steamer", false],
      [["#6#U#B##", "#.1....#", "#......#"], "trau", "smoker", true],
    ] as const) {
      const k = kitchen([...map]);
      const s = k.ware(ware);
      k.load(ing, s, chop);
      k.waitFor(() => s.cookState === "done", 40);
      k.wait(60);
      expect(s.cookState, ware).toBe("done");
      expect(k.seen, ware).not.toContain("burn");
    }
  });

  it("phin chỉ pha một ly mỗi lần, và chỉ nhận cà phê đã xay", () => {
    const k = kitchen(["#k#A#HH#", "#.1....#", "#......#"]);
    const grinder = k.kind("grinder");
    const phin = k.ware("phin", 0);
    // Hạt chưa xay: phin không nhận.
    k.press(k.crate("caphe"), "grab");
    k.press(phin, "grab");
    expect(phin.contents).toEqual([]);
    k.press(grinder, "grab");
    k.press(grinder, "work");
    k.waitFor(() => grinder.item?.kind === "ing" && grinder.item.state === "chopped");
    k.press(grinder, "grab");
    k.press(phin, "grab");
    expect(phin.contents).toEqual([{ ing: "caphe", state: "chopped" }]);
    expect(WARES.phin.cap).toBe(1);
    k.waitFor(() => phin.cookState === "done", 30);
    expect(phin.contents[0]).toEqual({ ing: "caphe", state: "cooked" });
  });

  it("chảo dầu chín nhanh và cháy nhanh hơn mọi bếp khác", () => {
    const burnable = Object.values(WARES).filter((w) => w.burnTime > 0);
    expect(Math.min(...burnable.map((w) => w.burnTime))).toBe(WARES.fryer.burnTime);
    expect(WARES.claypot.burnTime).toBe(Math.max(...burnable.map((w) => w.burnTime)));
  });
});

/** Màn chỉ còn một món, không rắc rối, khách chờ rất lâu: để xem món đó có nấu nổi không. */
function soloRecipe(level: LevelDef, recipe: LevelDef["recipes"][number]): LevelDef {
  return { ...level, recipes: [recipe], chaos: null, time: 400, patience: 600, orderEvery: [2, 2], maxOrders: 1 };
}

describe("mọi món của mọi màn đều nấu và giao được", () => {
  for (const level of LEVELS) {
    for (const recipe of level.recipes) {
      it(`${level.id}: ${RECIPES[recipe].name}`, () => {
        const sim = new Sim({ level: soloRecipe(level, recipe), skins: ["cat"], seed: 11 });
        // Giao hai lần liên tiếp: lần hai phải qua cả vòng đĩa bẩn và bếp đã dùng.
        const run = runBot(sim, { until: () => sim.stats.served >= 2, maxSeconds: 240 });
        expect(run.served, `chỉ giao được ${run.served} món sau ${run.seconds.toFixed(0)} giây`).toBeGreaterThanOrEqual(2);
        expect(sim.score).toBeGreaterThan(0);
      });
    }
  }
});

/**
 * Đo điểm của bot trên từng màn để đặt mốc sao. Chạy riêng khi cần cân lại độ khó:
 *   CALIBRATE=1 pnpm vitest run src/features/cooking-chaos/sim/lands.test.ts
 */
describe.runIf(process.env.CALIBRATE)("đo mốc sao", () => {
  it("điểm bot từng màn", () => {
    const rows: string[] = [];
    for (const level of LEVELS) {
      const runs = [3, 17, 41, 77].map((seed) => runBot(new Sim({ level: { ...level, chaos: null }, skins: ["cat"], seed })));
      const avg = (f: (r: (typeof runs)[number]) => number) => runs.reduce((n, r) => n + f(r), 0) / runs.length;
      rows.push(
        `${level.id.padEnd(20)} bot ${avg((r) => r.score).toFixed(0).padStart(4)}  giao ${avg((r) => r.served).toFixed(1).padStart(4)}  lỡ ${avg((r) => r.failed).toFixed(1).padStart(4)}  sao [${level.stars.join(", ")}]`,
      );
    }
    console.log("\n" + rows.join("\n"));
  });
});
