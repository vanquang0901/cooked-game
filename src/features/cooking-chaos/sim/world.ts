import { BELT_CHARS, CHAOS_INFO, CRATE_CHARS, STATION_CHARS } from "../data/levels";
import { INGS, PREPS, WARES, canPrep, isPrepKind, wareAccepts } from "../data/ingredients";
import { RECIPES, canPlate, matchRecipe } from "../data/recipes";
import type {
  ChaosId,
  ChaosState,
  Chef,
  ChefInput,
  CookState,
  FloorItem,
  IngId,
  IngState,
  Item,
  LevelDef,
  Order,
  Portion,
  Projectile,
  RecipeId,
  SimEvent,
  SimStats,
  Station,
  TargetRef,
  Thief,
  Twist,
  WareItem,
  WareKind,
  Zone,
} from "../types";

const THROW_LABEL = "Ném";

export const TILE_FLOOR = -1;
export const TILE_VOID = -2;

const CHEF_RADIUS = 0.3;
const CHEF_SPEED = 4.3;
const DASH_SPEED = 10.5;
const DASH_TIME = 0.17;
const DASH_COOLDOWN = 0.55;
const THROW_SPEED = 11;
const THROW_RANGE = 4.6;
/** Đích do người chơi chỉ định (`ChefInput.aim`) được xa hơn tầm với thường ngần này ô. */
const AIM_SLACK = 0.5;
const WASH_TIME = 1.9;
const PLATE_RETURN_DELAY = 6.5;
const EXPIRE_PENALTY = 6;
const THIEF_BONUS = 5;
/** Băng chuyền đẩy món đồ đi một ô sau ngần này giây. */
const BELT_STEP = 1.5;
/** Mâm xoay và mảng sàn ngập/đóng băng đều báo trước ngần này giây. */
const SPIN_WARN = 2.5;
const ZONE_WARN = 2.5;
/** Lội nước: đi và lướt đều chậm lại. */
const WET_SPEED = 0.55;
const WET_DASH = 0.6;
/** Vũng nước quanh ống vỡ: bán kính lúc đầu, tốc độ loang (ô/giây) và bán kính tối đa. */
const LEAK_START = 0.9;
const LEAK_GROW = 0.14;
const LEAK_MAX = 2.7;
/** Số giây đứng sửa ống nước, và tiền thưởng cho người sửa. */
const FIX_TIME = 2.2;
const PIPE_BONUS = 4;
/** Ô kề theo hướng 0 = nam, 1 = đông, 2 = bắc, 3 = tây. */
const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];

interface Action {
  label: string;
  run: () => void;
}

/** Thứ đang đựng đồ nấu: một cái bếp còn nồi, hoặc cái nồi/chảo đã được nhấc ra khỏi bếp. */
interface Vessel {
  ware: WareKind | null;
  contents: Portion[];
  cook: number;
  cookState: CookState;
}

type PlateItem = Extract<Item, { kind: "plate" }>;

