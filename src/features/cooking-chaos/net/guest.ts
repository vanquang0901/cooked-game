import type { Sim } from "../sim/world";
import type { ChefInput } from "../types";
import { SNAP_HZ } from "./protocol";
import { applySnapshot, type Snapshot } from "./snapshot";

/** Số bước dự đoán còn nhớ lại được (khoảng 2 giây ở 60 bước mỗi giây). Phải là lũy thừa của 2. */
const HIST = 128;
const MASK = HIST - 1;
/** Mỗi snapshot sửa ngần này phần sai lệch còn lại, để đầu bếp trượt về đúng chỗ thay vì giật. */
const BLEND = 0.3;
/** Lệch quá ngần này (ô) thì nhảy thẳng về vị trí thật. */
const SNAP_DIST = 1.5;
/** Lệch ít hơn ngần này thì kệ, tránh rung lắc vì sai số làm tròn. */
const DEADZONE = 0.02;
/** Hướng nhìn lệch ít hơn ngần này (radian) thì kệ. */
const DIR_DEADZONE = 0.04;
/** Phần sửa sai được trả dần vào hình với nhịp này (1/giây): chừng 0,15 giây là xong, không giật. */
const EASE = 14;
/** Vẽ những thứ do chủ phòng điều khiển trễ ngần này giây, để luôn có hai mốc mà nội suy. */
export const INTERP_DELAY = 1.6 / SNAP_HZ;
/** Mất snapshot thì đoán tiếp theo đà cũ tối đa ngần này giây rồi đứng yên. */
const MAX_EXTRAPOLATE = 0.1;
/** Món đang bay: giữ lại ngần này phần chênh lệch giữa chỗ mình đang vẽ và chỗ snapshot báo. */
const SHOT_KEEP = 0.6;

/** Góc `a - b` quy về khoảng (-π, π]. */
function angleDiff(a: number, b: number) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const lerpAngle = (a: number, b: number, t: number) => a + angleDiff(b, a) * t;

export interface Sample {
  x: number;
  z: number;
  /** Góc quay (radian). */
  a: number;
}

/**
 * Vài mốc (thời điểm, vị trí) gần nhất của một vật do chủ phòng điều khiển. Hỏi vị trí ở một
 * thời điểm bất kỳ sẽ được giá trị nội suy giữa hai mốc kề nhau.
 */
export class Track {
  private t: number[] = [];
  private x: number[] = [];
  private z: number[] = [];
  private a: number[] = [];

  get empty() {
    return this.t.length === 0;
  }

  clear() {
    this.t.length = this.x.length = this.z.length = this.a.length = 0;
  }

  push(t: number, x: number, z: number, a: number) {
    const n = this.t.length;
    // Snapshot về trễ hoặc trùng mốc thời gian (đang tạm dừng): chỉ giữ giá trị mới nhất.
    if (n > 0 && t <= this.t[n - 1]) {
      this.x[n - 1] = x;
      this.z[n - 1] = z;
      this.a[n - 1] = a;
      return;
    }
    this.t.push(t);
    this.x.push(x);
    this.z.push(z);
    this.a.push(a);
    if (this.t.length > 8) {
      this.t.shift();
      this.x.shift();
      this.z.shift();
      this.a.shift();
    }
  }

  /** Ghi vị trí ở thời điểm `t` vào `out`. Trả về false nếu chưa có mốc nào. */
  sample(t: number, out: Sample): boolean {
    const n = this.t.length;
    if (n === 0) return false;
    let i = n - 1;
    while (i > 0 && this.t[i - 1] >= t) i--;
    // i là mốc đầu tiên có thời điểm >= t (hoặc mốc cuối nếu t đã vượt qua tất cả).
    if (i === 0 || n === 1) {
      const j = t > this.t[n - 1] ? n - 1 : 0;
      out.x = this.x[j];
      out.z = this.z[j];
      out.a = this.a[j];
      return true;
    }
    const span = this.t[i] - this.t[i - 1];
    const k = span > 0 ? Math.min((t - this.t[i - 1]) / span, 1 + MAX_EXTRAPOLATE / span) : 1;
    out.x = this.x[i - 1] + (this.x[i] - this.x[i - 1]) * k;
    out.z = this.z[i - 1] + (this.z[i] - this.z[i - 1]) * k;
    out.a = lerpAngle(this.a[i - 1], this.a[i], Math.min(1, k));
    return true;
  }
}

