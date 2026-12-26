/**
 * Ảnh chụp trạng thái trận đấu để gửi qua mạng.
 *
 * Mỗi snapshot là TOÀN BỘ phần trạng thái cần để vẽ (không phải phần chênh lệch), nên rớt một
 * tin hay vào lại giữa trận đều tự lành ở snapshot kế tiếp. Để gọn, mọi thứ được xếp thành mảng
 * số: tên nguyên liệu, món, trạng thái... đổi thành chỉ số trong các bảng bên dưới, số thực được
 * làm tròn. Một snapshot điển hình nặng khoảng nửa kilobyte JSON.
 *
 * Những gì tính lại được từ màn chơi (lưới ô, loại trạm, hướng trạm) thì không gửi: hai máy dựng
 * `Sim` từ cùng một màn nên đã có sẵn.
 */
import { CHAOS_INFO } from "../data/levels";
import { ING_IDS, WARE_IDS } from "../data/ingredients";
import { RECIPES } from "../data/recipes";
import type { Sim } from "../sim/world";
import type { ChaosId, Chef, CookState, IngState, Item, Portion, RecipeId, Station, TargetRef, ThiefState } from "../types";

const STATES: IngState[] = ["raw", "chopped", "cooked", "burnt"];
// Thứ tự là mã trên dây: chỉ thêm vào cuối, đừng chèn giữa.
const COOK_STATES: CookState[] = ["idle", "cooking", "done", "burnt", "flip", "side2"];
const THIEF_STATES: ThiefState[] = ["none", "in", "grab", "out"];
const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];
const CHAOS_IDS = Object.keys(CHAOS_INFO) as ChaosId[];

/**
 * Món đồ: [0, id, mã nguyên liệu, tiến độ thái] | [1, id, ...mã các phần trên đĩa] | [2, id, số đĩa bẩn]
 * | [3, id, loại nồi/chảo, trạng thái nấu, giây đã nấu, ...mã thứ trong nồi] (nồi/chảo đã nhấc khỏi bếp).
 */
export type ItemWire = number[];
/** [x, z, vx, vz, hướng, món đang cầm, lướt còn, hồi lướt, trạm đang làm, mục tiêu, gợi ý Lấy, gợi ý Làm, nhịp nảy]. */
export type ChefWire = [number, number, number, number, number, ItemWire | 0, number, number, number, number, string | 0, string | 0, number];
/** [id, món trên mặt bàn, trạng thái nấu, giây đã nấu, đĩa bẩn, tiến độ rửa, đĩa sạch, 1 nếu nồi đã bị nhấc đi, ...mã thứ trong nồi]. */
export type StationWire = [number, ItemWire | 0, number, number, number, number, number, number, ...number[]];
/** [món, x, z]. */
export type FloorWire = [ItemWire, number, number];
/** [món, x, z, vx, vz, đã bay, tầm bay, người ném]. */
export type ShotWire = [ItemWire, number, number, number, number, number, number, number];
/** [id, món, giây còn lại, tổng giây, vip]. */
export type OrderWire = [number, number, number, number, number];
/** [trạng thái, x, z, hướng, đã bị dọa, món đang ôm]. */
export type ThiefWire = [number, number, number, number, number, ItemWire | 0];

