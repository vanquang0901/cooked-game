import { describe, expect, it } from "vitest";
import { LANDS, landLevels } from "../data/lands";
import { BELT_CHARS, CHAOS_INFO, LEVELS, kitchenTwists } from "../data/levels";
import { WARES } from "../data/ingredients";
import type { ChaosId, ChefInput, LevelDef, SimEvent, Station } from "../types";
import { approach } from "./pilot";
import { EMPTY_INPUT, Sim } from "./world";

const DT = 1 / 60;

/** Một căn bếp thử nghiệm nhỏ, một đầu bếp, điều khiển hoàn toàn bằng input thật. */
function kitchen(map: string[], over: Partial<LevelDef> = {}) {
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
    ...over,
  };
  const sim = new Sim({ level, skins: ["cat"], seed: 5 });
  const chef = sim.chefs[0];
  const seen: SimEvent[] = [];
  const tick = (input: ChefInput = EMPTY_INPUT) => {
    sim.step(DT, [input]);
    seen.push(...sim.events);
    sim.events.length = 0;
  };
  /** Đi tới đứng yên trước trạm, mặt quay vào nó. */
  const face = (station: Station) => {
    for (let i = 0; i < 1500; i++) {
      const { input, ready } = approach(sim, chef, station);
      if (!ready) {
        tick(input);
        continue;
      }
      const dx = station.c + 0.5 - chef.x;
      const dz = station.r + 0.5 - chef.z;
      const d = Math.hypot(dx, dz) || 1;
      for (let n = 0; n < 6; n++) tick({ ...EMPTY_INPUT, mx: (dx / d) * 0.5, mz: (dz / d) * 0.5 });
      for (let n = 0; n < 12; n++) tick();
      if (approach(sim, chef, station).ready) return;
    }
    throw new Error(`không tới được trạm ${station.kind} (${station.c},${station.r})`);
  };
  /** Đi tới trạm rồi bấm một phím đúng một nhịp. */
  const press = (station: Station, key: "grab" | "work") => {
    face(station);
    tick({ ...EMPTY_INPUT, [key]: true });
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
  /** Giữ một hướng đi trong ngần ấy giây, trả về quãng đường đã đi theo trục x. */
  const walk = (mx: number, seconds: number) => {
    const x0 = chef.x;
    for (let i = 0; i < Math.round(seconds * 60); i++) tick({ ...EMPTY_INPUT, mx });
    return chef.x - x0;
  };
  const types = () => seen.map((e) => e.type);
  const at = (c: number, r: number) => {
    const s = sim.stations[sim.tileAt(c, r)];
    if (!s) throw new Error(`ô (${c},${r}) không có trạm`);
    return s;
  };
  const crate = (ing: string) => sim.stations.find((s) => s.kind === "crate" && s.ing === ing)!;
  const kind = (k: Station["kind"]) => sim.stations.find((s) => s.kind === k)!;
  return { sim, chef, seen, types, tick, face, press, wait, waitFor, walk, at, crate, kind };
}

// ------------------------------------------------------------------ băng chuyền