/**
 * Căn bếp nhìn từ máy khách. Giữ một `Sim` không bao giờ tự chạy luật chơi: trạng thái đến từ
 * snapshot của chủ phòng. Hai việc làm cho hình mượt và phím bấm có cảm giác tức thì:
 *
 *  - Dự đoán: đầu bếp của mình đi ngay theo phím bấm bằng đúng đoạn mã di chuyển của `Sim`,
 *    rồi được kéo dần về vị trí và hướng nhìn thật mỗi khi snapshot tới (so với chỗ mình đã
 *    đứng ở đúng bước mà chủ phòng báo là đã tính tới).
 *  - Nội suy: đầu bếp kia và tên trộm được vẽ trễ một chút, trượt đều giữa hai snapshot liên
 *    tiếp thay vì nhảy cóc 15 lần mỗi giây.
 *  - Đồ đang bay thì bay thẳng đều, nên máy khách tự cho bay tiếp theo vận tốc giữa hai snapshot
 *    (không vẽ trễ, kẻo món vừa ném đứng hình trên tay rồi biến mất trước khi tới đích).
 *
 * Lấy, đặt, thái, giao món thì không dự đoán: kết quả hiện ra khi chủ phòng xác nhận.
 */
export class GuestView {
  /** Số bước dự đoán đã chạy trong trận này. */
  tick = 0;
  private hx = new Float32Array(HIST);
  private hz = new Float32Array(HIST);
  private hd = new Float32Array(HIST);
  /** Phần sửa sai vị trí còn nợ, chưa kịp trả vào hình (ô). */
  private ox = 0;
  private oz = 0;
  /** Phần sửa sai vừa rồi bị bàn bếp chắn: snapshot kế tiếp về thẳng chỗ thật. */
  private stuck = false;
  private synced = false;
  /** Bước mà mình tự bỏ việc đang làm (thái, rửa) vì bước đi; snapshot cũ hơn không được bật lại. */
  private cancelTick = -1;
  private clock = 0;
  private latest = 0;
  private chefTracks: Track[];
  private thiefTrack = new Track();
  private tmp: Sample = { x: 0, z: 0, a: 0 };

  constructor(
    readonly sim: Sim,
    /** Chỉ số đầu bếp do máy này điều khiển. */
    readonly me: number,
  ) {
    this.chefTracks = sim.chefs.map(() => new Track());
    const chef = sim.chefs[me];
    this.hx.fill(chef.x);
    this.hz.fill(chef.z);
    this.hd.fill(chef.dir);
  }

  /** Một bước dự đoán cho đầu bếp của mình. */
  predict(input: ChefInput, dt: number) {
    const sim = this.sim;
    const chef = sim.chefs[this.me];
    const wasWorking = chef.workOn >= 0;
    sim.moveChef(chef, input, dt);
    sim.separateChefs();
    this.settle(dt);
    this.tick++;
    if (wasWorking && chef.workOn < 0) this.cancelTick = this.tick;
    const i = this.tick & MASK;
    // Lịch sử ghi chỗ "đúng ra phải đứng" (tính cả phần sửa sai còn nợ) để lần so sau không sửa hai lần.
    this.hx[i] = chef.x + this.ox;
    this.hz[i] = chef.z + this.oz;
    this.hd[i] = chef.dir;
  }

  /** Trả dần phần sửa sai còn nợ vào vị trí đang vẽ, thay vì dồn hết vào một khung hình. */
  private settle(dt: number) {
    if (this.ox === 0 && this.oz === 0) return;
    const sim = this.sim;
    const chef = sim.chefs[this.me];
    const k = 1 - Math.exp(-EASE * dt);
    const dx = this.ox * k;
    const dz = this.oz * k;
    if (sim.isFloor(Math.floor(chef.x + dx), Math.floor(chef.z + dz))) {
      chef.x += dx;
      chef.z += dz;
      this.ox -= dx;
      this.oz -= dz;
      if (Math.abs(this.ox) < 1e-4 && Math.abs(this.oz) < 1e-4) this.ox = this.oz = 0;
    } else {
      // Trượt cắt qua góc bàn thì thôi: bỏ phần này, snapshot kế tiếp đưa về thẳng chỗ thật.
      this.ox = this.oz = 0;
      this.stuck = true;
    }
  }