export interface Snapshot {
  /** Giây còn lại của màn. */
  t: number;
  /** Giây đã trôi qua. Khách dùng làm mốc thời gian để nội suy. */
  e: number;
  /** Doanh thu. */
  s: number;
  /** Chuỗi giao món. */
  c: number;
  /** 1 khi màn đã kết thúc. */
  o: number;
  /** Sự kiện hỗn loạn: [mã, giây còn lại, tổng giây, trạm dính vào (-1 nếu không có), tiến độ sửa ống]. */
  x: [number, number, number, number, number] | 0;
  /**
   * Bếp biến đổi, đọc theo kiểu của màn: mâm xoay là [số lần đã đổi chỗ, giây tới lần kế];
   * mảng sàn ngập/đóng băng là [1 nếu đã có tác dụng, c0, r0, c1, r1, giây còn lại]. Rỗng là không có gì.
   */
  tw: number[];
  /** Thống kê: đã giao, bị lỡ, tip, chuỗi dài nhất, đuổi trộm, số lần ném. */
  st: [number, number, number, number, number, number];
  ch: ChefWire[];
  /** Chỉ những trạm đang có gì đó. Trạm không có mặt trong danh sách nghĩa là đang trống. */
  sn: StationWire[];
  fl: FloorWire[];
  sh: ShotWire[];
  or: OrderWire[];
  th: ThiefWire | 0;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

const portionCode = (p: Portion) => ING_IDS.indexOf(p.ing) * 4 + STATES.indexOf(p.state);

function portionOf(code: number): Portion {
  const ing = Number.isInteger(code) && code >= 0 ? ING_IDS[code >> 2] : undefined;
  if (!ing) throw new Error(`mã nguyên liệu lạ: ${code}`);
  return { ing, state: STATES[code & 3] };
}

function encodeItem(it: Item): ItemWire {
  switch (it.kind) {
    case "ing":
      return [0, it.id, portionCode(it), r3(it.chop)];
    case "plate":
      return [1, it.id, ...it.contents.map(portionCode)];
    case "dirty":
      return [2, it.id, it.count];
    case "ware":
      return [3, it.id, WARE_IDS.indexOf(it.ware), COOK_STATES.indexOf(it.cookState), r2(it.cook), ...it.contents.map(portionCode)];
  }
}

function decodeItem(w: ItemWire): Item {
  if (!Array.isArray(w) || w.length < 2) throw new Error("món đồ sai dạng");
  const id = w[1];
  switch (w[0]) {
    case 0: {
      const p = portionOf(w[2]);
      return { id, kind: "ing", ing: p.ing, state: p.state, chop: Number(w[3]) || 0 };
    }
    case 1:
      return { id, kind: "plate", contents: w.slice(2).map(portionOf) };
    case 2:
      return { id, kind: "dirty", count: Number(w[2]) || 0 };
    case 3:
      return { id, kind: "ware", ware: pick(WARE_IDS, w[2], "nồi chảo"), cookState: pick(COOK_STATES, w[3], "trạng thái nấu"), cook: Number(w[4]) || 0, contents: w.slice(5).map(portionOf) };
    default:
      throw new Error(`loại món lạ: ${w[0]}`);
  }
}

const itemOrZero = (it: Item | null): ItemWire | 0 => (it ? encodeItem(it) : 0);
const itemOrNull = (w: ItemWire | 0): Item | null => (w ? decodeItem(w) : null);

/** Mục tiêu đang ngắm: 0 = không có, số dương = trạm (id + 1), số âm = món trên sàn (-id). */
/** Đích nhắm gói thành một số: 0 là không có, dương là trạm (id + 1), âm là món trên sàn (-id). */
export const encodeTarget = (t: TargetRef | null) => (!t ? 0 : t.type === "station" ? t.id + 1 : -t.id);
export const decodeTarget = (n: number): TargetRef | null => (n > 0 ? { type: "station", id: n - 1 } : n < 0 ? { type: "floor", id: -n } : null);

function encodeChef(c: Chef): ChefWire {
  return [
    r3(c.x),
    r3(c.z),
    r2(c.vx),
    r2(c.vz),
    r3(c.dir),
    itemOrZero(c.held),
    r2(Math.max(0, c.dashT)),
    r2(c.dashCd),
    c.workOn,
    encodeTarget(c.target),
    c.promptGrab ?? 0,
    c.promptWork ?? 0,
    c.pulse,
  ];
}

function stationBusy(s: Station) {
  return s.bare || s.item !== null || s.contents.length > 0 || s.cookState !== "idle" || s.cook > 0 || s.dirty > 0 || s.wash > 0 || s.clean > 0;
}

export function encodeSnapshot(sim: Sim): Snapshot {
  const th = sim.thief;
  const st = sim.stats;
  return {
    t: r2(sim.time),
    e: r3(sim.elapsed),
    s: sim.score,
    c: sim.combo,
    o: sim.over ? 1 : 0,
    x: sim.chaos ? [CHAOS_IDS.indexOf(sim.chaos.id), r2(sim.chaos.t), sim.chaos.total, sim.chaos.at, r3(sim.chaos.fix)] : 0,
    tw: encodeTwist(sim),
    st: [st.served, st.failed, st.tips, st.bestCombo, st.thiefScared, st.thrown],
    ch: sim.chefs.map(encodeChef),
    sn: sim.stations
      .filter(stationBusy)
      .map((s): StationWire => [s.id, itemOrZero(s.item), COOK_STATES.indexOf(s.cookState), r2(s.cook), s.dirty, r3(s.wash), s.clean, s.bare ? 1 : 0, ...s.contents.map(portionCode)]),
    fl: sim.floor.map((f): FloorWire => [encodeItem(f.item), r3(f.x), r3(f.z)]),
    sh: sim.shots.map((p): ShotWire => [encodeItem(p.item), r3(p.x), r3(p.z), r2(p.vx), r2(p.vz), r3(p.dist), p.range, p.by]),
    or: sim.orders.map((o): OrderWire => [o.id, RECIPE_IDS.indexOf(o.recipe), r2(o.t), r2(o.total), o.vip ? 1 : 0]),
    th: th.state === "none" ? 0 : [THIEF_STATES.indexOf(th.state), r3(th.x), r3(th.z), r3(th.dir), th.scared ? 1 : 0, itemOrZero(th.loot)],
  };
}

function encodeTwist(sim: Sim): number[] {
  const tw = sim.level.twist;
  if (tw?.kind === "carousel") return [sim.spin.n, r2(sim.spin.t)];
  const z = sim.zone;
  if (tw?.kind === "zone" && z) return [z.on ? 1 : 0, z.c0, z.r0, z.c1, z.r1, r2(z.t)];
  return [];
}

function pick<T>(list: T[], i: number, what: string): T {
  const v = list[i];
  if (v === undefined) throw new Error(`${what} lạ: ${i}`);
  return v;
}

/** Trạm mà một sự kiện dính vào: -1 là không có, còn lại phải là trạm có thật của màn. */
function stationRef(sim: Sim, id: number) {
  if (id === -1 || id === undefined) return -1;
  if (!sim.stations[id]) throw new Error(`trạm lạ: ${id}`);
  return id;
}

/**
 * Chép một snapshot lên `Sim` của máy khách. Sửa tại chỗ các đầu bếp và trạm có sẵn (phần hình
 * đang giữ tham chiếu tới chúng), còn sàn, đồ đang bay và đơn hàng thì thay bằng danh sách mới.
 * Ném lỗi nếu snapshot không khớp với màn đang chơi; người gọi bắt lỗi và bỏ qua tin đó.
 */
export function applySnapshot(sim: Sim, snap: Snapshot) {
  if (!Array.isArray(snap.ch) || snap.ch.length !== sim.chefs.length) throw new Error("snapshot khác số đầu bếp");
  if (!Array.isArray(snap.sn) || !Array.isArray(snap.fl) || !Array.isArray(snap.sh) || !Array.isArray(snap.or) || !Array.isArray(snap.tw)) throw new Error("snapshot thiếu trường");

  // Giải mã hết ra biến tạm trước, để snapshot hỏng giữa chừng không làm trạng thái dở dang.
  const chefs = snap.ch.map((w) => ({ w, held: itemOrNull(w[5]) }));
  const stations = snap.sn.map((w) => {
    const station = sim.stations[w[0]];
    if (!station) throw new Error(`trạm lạ: ${w[0]}`);
    return { station, w, item: itemOrNull(w[1]), cookState: pick(COOK_STATES, w[2], "trạng thái nấu"), contents: (w.slice(8) as number[]).map(portionOf) };
  });
  const floor = snap.fl.map((w) => {
    const item = decodeItem(w[0]);
    return { id: item.id, item, x: w[1], z: w[2] };
  });
  const shots = snap.sh.map((w) => ({ item: decodeItem(w[0]), x: w[1], z: w[2], vx: w[3], vz: w[4], dist: w[5], range: w[6], by: w[7] }));
  const orders = snap.or.map((w) => ({ id: w[0], recipe: pick(RECIPE_IDS, w[1], "món"), t: w[2], total: w[3], vip: w[4] === 1 }));
  const chaos = snap.x ? { id: pick(CHAOS_IDS, snap.x[0], "sự kiện"), t: snap.x[1], total: snap.x[2], at: stationRef(sim, snap.x[3]), fix: Number(snap.x[4]) || 0 } : null;
  const twist = sim.level.twist;
  const tw = snap.tw;
  if (!tw.every((v) => Number.isFinite(v))) throw new Error("bếp biến đổi sai dạng");
  const spinN = twist?.kind === "carousel" && tw.length >= 2 ? tw[0] : null;
  if (spinN !== null && (!Number.isInteger(spinN) || spinN < 0)) throw new Error(`mâm xoay lạ: ${spinN}`);
  const thief = snap.th ? { state: pick(THIEF_STATES, snap.th[0], "trạng thái trộm"), w: snap.th, loot: itemOrNull(snap.th[5]) } : null;

  sim.time = snap.t;
  sim.elapsed = snap.e;
  sim.score = snap.s;
  sim.combo = snap.c;
  sim.over = snap.o === 1;
  sim.chaos = chaos;
  if (spinN !== null) {
    if (spinN !== sim.spin.n) sim.setSpin(spinN);
    sim.spin.t = tw[1];
  }
  if (twist?.kind === "zone") {
    sim.zone = tw.length >= 6 ? { effect: twist.effect, on: tw[0] === 1, c0: tw[1], r0: tw[2], c1: tw[3], r1: tw[4], t: tw[5] } : null;
  }
  const [served, failed, tips, bestCombo, thiefScared, thrown] = snap.st;
  sim.stats = { served, failed, tips, bestCombo, thiefScared, thrown };

  chefs.forEach(({ w, held }, i) => {
    const c = sim.chefs[i];
    c.x = w[0];
    c.z = w[1];
    c.vx = w[2];
    c.vz = w[3];
    c.dir = w[4];
    c.held = held;
    c.dashT = w[6];
    c.dashCd = w[7];
    c.workOn = w[8];
    c.target = decodeTarget(w[9]);
    c.promptGrab = w[10] || null;
    c.promptWork = w[11] || null;
    c.pulse = w[12];
  });

  const busy = new Set<number>();
  for (const { station: s, w, item, cookState, contents } of stations) {
    busy.add(s.id);
    s.item = item;
    s.cookState = cookState;
    s.cook = w[3];
    s.dirty = w[4];
    s.wash = w[5];
    s.clean = w[6];
    s.bare = w[7] === 1;
    s.contents = contents;
  }
  for (const s of sim.stations) {
    if (busy.has(s.id)) continue;
    s.item = null;
    s.cookState = "idle";
    s.cook = 0;
    s.dirty = 0;
    s.wash = 0;
    s.clean = 0;
    s.bare = false;
    if (s.contents.length) s.contents = [];
  }

  sim.floor = floor;
  sim.shots = shots;
  sim.orders = orders;

  const th = sim.thief;
  if (thief) {
    th.state = thief.state;
    th.x = thief.w[1];
    th.z = thief.w[2];
    th.dir = thief.w[3];
    th.scared = thief.w[4] === 1;
    th.loot = thief.loot;
  } else {
    th.state = "none";
    th.loot = null;
    th.scared = false;
  }
  th.path = [];
}