describe("băng chuyền: mặt bàn tự đẩy món đồ đi", () => {
  const LINE = ["#r>>>#B#", "#.1....#", "#......#"];

  it("món đặt lên đầu dây trôi từng ô tới cuối dây rồi nằm yên ở đó", () => {
    const k = kitchen(LINE);
    const [a, b, c] = [k.at(2, 0), k.at(3, 0), k.at(4, 0)];
    expect([a.kind, a.dir, c.dir]).toEqual(["belt", 1, 1]);
    k.press(k.crate("rau"), "grab");
    k.press(a, "grab");
    expect(k.chef.held).toBeNull();
    const id = a.item!.id;

    k.waitFor(() => b.item?.id === id, 2);
    expect(a.item).toBeNull();
    const hop = k.waitFor(() => c.item?.id === id, 2);
    expect(hop).toBeCloseTo(1.5, 1);
    expect(b.item).toBeNull();

    // Hết dây: ô kế bên là quầy thường, món không trôi tiếp và không rơi mất.
    k.wait(5);
    expect(c.item?.id).toBe(id);
    expect(k.sim.floor).toHaveLength(0);
  });

  it("dây bị nghẽn thì món phía sau dồn lại, lấy món đầu đi là cả dây chạy tiếp", () => {
    const k = kitchen(LINE);
    const [a, b, c] = [k.at(2, 0), k.at(3, 0), k.at(4, 0)];
    for (let i = 0; i < 2; i++) {
      k.press(k.crate("rau"), "grab");
      k.press(a, "grab");
      k.waitFor(() => !a.item, 4);
    }
    k.waitFor(() => !!c.item && !!b.item, 6);
    const queued = b.item!.id;
    k.wait(4);
    expect(b.item?.id).toBe(queued);

    // Lấy món ở cuối dây bằng tay như ở quầy thường.
    k.press(c, "grab");
    expect(k.chef.held?.kind).toBe("ing");
    k.waitFor(() => c.item?.id === queued, 3);
    expect(b.item).toBeNull();
  });

  it("vòng kín đầy món vẫn quay: mỗi nhịp mọi món cùng sang ô kế", () => {
    const k = kitchen(["#######", "#.1...#", "#.>V..#", "#.^<..#", "#.....#", "#r#####"]);
    const ring = [k.at(2, 2), k.at(3, 2), k.at(3, 3), k.at(2, 3)];
    expect(ring.map((s) => s.dir)).toEqual([1, 0, 3, 2]);
    for (let i = 0; i < 4; i++) {
      k.press(k.crate("rau"), "grab");
      k.face(ring[0]);
      k.waitFor(() => !ring[0].item, 8);
      k.tick({ ...EMPTY_INPUT, grab: true });
      expect(k.chef.held, `món thứ ${i + 1}`).toBeNull();
    }
    expect(ring.every((s) => s.item)).toBe(true);

    const before = ring.map((s) => s.item!.id);
    k.waitFor(() => ring[0].item!.id !== before[0], 2);
    expect(ring.map((s) => s.item!.id)).toEqual([before[3], before[0], before[1], before[2]]);
    k.wait(1.5 * 3);
    expect(ring.map((s) => s.item!.id)).toEqual(before);
    expect(k.sim.floor).toHaveLength(0);
  });

  it("hai nhánh đổ về cùng một ô: món tới sau rơi xuống sàn chứ không biến mất", () => {
    const k = kitchen(["#r>V<##", "#.1...#", "#.....#"]);
    const [left, mid, right] = [k.at(2, 0), k.at(3, 0), k.at(4, 0)];
    // Dựng thẳng tình huống hai món tới cùng một nhịp: một người chơi không tự làm kịp việc này.
    left.item = { kind: "ing", id: 9001, ing: "rau", state: "raw", chop: 0 };
    right.item = { kind: "ing", id: 9002, ing: "rau", state: "raw", chop: 0 };
    k.wait(1.6);
    expect(left.item).toBeNull();
    expect(right.item).toBeNull();
    expect(mid.item?.id).toBe(9001);
    expect(k.sim.floor.map((f) => f.item.id)).toEqual([9002]);
  });

  it("thái xong đặt lên băng chuyền, đĩa đặt trên băng chuyền vẫn nhận nguyên liệu", () => {
    const k = kitchen(["#r>>>#B#", "#.1....L", "#......#"]);
    const end = k.at(4, 0);
    k.press(k.kind("rack"), "grab");
    expect(k.chef.held?.kind).toBe("plate");
    k.press(end, "grab");
    expect(end.item?.kind).toBe("plate");

    const board = k.kind("board");
    k.press(k.crate("rau"), "grab");
    k.press(board, "grab");
    k.press(board, "work");
    k.waitFor(() => board.item?.kind === "ing" && board.item.state === "chopped");
    k.press(board, "grab");
    k.press(end, "grab");
    expect(k.chef.held).toBeNull();
    expect(end.item?.kind === "plate" && end.item.contents).toEqual([{ ing: "rau", state: "chopped" }]);
  });
});