/** PRNG nhỏ, có seed, để một trận có thể tái hiện y hệt trong test. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerpAngle(a: number, b: number, t: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

const portionOf = (it: Extract<Item, { kind: "ing" }>): Portion => ({ ing: it.ing, state: it.state });

export interface SimOptions {
  level: LevelDef;
  skins: string[];
  seed?: number;
}

export class Sim {
  readonly level: LevelDef;
  readonly W: number;
  readonly H: number;
  readonly grid: Int16Array;
  readonly stations: Station[] = [];
  readonly chefs: Chef[] = [];
  floor: FloorItem[] = [];
  shots: Projectile[] = [];
  orders: Order[] = [];
  /** Đồng hồ đếm ngược của những chiếc đĩa đang được khách dùng. */
  returns: number[] = [];
  time: number;
  elapsed = 0;
  score = 0;
  combo = 0;
  chaos: ChaosState | null = null;
  chaosNext: number;
  /** Mâm xoay: số lần đã đổi chỗ và số giây tới lần kế. */
  spin = { n: 0, t: Infinity };
  /** Mảng sàn đang ngập hoặc đóng băng (kể cả lúc mới báo trước). */
  zone: Zone | null = null;
  thief: Thief = { state: "none", x: 0, z: 0, dir: 0, path: [], loot: null, target: -1, t: 0, scared: false };
  events: SimEvent[] = [];
  stats: SimStats = { served: 0, failed: 0, tips: 0, bestCombo: 0, thiefScared: 0, thrown: 0 };
  over = false;

  private rng: () => number;
  private nextId = 1;
  private orderTimer = 1.2;
  private lastRecipe: RecipeId | null = null;
  private lastChaos: ChaosId | null = null;
  private thiefEntry = { c: 0, r: 0 };
  private thiefRetargeted = false;
  private promptTick = 0;
  private belts: Station[] = [];
  private beltT = 0;
  /** Các trạm nằm trên mâm xoay, theo thứ tự ô lúc đầu màn. */
  private ringIds: number[] = [];
  private zoneNext = Infinity;

  constructor(opts: SimOptions) {
    this.level = opts.level;
    this.rng = mulberry32(opts.seed ?? 12345);
    this.time = opts.level.time;
    this.chaosNext = opts.level.chaos?.first ?? Infinity;
    const map = opts.level.map;
    this.H = map.length;
    this.W = map[0].length;
    this.grid = new Int16Array(this.W * this.H).fill(TILE_VOID);
    const spawns: { x: number; z: number }[] = [];

    for (let r = 0; r < this.H; r++) {
      for (let c = 0; c < this.W; c++) {
        const ch = map[r][c] ?? " ";
        if (ch === " ") continue;
        if (ch === "." || ch === "1" || ch === "2") {
          this.grid[r * this.W + c] = TILE_FLOOR;
          if (ch !== ".") spawns[Number(ch) - 1] = { x: c + 0.5, z: r + 0.5 };
          continue;
        }
        const crate = CRATE_CHARS[ch];
        const belt = BELT_CHARS[ch];
        const def = crate ? { kind: "crate" as const, ware: undefined } : belt !== undefined ? { kind: "belt" as const, ware: undefined } : STATION_CHARS[ch];
        if (!def) throw new Error(`Ký tự bản đồ không hợp lệ: "${ch}"`);
        const s: Station = {
          id: this.stations.length,
          kind: def.kind,
          c,
          r,
          face: 0,
          dir: belt ?? -1,
          item: null,
          ing: crate ?? null,
          ware: def.ware ?? null,
          bare: false,
          contents: [],
          cook: 0,
          cookState: "idle",
          dirty: 0,
          wash: 0,
          clean: 0,
        };
        this.grid[r * this.W + c] = s.id;
        this.stations.push(s);
      }
    }

    for (const s of this.stations) s.face = this.faceAt(s.c, s.r);
    this.belts = this.stations.filter((s) => s.kind === "belt");

    const twist = opts.level.twist;
    if (twist?.kind === "carousel") {
      this.ringIds = twist.ring.map(([c, r]) => {
        const id = this.tileAt(c, r);
        if (id < 0) throw new Error(`Mâm xoay: ô (${c}, ${r}) không có trạm nào`);
        return id;
      });
      this.spin.t = twist.every;
    }
    if (twist?.kind === "zone") this.zoneNext = twist.every[0];

    const racks = this.stations.filter((s) => s.kind === "rack");
    if (racks.length) racks[0].clean = opts.level.plates;

    opts.skins.forEach((skin, i) => {
      const sp = spawns[i] ?? spawns[0] ?? { x: 1.5, z: 1.5 };
      this.chefs.push({
        id: i,
        skin,
        x: sp.x,
        z: sp.z,
        vx: 0,
        vz: 0,
        dir: 0,
        held: null,
        dashT: 0,
        dashCd: 0,
        workOn: -1,
        workBeat: 0,
        target: null,
        promptGrab: null,
        promptWork: null,
        pulse: 0,
      });
    });
  }

  // ---------------------------------------------------------------- tiện ích

  tileAt(c: number, r: number): number {
    if (c < 0 || r < 0 || c >= this.W || r >= this.H) return TILE_VOID;
    return this.grid[r * this.W + c];
  }

  isFloor(c: number, r: number) {
    return this.tileAt(c, r) === TILE_FLOOR;
  }

  private isFloorAt(x: number, z: number) {
    return this.isFloor(Math.floor(x), Math.floor(z));
  }

  /** Mặt trước của một trạm đặt ở ô (c, r) quay về ô sàn kề bên: ưu tiên nam, đông, tây, bắc. */
  private faceAt(c: number, r: number) {
    for (const face of [0, 1, 3, 2]) {
      const [dc, dr] = DIRS[face];
      if (this.isFloor(c + dc, r + dr)) return face;
    }
    return 0;
  }

  private rand(min: number, max: number) {
    return min + (max - min) * this.rng();
  }

  private emit(e: SimEvent) {
    this.events.push(e);
  }

  private newIng(ing: IngId, state: IngState = "raw"): Item {
    return { id: this.nextId++, kind: "ing", ing, state, chop: 0 };
  }

  private newPlate(contents: Portion[] = []): Item {
    return { id: this.nextId++, kind: "plate", contents };
  }

  get mods() {
    const id = this.chaos?.id;
    return {
      orderMul: id === "rush" ? 2.4 : 1,
      tipMul: id === "rush" ? 2 : 1,
      cookMul: id === "bigfire" ? 2.2 : 1,
      slippery: id === "slippery",
      blackout: id === "blackout",
      dizzy: id === "dizzy",
    };
  }

  /** Vũng nước quanh bồn rửa đang vỡ ống: tâm và bán kính, loang dần theo thời gian. */
  get leak() {
    const ch = this.chaos;
    if (ch?.id !== "pipe" || ch.at < 0) return null;
    const s = this.stations[ch.at];
    return { x: s.c + 0.5, z: s.r + 0.5, r: Math.min(LEAK_MAX, LEAK_START + (ch.total - ch.t) * LEAK_GROW) };
  }

  /** Mặt sàn dưới chân: "wet" là đang lội nước (đi chậm), "ice" là băng (trượt dài), "slick" là sàn ướt mưa (trượt nhẹ), null là sàn thường. */
  groundAt(x: number, z: number): "wet" | "ice" | "slick" | null {
    const zn = this.zone;
    if (zn?.on) {
      const c = Math.floor(x);
      const r = Math.floor(z);
      if (c >= zn.c0 && c <= zn.c1 && r >= zn.r0 && r <= zn.r1) return zn.effect === "flood" ? "wet" : zn.effect;
    }
    const leak = this.leak;
    if (leak && Math.hypot(x - leak.x, z - leak.z) <= leak.r) return "wet";
    return null;
  }

  /** Thùng nguyên liệu này có đang hết hàng không. */
  soldOut(s: Station) {
    return this.chaos?.id === "shortage" && this.chaos.at === s.id;
  }

  /** Số sao đạt được với điểm hiện tại. Chơi đôi cần nhiều điểm hơn. */
  starsFor(score: number) {
    const k = this.chefs.length > 1 ? 1.4 : 1;
    return this.level.stars.filter((s) => score >= Math.round(s * k)).length;
  }

  starThresholds(): [number, number, number] {
    const k = this.chefs.length > 1 ? 1.4 : 1;
    const [a, b, c] = this.level.stars;
    return [Math.round(a * k), Math.round(b * k), Math.round(c * k)];
  }

  /** Thống kê đĩa cho HUD, đếm từ chính trạng thái game. */
  plateCounts() {
    let clean = 0;
    let dirty = 0;
    let washing = 0;
    for (const s of this.stations) {
      clean += s.clean;
      if (s.kind === "sink") {
        dirty += s.dirty;
        if (s.dirty > 0 && this.chefs.some((c) => c.workOn === s.id)) washing = 1;
      }
      if (s.item?.kind === "dirty") dirty += s.item.count;
    }
    for (const c of this.chefs) if (c.held?.kind === "dirty") dirty += c.held.count;
    for (const f of this.floor) if (f.item.kind === "dirty") dirty += f.item.count;
    return { clean, dirty: dirty - washing, washing, total: this.level.plates };
  }

  // -------------------------------------------------------------- vòng lặp

  step(dt: number, inputs: ChefInput[]) {
    if (this.over) return;
    this.elapsed += dt;
    const before = Math.ceil(this.time);
    this.time = Math.max(0, this.time - dt);
    const after = Math.ceil(this.time);
    if (after !== before && after <= 10 && after > 0) this.emit({ type: "tick", left: after });

    this.stepChaos(dt);
    this.stepTwist(dt);
    this.stepBelts(dt);
    this.stepOrders(dt);
    this.stepReturns(dt);
    for (const chef of this.chefs) this.stepChef(chef, inputs[chef.id], dt);
    this.separateChefs();
    this.stepStoves(dt);
    this.stepShots(dt);
    this.stepThief(dt);

    if (--this.promptTick <= 0) {
      this.promptTick = 4;
      for (const chef of this.chefs) {
        // Gợi ý chỉ hiện khi đang đứng trước một thứ thao tác được. Thả xuống sàn và ném
        // vẫn dùng được bất cứ lúc nào, nhưng không cần nhắc suốt lúc bưng đồ đi lại.
        if (!chef.target) {
          chef.promptGrab = null;
          chef.promptWork = null;
          continue;
        }
        chef.promptGrab = this.resolveGrab(chef)?.label ?? null;
        const work = chef.workOn >= 0 ? null : (this.resolveWork(chef)?.label ?? null);
        chef.promptWork = work === THROW_LABEL ? null : work;
      }
    }

    if (this.time <= 0) {
      this.over = true;
      this.emit({ type: "end" });
    }
  }

  // ------------------------------------------------------------ đầu bếp

  /**
   * Phần di chuyển của một đầu bếp trong một bước: vận tốc, lướt, va chạm với bếp, rồi chọn
   * thứ đang đứng trước mặt. Tách riêng khỏi phần thao tác để máy khách khi chơi online tự
   * dự đoán được bước đi của chính mình, không phải chờ chủ phòng trả lời.
   */
  moveChef(chef: Chef, input: ChefInput | undefined, dt: number) {
    let mx = input?.mx ?? 0;
    let mz = input?.mz ?? 0;
    // Chóng mặt: muốn đi đằng này thì chân lại bước đằng kia.
    if (this.mods.dizzy) {
      mx = -mx;
      mz = -mz;
    }
    const ground = this.groundAt(chef.x, chef.z);
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const moving = len > 0.15;
    if (chef.workOn >= 0 && moving) chef.workOn = -1;

    chef.dashCd = Math.max(0, chef.dashCd - dt);
    if (input?.dash && chef.dashCd <= 0 && chef.workOn < 0) {
      if (moving) chef.dir = Math.atan2(mx, mz);
      chef.dashT = DASH_TIME;
      chef.dashCd = DASH_COOLDOWN;
      this.emit({ type: "dash", chef: chef.id });
    }

    if (chef.dashT > 0) {
      chef.dashT -= dt;
      const dash = DASH_SPEED * (ground === "wet" ? WET_DASH : 1);
      chef.vx = Math.sin(chef.dir) * dash;
      chef.vz = Math.cos(chef.dir) * dash;
    } else {
      // Sàn trơn hoặc băng: vận tốc đổi hướng chậm, nhân vật trượt đi một đoạn.
      const response = this.mods.slippery || ground === "ice" ? 2.0 : ground === "slick" ? 3.4 : 16;
      const speed = CHEF_SPEED * (ground === "wet" ? WET_SPEED : 1);
      const a = 1 - Math.exp(-response * dt);
      chef.vx += (mx * speed - chef.vx) * a;
      chef.vz += (mz * speed - chef.vz) * a;
      if (moving) chef.dir = lerpAngle(chef.dir, Math.atan2(mx, mz), 1 - Math.exp(-18 * dt));
    }

    if (chef.workOn >= 0) {
      chef.vx = 0;
      chef.vz = 0;
    }

    const px = chef.x;
    const pz = chef.z;
    chef.x += chef.vx * dt;
    chef.z += chef.vz * dt;
    this.collide(chef, px, pz);
    chef.target = this.pickTarget(chef);
  }

  private stepChef(chef: Chef, input: ChefInput | undefined, dt: number) {
    this.moveChef(chef, input, dt);
    let grab = input?.grab ?? false;
    let work = input?.work ?? false;
    // Thứ người chơi nhắm không còn trong tầm tay: bỏ cú bấm, còn hơn làm một việc họ không định làm
    // (ném mất nguyên liệu, đặt đồ xuống sàn).
    if (input && input.aim !== undefined && (grab || work) && !this.takeAim(chef, input.aim)) grab = work = false;
    if (grab) {
      const act = this.resolveGrab(chef);
      if (act) act.run();
      else {
        const t = chef.target;
        const out = t?.type === "station" && this.soldOut(this.stations[t.id]);
        this.emit(out ? { type: "nope", chef: chef.id, msg: "Hết hàng rồi!" } : { type: "nope", chef: chef.id });
      }
    }
    if (work) {
      const act = this.resolveWork(chef);
      if (act) act.run();
    }
    this.stepWork(chef, dt);
  }

  /**
   * Người chơi bấm theo thứ họ thấy trên màn hình của mình, có thể lệch đôi chút so với ở đây.
   * Nếu thứ đó vẫn trong tầm tay thì quay đầu bếp về phía nó và nhắm vào nó, để kết quả khớp với
   * gợi ý họ nhìn thấy. Trả về false nếu nó không còn đó hoặc đã ngoài tầm tay.
   */
  private takeAim(chef: Chef, aim: TargetRef | null) {
    if (!aim) {
      chef.target = null;
      return true;
    }
    let x: number;
    let z: number;
    let reach: number;
    if (aim.type === "station") {
      const s = this.stations[aim.id];
      if (!s) return false;
      x = s.c + 0.5;
      z = s.r + 0.5;
      reach = 1.25 + AIM_SLACK;
    } else {
      const f = this.floor.find((it) => it.id === aim.id);
      if (!f) return false;
      x = f.x;
      z = f.z;
      reach = 0.95 + AIM_SLACK;
    }
    const dx = x - chef.x;
    const dz = z - chef.z;
    const d = Math.hypot(dx, dz);
    if (d > reach) return false;
    if (d > 0.3) chef.dir = Math.atan2(dx, dz);
    chef.target = aim;
    return true;
  }

  private collide(chef: Chef, px: number, pz: number) {
    const R = CHEF_RADIUS;
    for (let iter = 0; iter < 2; iter++) {
      const c0 = Math.floor(chef.x);
      const r0 = Math.floor(chef.z);
      if (!this.isFloor(c0, r0)) {
        // Tâm lọt vào ô đặc (hiếm khi xảy ra): quay về vị trí trước đó.
        chef.x = px;
        chef.z = pz;
        chef.vx = 0;
        chef.vz = 0;
        return;
      }
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const c = c0 + dc;
          const r = r0 + dr;
          if (this.isFloor(c, r)) continue;
          const nx = Math.max(c, Math.min(chef.x, c + 1));
          const nz = Math.max(r, Math.min(chef.z, r + 1));
          const dx = chef.x - nx;
          const dz = chef.z - nz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= R * R || d2 < 1e-9) continue;
          const d = Math.sqrt(d2);
          chef.x += (dx / d) * (R - d);
          chef.z += (dz / d) * (R - d);
          const vn = chef.vx * (dx / d) + chef.vz * (dz / d);
          if (vn < 0) {
            chef.vx -= vn * (dx / d);
            chef.vz -= vn * (dz / d);
          }
        }
      }
    }
  }

  /** Đẩy hai đầu bếp đang chồng lên nhau ra xa, mỗi người một nửa. */
  separateChefs() {
    for (let i = 0; i < this.chefs.length; i++) {
      for (let j = i + 1; j < this.chefs.length; j++) {
        const a = this.chefs[i];
        const b = this.chefs[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = CHEF_RADIUS * 2;
        if (d >= min || d < 1e-6) continue;
        const push = (min - d) / 2;
        const ax = a.x;
        const az = a.z;
        const bx = b.x;
        const bz = b.z;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
        this.collide(a, ax, az);
        this.collide(b, bx, bz);
      }
    }
  }

  /**
   * Cho một đầu bếp nghỉ tay (người điều khiển đã rời trận): ngừng việc đang làm và thả món
   * đang cầm xuống sàn để người còn lại nhặt được.
   */
  benchChef(id: number) {
    const chef = this.chefs[id];
    if (!chef) return;
    chef.workOn = -1;
    chef.vx = 0;
    chef.vz = 0;
    chef.dashT = 0;
    if (chef.held) {
      this.land(chef.held, chef.x, chef.z);
      chef.held = null;
      chef.pulse++;
    }
  }

  private pickTarget(chef: Chef): TargetRef | null {
    const fx = Math.sin(chef.dir);
    const fz = Math.cos(chef.dir);
    let best: TargetRef | null = null;
    let bestScore = -Infinity;
    const cur = chef.target;
    const c0 = Math.floor(chef.x);
    const r0 = Math.floor(chef.z);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const id = this.tileAt(c0 + dc, r0 + dr);
        if (id < 0) continue;
        const sx = c0 + dc + 0.5 - chef.x;
        const sz = r0 + dr + 0.5 - chef.z;
        const d = Math.hypot(sx, sz);
        if (d > 1.25) continue;
        const dot = (sx * fx + sz * fz) / d;
        if (dot < 0.45) continue;
        let score = dot * 1.2 - d * 0.9;
        // Giữ mục tiêu cũ một chút để không nhấp nháy khi đứng giữa hai ô.
        if (cur?.type === "station" && cur.id === id) score += 0.08;
        if (score > bestScore) {
          bestScore = score;
          best = { type: "station", id };
        }
      }
    }
    for (const f of this.floor) {
      const dx = f.x - chef.x;
      const dz = f.z - chef.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.95) continue;
      const dot = d < 0.3 ? 1 : (dx * fx + dz * fz) / d;
      if (dot < 0.2) continue;
      let score = dot * 1.2 - d * 0.9 + 0.1;
      if (cur?.type === "floor" && cur.id === f.id) score += 0.08;
      if (score > bestScore) {
        bestScore = score;
        best = { type: "floor", id: f.id };
      }
    }
    return best;
  }

  // ------------------------------------------------------------ tương tác

  private took(chef: Chef) {
    chef.pulse++;
    this.emit({ type: "pickup", chef: chef.id });
  }

  private put(chef: Chef) {
    chef.pulse++;
    this.emit({ type: "place", chef: chef.id });
  }

  private resetStove(v: Vessel) {
    v.contents = [];
    v.cook = 0;
    v.cookState = "idle";
  }

  private canAddToWare(v: Vessel, p: Portion) {
    if (!v.ware || v.cookState === "burnt") return false;
    const ware = WARES[v.ware];
    if (v.contents.length >= ware.cap) return false;
    if (v.contents.some((q) => q.ing === p.ing)) return false;
    // Máy xay đang chạy thì nắp đóng, không cho thêm.
    if (ware.drive === "press" && v.cookState === "cooking") return false;
    return wareAccepts(v.ware, p);
  }

  /** Bếp nhận được nguyên liệu này không. Bếp đã bị nhấc nồi đi thì không nhận gì cả. */
  private stoveTakes(s: Station, p: Portion) {
    return s.kind === "stove" && !s.bare && this.canAddToWare(s, p);
  }

  /** `station`: id của bếp nếu nồi đang nằm trên bếp, để phần hiển thị nảy đồ trong nồi. */
  private addToWare(v: Vessel, p: Portion, station = -1) {
    const n = v.contents.length;
    const ware = WARES[v.ware!];
    // Thêm nguyên liệu vào nồi đang nấu thì phải nấu bù phần mới.
    v.cook = n === 0 ? 0 : Math.min(v.cook, ware.cookTime) * (n / (n + 1));
    v.contents.push(p);
    // Máy xay chờ bấm nút, lò than chờ người quạt; các bếp còn lại tự nấu ngay.
    v.cookState = ware.drive === "auto" ? "cooking" : "idle";
    if (station >= 0) this.emit({ type: "addWare", station });
  }

  /** Nhấc nồi/chảo khỏi bếp: đồ đang nấu và tiến độ đi theo cái nồi, bếp thành trơ trọi. */
  private liftWare(s: Station): WareItem {
    const it: WareItem = { id: this.nextId++, kind: "ware", ware: s.ware!, contents: s.contents, cook: s.cook, cookState: s.cookState };
    s.bare = true;
    this.resetStove(s);
    return it;
  }

  /** Đặt nồi/chảo trở lại bếp: nấu tiếp từ đúng chỗ đang dở. */
  private seatWare(s: Station, it: WareItem) {
    s.bare = false;
    s.contents = it.contents;
    s.cook = it.contents.length ? it.cook : 0;
    s.cookState = it.contents.length ? it.cookState : "idle";
  }

  /** Đồ trong nồi đã chín và cái đĩa này nhận được trọn mẻ đó. */
  private canPour(v: Vessel, plate: PlateItem) {
    return v.cookState === "done" && v.contents.length > 0 && canPlate(this.level.recipes, plate.contents, v.contents);
  }

  private pour(v: Vessel, plate: PlateItem, chef: Chef) {
    plate.contents.push(...v.contents);
    this.resetStove(v);
    chef.pulse++;
    this.emit({ type: "plateUp", chef: chef.id });
  }

  /** Hành động của phím Lấy/Đặt với mục tiêu hiện tại, hoặc null nếu không làm được gì. */
  private resolveGrab(chef: Chef): Action | null {
    const held = chef.held;
    const t = chef.target;
    const menu = this.level.recipes;

    if (!t) {
      if (!held) return null;
      const px = chef.x + Math.sin(chef.dir) * 0.55;
      const pz = chef.z + Math.cos(chef.dir) * 0.55;
      if (!this.isFloorAt(px, pz)) return null;
      return {
        label: "Đặt xuống sàn",
        run: () => {
          this.floor.push({ id: held.id, item: held, x: px, z: pz });
          chef.held = null;
          this.put(chef);
        },
      };
    }

    if (t.type === "floor") {
      const f = this.floor.find((x) => x.id === t.id);
      if (!f) return null;
      const remove = () => {
        this.floor = this.floor.filter((x) => x !== f);
      };
      if (!held) {
        return {
          label: "Nhặt",
          run: () => {
            remove();
            chef.held = f.item;
            this.took(chef);
          },
        };
      }
      const fi = f.item;
      if (held.kind === "plate" && fi.kind === "ing" && canPlate(menu, held.contents, [portionOf(fi)])) {
        return {
          label: "Thêm vào đĩa",
          run: () => {
            remove();
            held.contents.push(portionOf(fi));
            this.took(chef);
          },
        };
      }
      if (held.kind === "dirty" && fi.kind === "dirty") {
        return {
          label: "Nhặt",
          run: () => {
            remove();
            held.count += fi.count;
            this.took(chef);
          },
        };
      }
      if (held.kind === "ware" && fi.kind === "plate" && this.canPour(held, fi)) {
        return { label: "Đổ ra đĩa", run: () => this.pour(held, fi, chef) };
      }
      if (held.kind === "plate" && fi.kind === "ware" && this.canPour(fi, held)) {
        return { label: "Múc ra đĩa", run: () => this.pour(fi, held, chef) };
      }
      return null;
    }

    const s = this.stations[t.id];
    switch (s.kind) {
      case "crate": {
        const ing = s.ing!;
        const out = this.soldOut(s);
        if (!held) {
          if (out) return null;
          return {
            label: `Lấy ${INGS[ing].name.toLowerCase()}`,
            run: () => {
              chef.held = this.newIng(ing);
              this.took(chef);
            },
          };
        }
        if (held.kind === "ing" && held.ing === ing && held.state === "raw" && held.chop === 0) {
          return {
            label: "Trả lại",
            run: () => {
              chef.held = null;
              this.put(chef);
            },
          };
        }
        if (!out && held.kind === "plate" && canPlate(menu, held.contents, [{ ing, state: "raw" }])) {
          return {
            label: "Thêm vào đĩa",
            run: () => {
              held.contents.push({ ing, state: "raw" });
              this.took(chef);
            },
          };
        }
        return null;
      }

      case "counter":
      case "belt":
      case "board":
      case "grinder":
      case "mortar": {
        const it = s.item;
        if (!held) {
          if (!it) return null;
          return {
            label: it.kind === "ware" ? `Nhấc ${WARES[it.ware].name}` : "Lấy",
            run: () => {
              s.item = null;
              chef.held = it;
              this.took(chef);
            },
          };
        }
        if (!it) {
          // Nồi chảo chỉ kê được lên bàn trống, không kê lên thớt hay cối.
          if (held.kind === "ware" && s.kind !== "counter") return null;
          return {
            label: "Đặt",
            run: () => {
              s.item = held;
              chef.held = null;
              this.put(chef);
            },
          };
        }
        if (held.kind === "plate" && it.kind === "ing" && canPlate(menu, held.contents, [portionOf(it)])) {
          return {
            label: "Thêm vào đĩa",
            run: () => {
              held.contents.push(portionOf(it));
              s.item = null;
              this.took(chef);
            },
          };
        }
        if (held.kind === "ing" && it.kind === "plate" && canPlate(menu, it.contents, [portionOf(held)])) {
          return {
            label: "Xếp lên đĩa",
            run: () => {
              it.contents.push(portionOf(held));
              chef.held = null;
              this.put(chef);
            },
          };
        }
        if (held.kind === "dirty" && it.kind === "dirty") {
          return {
            label: "Đặt",
            run: () => {
              it.count += held.count;
              chef.held = null;
              this.put(chef);
            },
          };
        }
        // Nồi/chảo đã rời bếp: đổ ra đĩa, múc bằng đĩa, hoặc bỏ thêm nguyên liệu (chưa nấu tiếp cho tới khi lên bếp lại).
        if (held.kind === "ware" && it.kind === "plate" && this.canPour(held, it)) {
          return { label: "Đổ ra đĩa", run: () => this.pour(held, it, chef) };
        }
        if (held.kind === "plate" && it.kind === "ware" && this.canPour(it, held)) {
          return { label: "Múc ra đĩa", run: () => this.pour(it, held, chef) };
        }
        if (held.kind === "ing" && it.kind === "ware" && this.canAddToWare(it, portionOf(held))) {
          return {
            label: `Cho vào ${WARES[it.ware].name}`,
            run: () => {
              this.addToWare(it, portionOf(held));
              chef.held = null;
              this.put(chef);
            },
          };
        }
        if (held.kind === "ware" && it.kind === "ing" && this.canAddToWare(held, portionOf(it))) {
          return {
            label: `Cho vào ${WARES[held.ware].name}`,
            run: () => {
              this.addToWare(held, portionOf(it));
              s.item = null;
              this.took(chef);
            },
          };
        }
        return null;
      }

      case "stove": {
        const ware = WARES[s.ware!];
        if (s.bare) {
          // Bếp trơ trọi chỉ nhận lại đúng loại nồi/chảo của nó.
          if (held?.kind !== "ware" || held.ware !== s.ware) return null;
          return {
            label: `Đặt ${ware.name} lên bếp`,
            run: () => {
              this.seatWare(s, held);
              chef.held = null;
              this.put(chef);
            },
          };
        }
        if (held?.kind === "ing") {
          const p = portionOf(held);
          if (!this.canAddToWare(s, p)) return null;
          return {
            label: `Cho vào ${ware.name}`,
            run: () => {
              this.addToWare(s, p, s.id);
              chef.held = null;
              chef.pulse++;
            },
          };
        }
        if (held?.kind === "plate") {
          if (s.cookState !== "done" || !canPlate(menu, held.contents, s.contents)) return null;
          return {
            label: "Múc ra đĩa",
            run: () => {
              held.contents.push(...s.contents);
              this.resetStove(s);
              chef.pulse++;
              this.emit({ type: "plateUp", chef: chef.id });
            },
          };
        }
        if (!held && s.contents.length > 0) {
          if (s.cookState === "burnt") {
            return {
              label: "Dọn đồ cháy",
              run: () => {
                chef.held = this.newIng(s.contents[0].ing, "burnt");
                this.resetStove(s);
                this.took(chef);
              },
            };
          }
          if (ware.portable) {
            // Nồi, chảo: tay không thì nhấc cả cái đi. Muốn lấy riêng đồ chín thì cầm đĩa tới múc.
            return {
              label: `Nhấc ${ware.name}`,
              run: () => {
                chef.held = this.liftWare(s);
                this.took(chef);
              },
            };
          }
          return {
            label: "Lấy ra",
            run: () => {
              const p = s.contents.pop()!;
              chef.held = this.newIng(p.ing, p.state);
              if (s.contents.length === 0) this.resetStove(s);
              this.took(chef);
            },
          };
        }
        return null;
      }

      case "rack": {
        if (!held && s.clean > 0) {
          return {
            label: "Lấy đĩa",
            run: () => {
              s.clean--;
              chef.held = this.newPlate();
              this.took(chef);
            },
          };
        }
        if (held?.kind === "plate" && held.contents.length === 0) {
          return {
            label: "Cất đĩa",
            run: () => {
              s.clean++;
              chef.held = null;
              this.put(chef);
            },
          };
        }
        if (held?.kind === "ing" && s.clean > 0 && canPlate(menu, [], [portionOf(held)])) {
          return {
            label: "Xếp lên đĩa",
            run: () => {
              s.clean--;
              chef.held = this.newPlate([portionOf(held)]);
              this.took(chef);
            },
          };
        }
        return null;
      }

      case "sink": {
        if (held?.kind !== "dirty") return null;
        return {
          label: "Bỏ vào bồn",
          run: () => {
            s.dirty += held.count;
            chef.held = null;
            this.put(chef);
          },
        };
      }

      case "return": {
        const it = s.item;
        if (!it || it.kind !== "dirty") return null;
        if (!held) {
          return {
            label: "Lấy đĩa bẩn",
            run: () => {
              s.item = null;
              chef.held = it;
              this.took(chef);
            },
          };
        }
        if (held.kind === "dirty") {
          return {
            label: "Lấy đĩa bẩn",
            run: () => {
              held.count += it.count;
              s.item = null;
              this.took(chef);
            },
          };
        }
        return null;
      }

      case "trash": {
        if (held?.kind === "ing") {
          return {
            label: "Bỏ rác",
            run: () => {
              chef.held = null;
              chef.pulse++;
              this.emit({ type: "trash", station: s.id });
            },
          };
        }
        if (held?.kind === "plate" && held.contents.length > 0) {
          return {
            label: "Đổ bỏ",
            run: () => {
              held.contents = [];
              chef.pulse++;
              this.emit({ type: "trash", station: s.id });
            },
          };
        }
        if (held?.kind === "ware" && held.contents.length > 0) {
          return {
            label: "Đổ bỏ",
            run: () => {
              this.resetStove(held);
              chef.pulse++;
              this.emit({ type: "trash", station: s.id });
            },
          };
        }
        return null;
      }

      case "window": {
        if (held?.kind !== "plate" || held.contents.length === 0) return null;
        return { label: "Giao món", run: () => this.serve(chef, s) };
      }
    }
    return null;
  }

  /** Hành động của phím Làm việc: thái, rửa, hoặc ném nguyên liệu đang cầm. */
  private resolveWork(chef: Chef): Action | null {
    const held = chef.held;
    const t = chef.target;
    if (t?.type === "station") {
      const s = this.stations[t.id];
      if (isPrepKind(s.kind)) {
        const prep = PREPS[s.kind];
        const it = s.item;
        const ready = !held && it?.kind === "ing" && canPrep(it.ing, it.state, s.kind);
        // Tiện tay: đang cầm đồ sống trước thớt trống thì đặt xuống và làm luôn.
        const place = held?.kind === "ing" && !it && canPrep(held.ing, held.state, s.kind);
        if (ready || place) {
          return {
            label: prep.label,
            run: () => {
              if (place) {
                s.item = held;
                chef.held = null;
                this.put(chef);
              }
              if (prep.tap) this.pound(chef, s);
              else {
                chef.workOn = s.id;
                chef.workBeat = 0.2;
              }
            },
          };
        }
      }
      if (s.kind === "stove" && s.ware && s.contents.length > 0) {
        const ware = WARES[s.ware];
        // Lật vỉ và bật máy xay làm được cả khi tay đang bận: chỉ là một cú gạt.
        if (s.cookState === "flip") {
          return {
            label: "Lật",
            run: () => {
              s.cook = ware.cookTime / 2;
              s.cookState = "side2";
              chef.pulse++;
              this.emit({ type: "flip", station: s.id, chef: chef.id });
            },
          };
        }
        if (ware.drive === "press" && s.cookState === "idle") {
          if (ware.electric && this.mods.blackout) {
            return { label: "Mất điện!", run: () => this.emit({ type: "nope", chef: chef.id, msg: "Mất điện rồi!" }) };
          }
          return {
            label: ware.workLabel ?? "Bật máy",
            run: () => {
              s.cookState = "cooking";
              chef.pulse++;
              this.emit({ type: "wareStart", station: s.id });
            },
          };
        }
        if (ware.drive === "work" && !held && (s.cookState === "idle" || s.cookState === "cooking")) {
          return {
            label: ware.workLabel ?? "Làm",
            run: () => {
              s.cookState = "cooking";
              chef.workOn = s.id;
              chef.workBeat = 0.25;
            },
          };
        }
      }
      if (s.kind === "sink") {
        // Ống đang vỡ thì chưa rửa được: phải sửa đã.
        if (this.chaos?.id === "pipe" && this.chaos.at === s.id) {
          if (held) return null;
          return {
            label: "Sửa ống nước",
            run: () => {
              chef.workOn = s.id;
              chef.workBeat = 0.3;
            },
          };
        }
        if (!held && s.dirty > 0) {
          return {
            label: "Rửa đĩa",
            run: () => {
              chef.workOn = s.id;
              chef.workBeat = 0.3;
            },
          };
        }
        if (held?.kind === "dirty") {
          return {
            label: "Rửa đĩa",
            run: () => {
              s.dirty += held.count;
              chef.held = null;
              chef.workOn = s.id;
              chef.workBeat = 0.3;
              this.put(chef);
            },
          };
        }
      }
    }
    if (held?.kind === "ing") {
      return { label: THROW_LABEL, run: () => this.throwItem(chef) };
    }
    return null;
  }

  private stepWork(chef: Chef, dt: number) {
    if (chef.workOn < 0) return;
    const s = this.stations[chef.workOn];
    const t = chef.target;
    if (!t || t.type !== "station" || t.id !== s.id || chef.held) {
      chef.workOn = -1;
      return;
    }
    chef.workBeat += dt;
    if (s.kind === "stove") {
      const ware = s.ware ? WARES[s.ware] : null;
      if (!ware || ware.drive !== "work" || s.contents.length === 0 || s.cookState !== "cooking") {
        chef.workOn = -1;
        return;
      }
      s.cook += dt;
      if (chef.workBeat >= 0.25) {
        chef.workBeat -= 0.25;
        this.emit({ type: "fan", station: s.id });
      }
      if (s.cook >= ware.cookTime) {
        s.cook = ware.cookTime;
        s.cookState = "done";
        for (const p of s.contents) p.state = "cooked";
        chef.workOn = -1;
        this.emit({ type: "cookDone", station: s.id });
      }
      return;
    }
    if (isPrepKind(s.kind)) {
      const it = s.item;
      if (!it || it.kind !== "ing" || !canPrep(it.ing, it.state, s.kind)) {
        chef.workOn = -1;
        return;
      }
      it.chop += dt / INGS[it.ing].prep!.time;
      if (chef.workBeat >= 0.2) {
        chef.workBeat -= 0.2;
        this.emit({ type: "chop", station: s.id, ing: it.ing });
      }
      if (it.chop >= 1) {
        it.state = "chopped";
        it.chop = 0;
        chef.workOn = -1;
        this.emit({ type: "chopDone", station: s.id, ing: it.ing });
      }
      return;
    }
    if (s.kind === "sink") {
      const ch = this.chaos;
      if (ch?.id === "pipe" && ch.at === s.id) {
        ch.fix += dt / FIX_TIME;
        if (chef.workBeat >= 0.3) {
          chef.workBeat -= 0.3;
          this.emit({ type: "wash", station: s.id });
        }
        if (ch.fix >= 1) {
          chef.workOn = -1;
          this.score += PIPE_BONUS;
          this.emit({ type: "pipeFixed", station: s.id, chef: chef.id, bonus: PIPE_BONUS });
          this.endChaos();
        }
        return;
      }
      if (s.dirty <= 0) {
        chef.workOn = -1;
        return;
      }
      s.wash += dt / WASH_TIME;
      if (chef.workBeat >= 0.3) {
        chef.workBeat -= 0.3;
        this.emit({ type: "wash", station: s.id });
      }
      if (s.wash >= 1) {
        s.wash = 0;
        s.dirty--;
        const rack = this.nearestRack(s);
        rack.clean++;
        this.emit({ type: "washDone", station: s.id, rack: rack.id });
        if (s.dirty <= 0) chef.workOn = -1;
      }
      return;
    }
    chef.workOn = -1;
  }

  /** Một nhát giã ở cối: mỗi lần bấm phím Làm là một nhát, đủ số nhát thì xong. */
  private pound(chef: Chef, s: Station) {
    const it = s.item;
    if (!it || it.kind !== "ing" || !canPrep(it.ing, it.state, s.kind)) return;
    it.chop += 1 / INGS[it.ing].prep!.time;
    chef.pulse++;
    this.emit({ type: "chop", station: s.id, ing: it.ing });
    if (it.chop >= 0.999) {
      it.state = "chopped";
      it.chop = 0;
      this.emit({ type: "chopDone", station: s.id, ing: it.ing });
    }
  }

  private nearestRack(from: Station) {
    let best = from;
    let bestD = Infinity;
    for (const s of this.stations) {
      if (s.kind !== "rack") continue;
      const d = Math.abs(s.c - from.c) + Math.abs(s.r - from.r);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private serve(chef: Chef, window: Station) {
    const plate = chef.held;
    if (!plate || plate.kind !== "plate") return;
    const rid = matchRecipe(plate.contents);
    if (!rid) {
      this.emit({ type: "nope", chef: chef.id, msg: "Món chưa đủ nguyên liệu!" });
      return;
    }
    let idx = -1;
    for (let i = 0; i < this.orders.length; i++) {
      if (this.orders[i].recipe !== rid) continue;
      if (idx < 0 || this.orders[i].t < this.orders[idx].t) idx = i;
    }
    if (idx < 0) {
      this.emit({ type: "nope", chef: chef.id, msg: "Chưa ai gọi món này!" });
      return;
    }
    const order = this.orders[idx];
    const rec = RECIPES[rid];
    const base = rec.price * (order.vip ? 3 : 1);
    this.combo++;
    const speedTip = Math.round(rec.price * 0.3 * (order.t / order.total));
    const comboTip = Math.min(this.combo - 1, 5) * 2;
    const tip = (speedTip + comboTip) * this.mods.tipMul;
    this.score += base + tip;
    this.stats.served++;
    this.stats.tips += tip;
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo);
    this.orders.splice(idx, 1);
    chef.held = null;
    chef.pulse++;
    this.returns.push(PLATE_RETURN_DELAY);
    this.emit({
      type: "serve",
      x: window.c + 0.5,
      z: window.r + 0.5,
      amount: base,
      tip,
      combo: this.combo,
      vip: order.vip,
      recipe: rid,
    });
  }

  // -------------------------------------------------------------- ném đồ

  private throwItem(chef: Chef) {
    const it = chef.held;
    if (!it || it.kind !== "ing") return;
    // Bắt hướng ném về 8 hướng cho dễ đoán đường bay.
    const a = Math.round(chef.dir / (Math.PI / 4)) * (Math.PI / 4);
    const fx = Math.sin(a);
    const fz = Math.cos(a);
    chef.held = null;
    chef.pulse++;
    this.shots.push({
      item: it,
      x: chef.x + fx * 0.35,
      z: chef.z + fz * 0.35,
      vx: fx * THROW_SPEED,
      vz: fz * THROW_SPEED,
      dist: 0,
      range: THROW_RANGE,
      by: chef.id,
    });
    this.stats.thrown++;
    this.emit({ type: "throw", chef: chef.id });
  }

  private land(item: Item, x: number, z: number) {
    let lx = x;
    let lz = z;
    if (!this.isFloorAt(lx, lz)) {
      // Tìm ô sàn gần nhất để món đồ không kẹt trong tường.
      let bestD = Infinity;
      for (let r = 0; r < this.H; r++) {
        for (let c = 0; c < this.W; c++) {
          if (!this.isFloor(c, r)) continue;
          const d = Math.hypot(c + 0.5 - x, r + 0.5 - z);
          if (d < bestD) {
            bestD = d;
            lx = c + 0.5;
            lz = r + 0.5;
          }
        }
      }
    }
    this.floor.push({ id: item.id, item, x: lx, z: lz });
    this.emit({ type: "land", x: lx, z: lz });
  }

  private acceptThrown(s: Station, item: Extract<Item, { kind: "ing" }>): boolean {
    const p = portionOf(item);
    switch (s.kind) {
      case "counter":
      case "belt":
      case "board":
      case "grinder":
      case "mortar":
        if (!s.item) {
          s.item = item;
          return true;
        }
        if (s.item.kind === "plate" && canPlate(this.level.recipes, s.item.contents, [p])) {
          s.item.contents.push(p);
          return true;
        }
        if (s.item.kind === "ware" && this.canAddToWare(s.item, p)) {
          this.addToWare(s.item, p);
          return true;
        }
        return false;
      case "stove":
        if (!this.stoveTakes(s, p)) return false;
        this.addToWare(s, p, s.id);
        return true;
      case "trash":
        this.emit({ type: "trash", station: s.id });
        return true;
      case "crate":
        return s.ing === item.ing && item.state === "raw" && item.chop === 0;
      default:
        return false;
    }
  }

  private stepShots(dt: number) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const item = s.item as Extract<Item, { kind: "ing" }>;
      const px = s.x;
      const pz = s.z;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.dist += Math.hypot(s.vx, s.vz) * dt;
      const tile = this.tileAt(Math.floor(s.x), Math.floor(s.z));
      let done = false;

      if (tile >= 0) {
        if (this.acceptThrown(this.stations[tile], item)) this.emit({ type: "land", x: s.x, z: s.z });
        else this.land(item, px, pz);
        done = true;
      } else if (tile === TILE_VOID) {
        this.land(item, px, pz);
        done = true;
      }

      if (!done) {
        for (const chef of this.chefs) {
          if (chef.id === s.by || Math.hypot(chef.x - s.x, chef.z - s.z) > 0.6) continue;
          if (!chef.held) {
            chef.held = item;
            chef.pulse++;
            this.emit({ type: "catch", chef: chef.id });
            done = true;
          } else if (
            chef.held.kind === "plate" &&
            canPlate(this.level.recipes, chef.held.contents, [portionOf(item)])
          ) {
            chef.held.contents.push(portionOf(item));
            chef.pulse++;
            this.emit({ type: "catch", chef: chef.id });
            done = true;
          } else if (chef.held.kind === "ware" && this.canAddToWare(chef.held, portionOf(item))) {
            // Bạn mình đang bưng nồi: ném trúng là rơi luôn vào nồi.
            this.addToWare(chef.held, portionOf(item));
            chef.pulse++;
            this.emit({ type: "catch", chef: chef.id });
            done = true;
          }
          if (done) break;
        }
      }

      const th = this.thief;
      if (!done && th.state !== "none" && !th.scared && Math.hypot(th.x - s.x, th.z - s.z) < 0.7) {
        this.land(item, th.x, th.z);
        this.scareThief();
        done = true;
      }

      if (!done && s.dist >= s.range) {
        this.land(item, s.x, s.z);
        done = true;
      }
      if (done) this.shots.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- bếp

  private burnWare(s: Station) {
    s.cookState = "burnt";
    for (const p of s.contents) p.state = "burnt";
    this.emit({ type: "burn", station: s.id });
  }

  private stepStoves(dt: number) {
    const mul = this.mods.cookMul;
    for (const s of this.stations) {
      if (s.kind !== "stove" || s.contents.length === 0 || s.cookState === "burnt" || s.cookState === "idle") continue;
      const ware = WARES[s.ware!];
      // Lò than chỉ chín khi có người quạt: phần đó nằm trong stepWork.
      if (ware.drive === "work") continue;
      // Mất điện: máy chạy điện đứng im, có điện lại thì chạy tiếp.
      if (ware.electric && this.mods.blackout) continue;
      const half = ware.cookTime / 2;
      if (s.cookState === "done") {
        // Dụng cụ không cháy (xửng hấp, phin...) thì chín xong cứ để đó.
        if (ware.burnTime <= 0) continue;
        s.cook += dt * mul;
        if (s.cook >= ware.cookTime + ware.burnTime) this.burnWare(s);
        continue;
      }
      s.cook += dt * (ware.drive === "press" ? 1 : mul);
      if (s.cookState === "cooking" && ware.flip && s.cook >= half) {
        s.cookState = "flip";
        this.emit({ type: "flipWait", station: s.id });
      }
      if (s.cookState === "flip") {
        // Chín một mặt mà không ai lật: mặt đó cháy.
        if (s.cook >= half + ware.flip!) this.burnWare(s);
        continue;
      }
      if (s.cook >= ware.cookTime) {
        s.cook = ware.cookTime;
        s.cookState = "done";
        for (const p of s.contents) p.state = "cooked";
        this.emit({ type: "cookDone", station: s.id });
      }
    }
  }

  // ------------------------------------------------------------ đơn hàng

  private spawnOrder(vip = false) {
    const menu = this.level.recipes;
    let recipe = menu[Math.floor(this.rng() * menu.length)];
    // Tránh ba đơn giống hệt nhau liên tiếp cho đỡ nhàm.
    if (menu.length > 1 && recipe === this.lastRecipe && this.rng() < 0.7) {
      recipe = menu[(menu.indexOf(recipe) + 1 + Math.floor(this.rng() * (menu.length - 1))) % menu.length];
    }
    this.lastRecipe = recipe;
    const size = RECIPES[recipe].contents.length;
    const total = this.level.patience * (0.8 + 0.1 * size) * (vip ? 0.75 : 1);
    this.orders.push({ id: this.nextId++, recipe, t: total, total, vip });
    this.emit({ type: "orderNew", recipe, vip });
  }

  private stepOrders(dt: number) {
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const o = this.orders[i];
      o.t -= dt;
      if (o.t > 0) continue;
      this.orders.splice(i, 1);
      const penalty = Math.min(EXPIRE_PENALTY, this.score);
      this.score -= penalty;
      this.combo = 0;
      this.stats.failed++;
      this.emit({ type: "expire", recipe: o.recipe, penalty });
    }
    this.orderTimer -= dt * this.mods.orderMul;
    if (this.orders.length === 0) this.orderTimer = Math.min(this.orderTimer, 2.5);
    if (this.orderTimer <= 0 && this.orders.length < this.level.maxOrders && this.time > 12) {
      this.spawnOrder();
      const [a, b] = this.level.orderEvery;
      this.orderTimer = this.rand(a, b) * (this.chefs.length > 1 ? 0.62 : 1);
    }
  }

  private stepReturns(dt: number) {
    for (let i = this.returns.length - 1; i >= 0; i--) {
      this.returns[i] -= dt;
      if (this.returns[i] > 0) continue;
      this.returns.splice(i, 1);
      const s = this.stations.find((x) => x.kind === "return");
      if (!s) continue;
      if (s.item?.kind === "dirty") s.item.count++;
      else s.item = { id: this.nextId++, kind: "dirty", count: 1 };
      this.emit({ type: "plateReturn", station: s.id });
    }
  }

  // ------------------------------------------------------------ hỗn loạn

  private stepChaos(dt: number) {
    const cfg = this.level.chaos;
    if (this.chaos) {
      this.chaos.t -= dt;
      const thiefGone = this.chaos.id === "thief" && this.thief.state === "none";
      if (this.chaos.t <= 0 || thiefGone) this.endChaos();
      return;
    }
    if (!cfg) return;
    this.chaosNext -= dt;
    if (this.chaosNext > 0 || this.time < 16) return;
    // Sự kiện gắn với một trạm chỉ xảy ra khi bếp có trạm đó.
    let pool = cfg.pool.filter((id) => (id !== "pipe" || this.stations.some((s) => s.kind === "sink")) && (id !== "shortage" || this.stations.some((s) => s.kind === "crate")));
    if (pool.length > 1) pool = pool.filter((id) => id !== this.lastChaos);
    if (pool.length === 0) {
      this.chaosNext = this.rand(cfg.every[0], cfg.every[1]);
      return;
    }
    this.startChaos(pool[Math.floor(this.rng() * pool.length)]);
  }

  private endChaos() {
    if (!this.chaos) return;
    const cfg = this.level.chaos;
    this.emit({ type: "chaosEnd", id: this.chaos.id });
    this.chaos = null;
    this.chaosNext = cfg ? this.rand(cfg.every[0], cfg.every[1]) : Infinity;
  }

  startChaos(id: ChaosId) {
    const total = CHAOS_INFO[id].duration;
    let at = -1;
    if (id === "pipe") at = this.stations.find((s) => s.kind === "sink")?.id ?? -1;
    if (id === "shortage") {
      const crates = this.stations.filter((s) => s.kind === "crate");
      if (crates.length) at = crates[Math.floor(this.rng() * crates.length)].id;
    }
    this.chaos = { id, t: total, total, at, fix: 0 };
    // Ống vỡ giữa lúc đang rửa đĩa: buông tay ra đã, muốn sửa thì bấm lại.
    if (id === "pipe") for (const c of this.chefs) if (c.workOn === at) c.workOn = -1;
    this.lastChaos = id;
    this.emit({ type: "chaosStart", id });
    if (id === "rush" && this.orders.length < this.level.maxOrders) this.spawnOrder();
    if (id === "vip") this.spawnOrder(true);
    if (id === "thief") this.spawnThief();
  }

  // ------------------------------------------------------ bếp biến đổi

  private stepTwist(dt: number) {
    const tw = this.level.twist;
    if (!tw) return;
    if (tw.kind === "carousel") {
      const before = this.spin.t;
      this.spin.t -= dt;
      if (before > SPIN_WARN && this.spin.t <= SPIN_WARN) this.emit({ type: "spinWarn" });
      if (this.spin.t <= 0) {
        this.setSpin(this.spin.n + 1);
        this.spin.t = tw.every;
        this.emit({ type: "spin" });
      }
      return;
    }
    const zn = this.zone;
    if (zn) {
      zn.t -= dt;
      if (zn.t > 0) return;
      if (!zn.on) {
        zn.on = true;
        zn.t = tw.last;
        this.emit({ type: "zoneOn", effect: zn.effect });
        return;
      }
      this.zone = null;
      this.zoneNext = this.rand(tw.every[0], tw.every[1]);
      this.emit({ type: "zoneOff" });
      return;
    }
    this.zoneNext -= dt;
    if (this.zoneNext > 0 || this.time < tw.last + 6) return;
    this.zone = this.placeZone(tw);
    this.emit({ type: "zoneWarn", effect: tw.effect });
  }

  /** Chọn một mảng sàn ngẫu nhiên để ngập/đóng băng, ưu tiên chỗ có nhiều ô đi lại được. */
  private placeZone(tw: Extract<Twist, { kind: "zone" }>): Zone {
    const w = Math.min(tw.size[0], this.W);
    const h = Math.min(tw.size[1], this.H);
    let best = { c0: 0, r0: 0, floor: -1 };
    for (let i = 0; i < 10; i++) {
      const c0 = Math.floor(this.rng() * (this.W - w + 1));
      const r0 = Math.floor(this.rng() * (this.H - h + 1));
      let floor = 0;
      for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (this.isFloor(c, r)) floor++;
      if (floor > best.floor) best = { c0, r0, floor };
      if (floor >= w * h * 0.6) break;
    }
    return { effect: tw.effect, c0: best.c0, r0: best.r0, c1: best.c0 + w - 1, r1: best.r0 + h - 1, t: ZONE_WARN, on: false };
  }

  /**
   * Đặt các trạm của mâm xoay vào đúng ô sau `n` lần đổi chỗ. Tính từ vị trí đầu màn nên gọi
   * bao nhiêu lần cũng ra cùng kết quả: máy khách chơi online gọi lại mỗi khi nhận snapshot.
   * Tập ô của vòng không đổi, chỉ đổi trạm nào đứng ở ô nào, nên lối đi vẫn y nguyên.
   */
  setSpin(n: number) {
    const tw = this.level.twist;
    if (tw?.kind !== "carousel") return;
    this.spin.n = n;
    const len = tw.ring.length;
    this.ringIds.forEach((id, i) => {
      const [c, r] = tw.ring[(i + n) % len];
      const s = this.stations[id];
      s.c = c;
      s.r = r;
      s.face = this.faceAt(c, r);
      this.grid[r * this.W + c] = id;
    });
  }

  /** Băng chuyền kế tiếp theo hướng chạy, hoặc null nếu tới cuối dây. */
  private beltAfter(b: Station) {
    const [dc, dr] = DIRS[b.dir];
    const id = this.tileAt(b.c + dc, b.r + dr);
    const next = id >= 0 ? this.stations[id] : null;
    return next?.kind === "belt" ? next : null;
  }

  private stepBelts(dt: number) {
    if (this.belts.length === 0) return;
    this.beltT += dt;
    if (this.beltT < BELT_STEP) return;
    this.beltT -= BELT_STEP;
    // Một ô "sẽ trống" nếu nó đang trống, hoặc món trên nó đi tiếp được. Vòng kín đầy món thì cả vòng cùng quay.
    const memo = new Map<number, boolean>();
    const clears = (b: Station, seen: Set<number>): boolean => {
      if (!b.item) return true;
      const known = memo.get(b.id);
      if (known !== undefined) return known;
      if (seen.has(b.id)) return true;
      seen.add(b.id);
      const next = this.beltAfter(b);
      const ok = next !== null && clears(next, seen);
      memo.set(b.id, ok);
      return ok;
    };
    const moves: { item: Item; to: Station }[] = [];
    for (const b of this.belts) {
      if (!b.item || !clears(b, new Set())) continue;
      moves.push({ item: b.item, to: this.beltAfter(b)! });
      b.item = null;
    }
    for (const m of moves) {
      // Hai nhánh đổ về cùng một ô: món tới sau rơi xuống sàn cạnh đó.
      if (m.to.item) this.land(m.item, m.to.c + 0.5, m.to.r + 0.5);
      else m.to.item = m.item;
    }
  }

  // ---------------------------------------------------------- tên trộm

  findPath(c0: number, r0: number, c1: number, r1: number): { x: number; z: number }[] | null {
    if (!this.isFloor(c0, r0) || !this.isFloor(c1, r1)) return null;
    const prev = new Int32Array(this.W * this.H).fill(-1);
    const start = r0 * this.W + c0;
    const goal = r1 * this.W + c1;
    const queue = [start];
    prev[start] = start;
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      if (cur === goal) break;
      const c = cur % this.W;
      const r = (cur - c) / this.W;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nc = c + dc;
        const nr = r + dr;
        if (!this.isFloor(nc, nr)) continue;
        const ni = nr * this.W + nc;
        if (prev[ni] !== -1) continue;
        prev[ni] = cur;
        queue.push(ni);
      }
    }
    if (prev[goal] === -1) return null;
    const path: { x: number; z: number }[] = [];
    for (let cur = goal; cur !== start; cur = prev[cur]) {
      const c = cur % this.W;
      path.push({ x: c + 0.5, z: (cur - c) / this.W + 0.5 });
    }
    return path.reverse();
  }

  private lootValue(s: Station) {
    switch (s.kind) {
      case "counter":
      case "board":
      case "grinder":
      case "mortar":
        if (!s.item) return 0;
        if (s.item.kind === "plate") return s.item.contents.length ? 5 + s.item.contents.length : 2;
        if (s.item.kind === "ing") return s.item.state === "burnt" ? 0 : s.item.state === "raw" ? 3 : 4;
        return 0;
      case "stove":
        return s.cookState === "done" ? 4 : 0;
      case "rack":
        return s.clean > 0 ? 1.5 : 0;
      case "crate":
        return 1;
      default:
        return 0;
    }
  }

  /** Chọn món hời nhất mà tên trộm đi tới được, kèm đường đi. */
  private planThief(fromC: number, fromR: number) {
    let best: { station: Station; path: { x: number; z: number }[] } | null = null;
    let bestScore = 0;
    for (const s of this.stations) {
      const value = this.lootValue(s);
      if (value <= 0) continue;
      const score = value + this.rng() * 0.8;
      if (score <= bestScore) continue;
      let path: { x: number; z: number }[] | null = null;
      for (const [dc, dr] of [
        [0, 1],
        [1, 0],
        [-1, 0],
        [0, -1],
      ]) {
        const p = this.findPath(fromC, fromR, s.c + dc, s.r + dr);
        if (p && (!path || p.length < path.length)) path = p;
      }
      if (!path) continue;
      best = { station: s, path };
      bestScore = score;
    }
    return best;
  }

  private spawnThief() {
    const bottom = this.H - 1;
    const cols: number[] = [];
    for (let c = 0; c < this.W; c++) if (this.isFloor(c, bottom)) cols.push(c);
    if (cols.length === 0) return;
    const c = cols[Math.floor(this.rng() * cols.length)];
    this.thiefEntry = { c, r: bottom };
    this.thiefRetargeted = false;
    const plan = this.planThief(c, bottom);
    this.thief = {
      state: "in",
      x: c + 0.5,
      z: this.H + 1.8,
      dir: Math.PI,
      path: [{ x: c + 0.5, z: bottom + 0.5 }, ...(plan?.path ?? [])],
      loot: null,
      target: plan?.station.id ?? -1,
      t: 0,
      scared: false,
    };
    this.emit({ type: "thiefIn" });
  }

  private thiefLeave() {
    const th = this.thief;
    const { c, r } = this.thiefEntry;
    const path = this.findPath(Math.floor(th.x), Math.floor(th.z), c, r) ?? [];
    th.path = [...path, { x: c + 0.5, z: r + 0.5 }, { x: c + 0.5, z: this.H + 2 }];
    th.state = "out";
  }

  private scareThief() {
    const th = this.thief;
    if (th.state === "none" || th.scared) return;
    th.scared = true;
    if (th.loot) {
      this.land(th.loot, th.x, th.z);
      th.loot = null;
    }
    this.score += THIEF_BONUS;
    this.stats.thiefScared++;
    this.emit({ type: "thiefHit", x: th.x, z: th.z, bonus: THIEF_BONUS });
    this.thiefLeave();
  }

  private thiefTake(s: Station): Item | null {
    switch (s.kind) {
      case "counter":
      case "board":
      case "grinder":
      case "mortar": {
        const it = s.item;
        // Nồi chảo thì gấu mèo không tha đi: mất nồi là khỏi nấu.
        if (!it || it.kind === "dirty" || it.kind === "ware") return null;
        s.item = null;
        return it;
      }
      case "stove": {
        if (s.contents.length === 0 || s.cookState === "burnt") return null;
        const p = s.contents.pop()!;
        if (s.contents.length === 0) this.resetStove(s);
        return this.newIng(p.ing, p.state);
      }
      case "rack":
        if (s.clean <= 0) return null;
        s.clean--;
        return this.newPlate();
      case "crate":
        return this.newIng(s.ing!);
      default:
        return null;
    }
  }

  private stepThief(dt: number) {
    const th = this.thief;
    if (th.state === "none") return;

    if (!th.scared) {
      for (const chef of this.chefs) {
        if (Math.hypot(chef.x - th.x, chef.z - th.z) < 0.8) {
          this.scareThief();
          break;
        }
      }
    }

    if (th.state === "grab") {
      th.t -= dt;
      if (th.t > 0) return;
      // Trạm trên mâm xoay có thể đã chạy sang chỗ khác: với không tới thì coi như trộm hụt.
      const s = th.target >= 0 ? this.stations[th.target] : null;
      const inReach = s !== null && Math.hypot(s.c + 0.5 - th.x, s.r + 0.5 - th.z) < 1.6;
      const loot = s && inReach ? this.thiefTake(s) : null;
      if (!loot && !this.thiefRetargeted) {
        // Món định trộm đã bị lấy mất: thử tìm mục tiêu khác đúng một lần.
        this.thiefRetargeted = true;
        const plan = this.planThief(Math.floor(th.x), Math.floor(th.z));
        if (plan) {
          th.target = plan.station.id;
          th.path = plan.path;
          th.state = "in";
          return;
        }
      }
      th.loot = loot;
      if (loot) this.emit({ type: "thiefGrab", x: th.x, z: th.z });
      this.thiefLeave();
      return;
    }

    const speed = th.scared ? 7.2 : th.state === "out" ? 4.3 : 3.3;
    let budget = speed * dt;
    while (budget > 0 && th.path.length > 0) {
      const next = th.path[0];
      const dx = next.x - th.x;
      const dz = next.z - th.z;
      const d = Math.hypot(dx, dz);
      if (d > 1e-4) th.dir = lerpAngle(th.dir, Math.atan2(dx, dz), 0.35);
      if (d <= budget) {
        th.x = next.x;
        th.z = next.z;
        th.path.shift();
        budget -= d;
      } else {
        th.x += (dx / d) * budget;
        th.z += (dz / d) * budget;
        budget = 0;
      }
    }
    if (th.path.length > 0) return;

    if (th.state === "in") {
      th.state = "grab";
      th.t = 0.75;
      if (th.target >= 0) {
        const s = this.stations[th.target];
        th.dir = Math.atan2(s.c + 0.5 - th.x, s.r + 0.5 - th.z);
      }
      return;
    }

    // Đã ra khỏi bếp. Nếu ôm theo đĩa thì đĩa sẽ quay về dưới dạng đĩa bẩn.
    const withLoot = th.loot !== null;
    if (th.loot?.kind === "plate") this.returns.push(9);
    th.loot = null;
    th.state = "none";
    this.emit({ type: "thiefEscaped", withLoot });
  }
}

export const EMPTY_INPUT: ChefInput = { mx: 0, mz: 0, grab: false, work: false, dash: false };