  /**
   * Nhận một snapshot. `ack` là bước dự đoán của mình mà chủ phòng đã tính tới trong snapshot này.
   * Ném lỗi (và không đổi gì) nếu snapshot hỏng.
   */
  apply(snap: Snapshot, ack: number) {
    const sim = this.sim;
    const chef = sim.chefs[this.me];
    const mine = { x: chef.x, z: chef.z, vx: chef.vx, vz: chef.vz, dir: chef.dir, dashT: chef.dashT, dashCd: chef.dashCd, target: chef.target };
    const flying = sim.shots;
    applySnapshot(sim, snap);
    const ax = chef.x;
    const az = chef.z;
    const ad = chef.dir;

    if (!this.synced) {
      // Snapshot đầu tiên (hoặc vừa vào lại giữa trận): nhận nguyên trạng thái của chủ phòng.
      this.synced = true;
      this.clock = snap.e - INTERP_DELAY;
      this.jump(ax, az, ad);
    } else {
      Object.assign(chef, mine);
      if (ack < this.cancelTick) chef.workOn = -1;
      this.reconcile(ax, az, ad, ack);
    }

    this.latest = snap.e;
    sim.chefs.forEach((c, i) => {
      if (i !== this.me) this.chefTracks[i].push(snap.e, c.x, c.z, c.dir);
    });
    const th = sim.thief;
    if (th.state === "none") this.thiefTrack.clear();
    else this.thiefTrack.push(snap.e, th.x, th.z, th.dir);

    // Món đang bay mà mình đã vẽ dở: snapshot tới sớm hay muộn vài mili giây cũng không làm nó giật.
    for (const s of sim.shots) {
      const old = flying.find((f) => f.item.id === s.item.id);
      if (!old) continue;
      const ex = old.x - s.x;
      const ez = old.z - s.z;
      if (Math.hypot(ex, ez) > 1) continue;
      s.x += ex * SHOT_KEEP;
      s.z += ez * SHOT_KEEP;
      s.dist = Math.min(s.range, s.dist + (old.dist - s.dist) * SHOT_KEEP);
    }
  }

  /** Mỗi khung hình: đặt những thứ do chủ phòng điều khiển vào vị trí nội suy. */
  frame(dt: number) {
    if (!this.synced) return;
    const sim = this.sim;
    // Đồng hồ vẽ chạy theo giờ máy mình, và được nắn nhẹ để luôn đi sau snapshot mới nhất một quãng.
    this.clock += dt;
    const off = this.latest - INTERP_DELAY - this.clock;
    if (Math.abs(off) > 0.35) this.clock += off;
    else this.clock += off * Math.min(1, dt * 3);

    const p = this.tmp;
    sim.chefs.forEach((c, i) => {
      if (i === this.me || !this.chefTracks[i].sample(this.clock, p)) return;
      c.x = p.x;
      c.z = p.z;
      c.dir = p.a;
    });
    const th = sim.thief;
    if (th.state !== "none" && this.thiefTrack.sample(this.clock, p)) {
      th.x = p.x;
      th.z = p.z;
      th.dir = p.a;
    }
    for (const s of sim.shots) {
      const speed = Math.hypot(s.vx, s.vz);
      if (speed <= 0 || s.dist >= s.range) continue;
      const t = Math.min(dt, (s.range - s.dist) / speed);
      const nx = s.x + s.vx * t;
      const nz = s.z + s.vz * t;
      // Chạm bàn bếp hoặc tường: đứng đó chờ chủ phòng báo món rơi vào đâu.
      if (!sim.isFloor(Math.floor(nx), Math.floor(nz))) continue;
      s.x = nx;
      s.z = nz;
      s.dist += speed * t;
    }
  }

  /**
   * Kéo đầu bếp của mình về phía vị trí `(ax, az)` và hướng nhìn `ad` thật mà chủ phòng tính ở
   * bước `ack`.
   */
  private reconcile(ax: number, az: number, ad: number, ack: number) {
    // Chủ phòng chưa nhận được phím nào của trận này: hai bên vẫn đứng ở vạch xuất phát.
    if (ack < 0) return;
    const chef = this.sim.chefs[this.me];
    const at = Math.min(ack, this.tick);
    if (this.stuck || this.tick - at >= HIST) {
      this.jump(ax, az, ad);
      return;
    }
    const i = at & MASK;
    const ex = ax - this.hx[i];
    const ez = az - this.hz[i];
    const d = Math.hypot(ex, ez);
    if (d > SNAP_DIST) {
      this.jump(ax, az, ad);
      return;
    }
    if (d >= DEADZONE) {
      const dx = ex * BLEND;
      const dz = ez * BLEND;
      this.ox += dx;
      this.oz += dz;
      for (let j = 0; j < HIST; j++) {
        this.hx[j] += dx;
        this.hz[j] += dz;
      }
    }
    // Hướng nhìn quyết định đầu bếp đang chĩa vào trạm nào, nên cũng phải khớp với chủ phòng.
    const ed = angleDiff(ad, this.hd[i]);
    if (Math.abs(ed) >= DIR_DEADZONE) {
      const dd = ed * BLEND;
      chef.dir += dd;
      for (let j = 0; j < HIST; j++) this.hd[j] += dd;
    }
  }

  private jump(x: number, z: number, dir: number) {
    const chef = this.sim.chefs[this.me];
    chef.x = x;
    chef.z = z;
    chef.dir = dir;
    chef.vx = 0;
    chef.vz = 0;
    this.hx.fill(x);
    this.hz.fill(z);
    this.hd.fill(dir);
    this.ox = this.oz = 0;
    this.stuck = false;
  }
}