// --------------------------------------------------------------------- mâm xoay

describe("mâm xoay: các trạm đổi chỗ cho nhau theo vòng", () => {
  const MAP = ["#r#####", "#.1...#", "#..B#.#", "#..L#.#", "#.....#", "#######"];
  const RING: [number, number][] = [
    [3, 2],
    [4, 2],
    [4, 3],
    [3, 3],
  ];
  const spin = (every = 6) => kitchen(MAP, { twist: { kind: "carousel", name: "Mâm xoay", ring: RING, every } });

  it("báo trước rồi mới xoay; mỗi trạm sang ô kế của vòng và quay mặt ra lối đi", () => {
    const k = spin();
    const board = k.kind("board");
    const rack = k.kind("rack");
    expect([board.c, board.r, board.face]).toEqual([3, 2, 3]);

    k.wait(3.4);
    expect(k.types()).not.toContain("spinWarn");
    k.wait(0.2);
    expect(k.types()).toContain("spinWarn");
    expect(k.types()).not.toContain("spin");
    expect([board.c, board.r]).toEqual([3, 2]);

    k.waitFor(() => k.types().includes("spin"), 3);
    expect(k.sim.elapsed).toBeCloseTo(6, 1);
    expect([board.c, board.r, board.face]).toEqual([4, 2, 1]);
    expect([rack.c, rack.r, rack.face]).toEqual([3, 2, 3]);
    expect(k.sim.tileAt(4, 2)).toBe(board.id);
    expect(k.sim.tileAt(3, 2)).toBe(rack.id);
  });

  it("đồ để trên trạm đi theo trạm, và trạm vẫn dùng được ở chỗ mới", () => {
    const k = spin();
    const board = k.kind("board");
    k.press(k.crate("rau"), "grab");
    k.press(board, "grab");
    expect(board.item?.kind).toBe("ing");

    k.waitFor(() => k.sim.spin.n === 1, 8);
    expect([board.c, board.r]).toEqual([4, 2]);
    expect(board.item?.kind === "ing" && board.item.ing).toBe("rau");

    k.press(board, "work");
    k.waitFor(() => board.item?.kind === "ing" && board.item.state === "chopped", 5);
    k.press(board, "grab");
    expect(k.chef.held?.kind === "ing" && k.chef.held.state).toBe("chopped");
    // Đi lại được quanh mâm như cũ: lấy đĩa ở chồng đĩa, giờ cũng đã đổi chỗ.
    const rack = k.kind("rack");
    k.press(rack, "grab");
    expect(k.chef.held?.kind).toBe("plate");
  });

  it("xoay đủ một vòng thì mọi trạm về chỗ cũ; đặt lại số vòng bao nhiêu lần cũng ra cùng một bếp", () => {
    const k = spin(3);
    const layout = () => k.sim.stations.map((s) => [s.c, s.r, s.face, k.sim.tileAt(s.c, s.r) === s.id]);
    const start = layout();
    k.waitFor(() => k.sim.spin.n === 1, 5);
    const one = layout();
    expect(one).not.toEqual(start);
    expect(one.every((l) => l[3])).toBe(true);
    k.sim.setSpin(1);
    k.sim.setSpin(1);
    expect(layout()).toEqual(one);
    k.waitFor(() => k.sim.spin.n === 4, 12);
    expect(layout()).toEqual(start);
  });

  it("vòng xoay khai báo một ô không có trạm thì báo lỗi ngay lúc dựng màn", () => {
    expect(() => kitchen(MAP, { twist: { kind: "carousel", name: "x", ring: [[1, 1]], every: 5 } })).toThrow(/Mâm xoay/);
  });
});

// ------------------------------------------------------------- ngập và đóng băng

describe("mảng sàn ngập nước hoặc đóng băng", () => {
  const MAP = ["#r######", "#.1....#", "#......#", "########"];
  const zone = (effect: "flood" | "ice") => kitchen(MAP, { twist: { kind: "zone", effect, size: [8, 4], every: [3, 3], last: 5 } });

  it("báo trước 2,5 giây, có tác dụng đúng thời hạn rồi rút", () => {
    const k = zone("flood");
    k.wait(2.9);
    expect(k.sim.zone).toBeNull();
    k.wait(0.2);
    expect(k.sim.zone?.on).toBe(false);
    expect(k.types()).toContain("zoneWarn");
    expect(k.sim.groundAt(k.chef.x, k.chef.z)).toBeNull();

    k.waitFor(() => k.sim.zone?.on === true, 3);
    expect(Math.abs(k.sim.elapsed - 5.5)).toBeLessThan(0.1);
    expect(k.sim.groundAt(k.chef.x, k.chef.z)).toBe("wet");

    k.waitFor(() => k.sim.zone === null, 6);
    expect(Math.abs(k.sim.elapsed - 10.5)).toBeLessThan(0.1);
    expect(k.types()).toContain("zoneOff");
    // Đợt sau tới sau đúng khoảng nghỉ.
    k.waitFor(() => k.sim.zone !== null, 4);
    expect(Math.abs(k.sim.elapsed - 13.5)).toBeLessThan(0.1);
  });

  it("lội nước thì đi chậm hẳn, nước rút là đi lại như thường", () => {
    const k = zone("flood");
    k.wait(1);
    const dry = k.walk(1, 0.8);
    k.walk(-1, 0.8);
    k.waitFor(() => k.sim.zone?.on === true, 8);
    const wet = k.walk(1, 0.8);
    expect(wet / dry).toBeGreaterThan(0.45);
    expect(wet / dry).toBeLessThan(0.65);
    k.walk(-1, 1.6);
    k.waitFor(() => k.sim.zone === null, 8);
    expect(k.walk(1, 0.8)).toBeCloseTo(dry, 1);
  });

  it("trên băng buông phím vẫn trượt đi; lúc mới báo trước thì chưa trượt", () => {
    const k = zone("ice");
    const slide = () => {
      k.walk(1, 0.5);
      const x = k.chef.x;
      k.wait(0.5);
      const d = k.chef.x - x;
      k.walk(-1, 0.7);
      k.wait(0.6);
      return d;
    };
    const dry = slide();
    k.waitFor(() => k.sim.zone?.on === false, 8);
    expect(slide()).toBeCloseTo(dry, 1);
    k.waitFor(() => k.sim.zone?.on === true, 8);
    expect(k.sim.groundAt(k.chef.x, k.chef.z)).toBe("ice");
    expect(slide()).toBeGreaterThan(dry + 0.25);
  });

  it("mảng sàn chỉ chiếm một phần bếp: đứng ngoài thì không dính", () => {
    const k = kitchen(["#r########", "#.1......#", "#........#", "##########"], { twist: { kind: "zone", effect: "flood", size: [3, 2], every: [1, 1], last: 6 } });
    k.waitFor(() => k.sim.zone?.on === true, 8);
    const z = k.sim.zone!;
    expect([z.c1 - z.c0 + 1, z.r1 - z.r0 + 1]).toEqual([3, 2]);
    let inside = 0;
    for (let c = 1; c <= 8; c++) {
      for (let r = 1; r <= 2; r++) {
        const wet = k.sim.groundAt(c + 0.5, r + 0.5) === "wet";
        expect(wet).toBe(c >= z.c0 && c <= z.c1 && r >= z.r0 && r <= z.r1);
        if (wet) inside++;
      }
    }
    // Chỗ được chọn phải có sàn để lội, không rơi hết vào tường.
    expect(inside).toBeGreaterThanOrEqual(3);
  });
});

// ------------------------------------------------------------------ sự kiện mới

describe("sự kiện: chóng mặt", () => {
  it("phím di chuyển bị đảo ngược cho tới khi hết chóng mặt", () => {
    const k = kitchen(["#r######", "#...1..#", "#......#", "########"]);
    expect(k.walk(1, 0.4)).toBeGreaterThan(0.5);
    k.walk(-1, 0.4);
    k.wait(0.3);

    k.sim.startChaos("dizzy");
    expect(k.sim.mods.dizzy).toBe(true);
    expect(k.walk(1, 0.4)).toBeLessThan(-0.5);
    expect(k.walk(-1, 0.4)).toBeGreaterThan(0.5);

    k.wait(CHAOS_INFO.dizzy.duration);
    expect(k.sim.chaos).toBeNull();
    expect(k.types()).toContain("chaosEnd");
    k.wait(0.3);
    expect(k.walk(1, 0.4)).toBeGreaterThan(0.5);
  });
});

describe("sự kiện: vỡ ống nước", () => {
  const MAP = ["#r##K###", "#.1....#", "#......#", "#......#", "#......#", "########"];

  it("nước loang dần quanh bồn rửa và làm chậm người đi qua", () => {
    const k = kitchen(MAP);
    const sink = k.kind("sink");
    expect(k.sim.leak).toBeNull();
    k.sim.startChaos("pipe");
    expect(k.sim.chaos?.at).toBe(sink.id);
    const r0 = k.sim.leak!.r;
    expect(k.sim.groundAt(sink.c + 0.5, sink.r + 1.4)).toBe("wet");
    expect(k.sim.groundAt(sink.c + 0.5, sink.r + 3.5)).toBeNull();
    k.wait(10);
    expect(k.sim.leak!.r).toBeGreaterThan(r0 + 1);
    k.wait(14);
    expect(k.sim.leak!.r).toBeLessThanOrEqual(2.7);
    // Không ai sửa thì thợ tới: hết giờ là tự khô.
    k.wait(3);
    expect(k.sim.chaos).toBeNull();
    expect(k.sim.leak).toBeNull();
    expect(k.types()).not.toContain("pipeFixed");
  });

  it("tay không bấm Làm ở bồn rửa là sửa: xong sớm, được thưởng", () => {
    const k = kitchen(MAP);
    const sink = k.kind("sink");
    k.sim.startChaos("pipe");
    k.face(sink);
    for (let i = 0; i < 6; i++) k.tick();
    k.face(sink);
    expect(k.chef.promptWork).toBe("Sửa ống nước");
    const score = k.sim.score;
    k.tick({ ...EMPTY_INPUT, work: true });
    expect(k.chef.workOn).toBe(sink.id);
    const took = k.waitFor(() => k.sim.chaos === null, 5);
    expect(took).toBeCloseTo(2.2, 1);
    expect(k.sim.score).toBe(score + 4);
    expect(k.types()).toContain("pipeFixed");
    expect(k.types()).toContain("chaosEnd");
    expect(k.chef.workOn).toBe(-1);
    expect(k.sim.leak).toBeNull();
  });

  it("bỏ đi giữa chừng thì công sửa vẫn còn; đang cầm đồ thì không sửa được", () => {
    const k = kitchen(MAP);
    const sink = k.kind("sink");
    k.sim.startChaos("pipe");
    k.press(sink, "work");
    k.wait(1);
    const half = k.sim.chaos!.fix;
    expect(half).toBeGreaterThan(0.4);
    k.press(k.crate("rau"), "grab");
    expect(k.chef.workOn).toBe(-1);
    expect(k.sim.chaos!.fix).toBe(half);

    k.press(sink, "work");
    expect(k.chef.workOn).toBe(-1);
    expect(k.sim.chaos!.fix).toBe(half);
  });

  it("bếp không có bồn rửa thì sự kiện này không bao giờ được chọn", () => {
    const k = kitchen(["#r######", "#.1....#", "########"], { chaos: { pool: ["pipe"], first: 1, every: [1, 1] }, time: 60 });
    k.wait(30);
    expect(k.types()).not.toContain("chaosStart");
  });
});

describe("sự kiện: hết hàng", () => {
  it("thùng hết hàng không lấy được, hàng về lại thì lấy như thường", () => {
    const k = kitchen(["#r######", "#.1....#", "########"]);
    const crate = k.crate("rau");
    k.sim.startChaos("shortage");
    expect(k.sim.chaos?.at).toBe(crate.id);
    expect(k.sim.soldOut(crate)).toBe(true);

    k.press(crate, "grab");
    expect(k.chef.held).toBeNull();
    const nope = k.seen.find((e) => e.type === "nope");
    expect(nope && "msg" in nope && nope.msg).toBe("Hết hàng rồi!");

    k.wait(CHAOS_INFO.shortage.duration);
    expect(k.sim.chaos).toBeNull();
    k.press(crate, "grab");
    expect(k.chef.held?.kind).toBe("ing");
  });

  it("chỉ một thùng hết; các thùng khác vẫn mở", () => {
    const k = kitchen(["#rtb####", "#.1....#", "########"]);
    k.sim.startChaos("shortage");
    const out = k.sim.stations.filter((s) => k.sim.soldOut(s));
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe("crate");
    const open = k.sim.stations.find((s) => s.kind === "crate" && !k.sim.soldOut(s))!;
    k.press(open, "grab");
    expect(k.chef.held?.kind).toBe("ing");
  });
});

describe("sự kiện: mất điện làm máy xay đứng im", () => {
  const MAP = ["#da#X#B#", "#.1....#", "#......#"];

  it("đang mất điện thì không bật máy được; có điện lại là bật được", () => {
    const k = kitchen(MAP);
    const blender = k.sim.stations.find((s) => s.ware === "blender")!;
    k.press(k.crate("dau"), "grab");
    k.press(blender, "grab");
    k.sim.startChaos("blackout");
    k.press(blender, "work");
    expect(blender.cookState).toBe("idle");
    expect(k.types()).toContain("nope");
    expect(k.types()).not.toContain("wareStart");

    k.wait(CHAOS_INFO.blackout.duration);
    expect(k.sim.chaos).toBeNull();
    k.press(blender, "work");
    expect(blender.cookState).toBe("cooking");
  });

  it("máy đang xay mà mất điện thì dừng giữa chừng, có điện lại xay tiếp phần còn lại", () => {
    const k = kitchen(MAP);
    const blender = k.sim.stations.find((s) => s.ware === "blender")!;
    k.press(k.crate("dau"), "grab");
    k.press(blender, "grab");
    k.press(blender, "work");
    k.wait(1.5);
    k.sim.startChaos("blackout");
    const frozen = blender.cook;
    expect(frozen).toBeGreaterThan(1);
    k.wait(CHAOS_INFO.blackout.duration - 0.5);
    expect(blender.cook).toBe(frozen);
    expect(blender.cookState).toBe("cooking");

    const rest = k.waitFor(() => blender.cookState === "done", 10);
    expect(rest).toBeCloseTo(0.5 + WARES.blender.cookTime - frozen, 0);
  });

  it("bếp lửa không dùng điện: mất điện vẫn nấu bình thường", () => {
    const k = kitchen(["#e##F###", "#.1....#", "#......#"]);
    const pan = k.sim.stations.find((s) => s.ware === "pan")!;
    k.sim.startChaos("blackout");
    k.press(k.crate("egg"), "grab");
    k.press(pan, "grab");
    expect(pan.cookState).toBe("cooking");
    const took = k.waitFor(() => pan.cookState === "done", 12);
    expect(took).toBeCloseTo(WARES.pan.cookTime, 0);
  });
});

// ------------------------------------------------------- màn cuối của mỗi vùng

describe("màn cuối của mỗi vùng đất", () => {
  const finales = LANDS.map((l) => LEVELS[landLevels(l.id).at(-1)!]);
  const NEW: ChaosId[] = ["dizzy", "pipe", "shortage"];
  const DIRS = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ];
  /** Trạm có ít nhất một ô sàn kề bên mà đầu bếp đi tới được từ chỗ xuất phát. */
  const reachable = (sim: Sim, s: Station) => {
    const c0 = Math.floor(sim.chefs[0].x);
    const r0 = Math.floor(sim.chefs[0].z);
    return DIRS.some(([dc, dr]) => sim.isFloor(s.c + dc, s.r + dr) && sim.findPath(c0, r0, s.c + dc, s.r + dr) !== null);
  };

  it("mười vùng, mười màn cuối: màn nào cũng có bếp biến đổi, các màn khác thì không", () => {
    expect(finales).toHaveLength(10);
    for (const f of finales) expect(kitchenTwists(f).length, f.id).toBeGreaterThanOrEqual(1);
    for (const l of LEVELS) if (!finales.includes(l)) expect(kitchenTwists(l), l.id).toEqual([]);
  });

  it("có đủ các kiểu biến đổi: băng chuyền, mâm xoay, ngập nước, đóng băng, sàn trơn", () => {
    const kinds = new Set<string>();
    for (const f of finales) {
      if (f.map.some((row) => [...row].some((ch) => ch in BELT_CHARS))) kinds.add("belt");
      if (f.twist?.kind === "carousel") kinds.add("carousel");
      if (f.twist?.kind === "zone") kinds.add(f.twist.effect);
    }
    expect([...kinds].sort()).toEqual(["belt", "carousel", "flood", "ice", "slick"]);
  });

  it("màn cuối nào cũng có sự kiện mới, cả ba sự kiện mới đều được dùng, và không màn nào lặp nguyên bộ của màn khác", () => {
    const used = new Set<ChaosId>();
    const sets = new Set<string>();
    for (const f of finales) {
      const pool = f.chaos!.pool;
      expect(new Set(pool).size, f.id).toBe(pool.length);
      expect(pool.some((id) => NEW.includes(id)), f.id).toBe(true);
      // Chuột trộm đồ và khách VIP là hai sự kiện màn cuối nào cũng phải có.
      expect(pool, f.id).toEqual(expect.arrayContaining(["thief", "vip"]));
      for (const id of pool) used.add(id);
      sets.add(`${JSON.stringify(f.twist ?? "belt")}|${[...pool].sort().join(",")}`);
    }
    for (const id of Object.keys(CHAOS_INFO) as ChaosId[]) expect(used.has(id), id).toBe(true);
    expect(sets.size).toBe(finales.length);
  });

  it("sự kiện gắn với trạm nào thì bếp có trạm đó; khoảng cách giữa hai sự kiện nằm trong 30 đến 60 giây", () => {
    for (const f of finales) {
      const sim = new Sim({ level: f, skins: ["cat"], seed: 1 });
      const pool = f.chaos!.pool;
      if (pool.includes("pipe")) expect(sim.stations.some((s) => s.kind === "sink"), f.id).toBe(true);
      if (pool.includes("blackout") && f.id === "dl-festival-hoa") expect(sim.stations.some((s) => s.ware === "blender")).toBe(true);
      // Tên trộm thường bỏ chạy sớm hơn nhiều so với thời hạn tối đa của nó nên không tính vào đây.
      const longest = Math.max(...pool.filter((id) => id !== "thief").map((id) => CHAOS_INFO[id].duration));
      const shortest = Math.min(...pool.map((id) => CHAOS_INFO[id].duration));
      expect(shortest + f.chaos!.every[0], f.id).toBeGreaterThanOrEqual(29);
      expect(longest + f.chaos!.every[1], f.id).toBeLessThanOrEqual(60);
    }
  });

  it("mâm xoay: ô nào của vòng cũng có trạm, xoay tới nấc nào thì mọi trạm vẫn tới được", () => {
    const spinning = finales.filter((f) => f.twist?.kind === "carousel");
    expect(spinning.length).toBeGreaterThanOrEqual(2);
    for (const f of spinning) {
      const tw = f.twist as Extract<LevelDef["twist"], { kind: "carousel" }>;
      const sim = new Sim({ level: f, skins: ["cat"], seed: 1 });
      const ids = tw.ring.map(([c, r]) => sim.tileAt(c, r));
      expect(new Set(ids).size, f.id).toBe(tw.ring.length);
      // Các trạm trên một mâm phải khác loại nhau thì xoay mới có nghĩa.
      const looks = new Set(ids.map((id) => `${sim.stations[id].kind}:${sim.stations[id].ware ?? sim.stations[id].ing ?? ""}`));
      expect(looks.size, f.id).toBeGreaterThanOrEqual(2);
      for (let n = 0; n <= tw.ring.length; n++) {
        sim.setSpin(n);
        for (const id of ids) expect(reachable(sim, sim.stations[id]), `${f.id} nấc ${n}`).toBe(true);
      }
    }
  });

  it("băng chuyền: ô nào cũng với tới được, và mỗi dây hoặc là vòng kín hoặc có điểm cuối trong bếp", () => {
    const belted = finales.filter((f) => f.map.some((row) => [...row].some((ch) => ch in BELT_CHARS)));
    expect(belted.length).toBeGreaterThanOrEqual(2);
    for (const f of belted) {
      const sim = new Sim({ level: f, skins: ["cat"], seed: 1 });
      const belts = sim.stations.filter((s) => s.kind === "belt");
      expect(belts.length, f.id).toBeGreaterThanOrEqual(4);
      for (const b of belts) {
        expect(reachable(sim, b), `${f.id}: băng chuyền (${b.c},${b.r})`).toBe(true);
        const [dc, dr] = DIRS[b.dir];
        const c = b.c + dc;
        const r = b.r + dr;
        expect(c >= 0 && c < sim.W && r >= 0 && r < sim.H, `${f.id}: băng chuyền (${b.c},${b.r}) chĩa ra ngoài`).toBe(true);
        // Cuối dây phải là một mặt bàn hoặc băng chuyền khác, không đổ thẳng xuống lối đi.
        expect(sim.isFloor(c, r), `${f.id}: băng chuyền (${b.c},${b.r}) đổ xuống sàn`).toBe(false);
      }
    }
  });

  it("mảng sàn ngập/đóng băng nằm gọn trong bếp và không phủ kín cả bếp", () => {
    for (const f of finales) {
      const tw = f.twist;
      if (tw?.kind !== "zone") continue;
      const W = f.map[0].length;
      const H = f.map.length;
      expect(tw.size[0], f.id).toBeLessThanOrEqual(W);
      expect(tw.size[1], f.id).toBeLessThanOrEqual(H);
      expect((tw.size[0] * tw.size[1]) / (W * H), f.id).toBeLessThan(0.35);
      expect(tw.every[0], f.id).toBeGreaterThanOrEqual(10);
    }
  });

  it("chạy thử trọn ca từng màn cuối với đủ rắc rối: không lỗi, sự kiện mới có xảy ra", () => {
    const seen = new Set<string>();
    for (const f of finales) {
      for (const seed of [2, 9]) {
        const sim = new Sim({ level: f, skins: ["cat", "frog"], seed });
        for (let i = 0; i < f.time * 60 + 120 && !sim.over; i++) {
          // Hai đầu bếp đi lòng vòng và bấm phím liên tục cho các luật mới va vào nhau.
          const a = i * 0.013 + seed;
          sim.step(DT, [
            { mx: Math.cos(a), mz: Math.sin(a * 1.3), grab: i % 37 === 0, work: i % 23 === 0, dash: i % 211 === 0 },
            { mx: Math.sin(a * 0.7), mz: Math.cos(a * 1.1), grab: i % 41 === 0, work: i % 29 === 0, dash: false },
          ]);
          for (const e of sim.events) seen.add(e.type === "chaosStart" ? `chaos:${e.id}` : e.type);
          sim.events.length = 0;
          for (const c of sim.chefs) expect(sim.isFloor(Math.floor(c.x), Math.floor(c.z)), `${f.id}: đầu bếp lọt khỏi sàn`).toBe(true);
        }
        expect(sim.over, f.id).toBe(true);
      }
    }
    for (const id of ["chaos:dizzy", "chaos:pipe", "chaos:shortage", "spin", "spinWarn", "zoneWarn", "zoneOn", "zoneOff"]) expect(seen.has(id), id).toBe(true);
  });
});
