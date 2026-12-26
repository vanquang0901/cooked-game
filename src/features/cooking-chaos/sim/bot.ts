import { INGS, WARES, isPrepKind } from "../data/ingredients";
import { RECIPES, canPlate } from "../data/recipes";
import type { ChefInput, Item, Portion, RecipeId, Station } from "../types";
import { approach } from "./pilot";
import type { Sim } from "./world";

/**
 * Đầu bếp máy: chơi một màn từ đầu tới cuối chỉ bằng input thật (đi, Lấy/Đặt, Làm việc),
 * không đụng vào trạng thái game. Nó làm từng đơn một, đơn nào sắp hết giờ thì làm trước.
 *
 * Dùng để:
 *  - chứng minh mọi món của mọi màn đều nấu được và giao được (không có ngõ cụt);
 *  - đo điểm một người chơi cẩn thận đạt được, từ đó đặt mốc sao cho từng màn.
 *
 * Bot không tính đường đi tối ưu và không nấu trước cho đơn sau, nên người chơi quen tay sẽ
 * vượt nó. Đó là chủ ý: mốc sao được đặt theo tỉ lệ so với điểm của bot.
 */

type Task =
  | { kind: "grab"; station: number }
  | { kind: "work"; station: number; until: () => boolean; flip?: boolean }
  | { kind: "wait"; until: () => boolean; near: number; ticks: number };

const NONE: ChefInput = { mx: 0, mz: 0, grab: false, work: false, dash: false };

const same = (a: Portion, b: Portion) => a.ing === b.ing && a.state === b.state;

export class Bot {
  private queue: Task[] = [];
  private recipe: RecipeId | null = null;
  private order = -1;
  /** Bếp đang được dọn sạch đồ thừa của đơn cũ. */
  private purge = -1;
  private gap = 0;
  private reachable = new Set<number>();

  constructor(
    private sim: Sim,
    private id = 0,
  ) {
    const chef = sim.chefs[id];
    const c0 = Math.floor(chef.x);
    const r0 = Math.floor(chef.z);
    for (const s of sim.stations) {
      const ok = [
        [0, 1],
        [1, 0],
        [-1, 0],
        [0, -1],
      ].some(([dc, dr]) => {
        const c = s.c + dc;
        const r = s.r + dr;
        return sim.isFloor(c, r) && ((c === c0 && r === r0) || sim.findPath(c0, r0, c, r) !== null);
      });
      if (ok) this.reachable.add(s.id);
    }
  }

  /** Input của bot cho bước mô phỏng kế tiếp. */
  step(): ChefInput {
    const sim = this.sim;
    const chef = sim.chefs[this.id];
    if (this.gap > 0) this.gap--;

    // Vỉ nướng đòi lật thì bỏ dở việc đang làm, chạy tới lật ngay: lật được cả khi tay đang bận.
    const head = this.queue[0];
    if (!(head?.kind === "work" && head.flip)) {
      const grill = sim.stations.find((s) => s.cookState === "flip" && this.reachable.has(s.id));
      if (grill) this.queue.unshift({ kind: "work", station: grill.id, until: () => grill.cookState !== "flip", flip: true });
    }

    if (this.queue.length === 0) this.queue = this.decide();
    const task = this.queue[0];
    if (!task) return NONE;

    if (task.kind === "wait") {
      if (task.until() || --task.ticks <= 0) this.queue.shift();
      if (task.near < 0) return NONE;
      return approach(sim, chef, sim.stations[task.near]).input;
    }

    const st = sim.stations[task.station];
    if (task.kind === "work" && task.until()) {
      this.queue.shift();
      return NONE;
    }
    const { input, ready } = approach(sim, chef, st);
    if (!ready || this.gap > 0) return input;
    if (task.kind === "grab") {
      this.queue.shift();
      this.gap = 5;
      return { ...NONE, grab: true };
    }
    // Đang đứng thái/rửa/quạt thì cứ để yên. Còn lại thì bấm: mỗi lần bấm là một nhát giã hoặc một lần bật máy.
    if (chef.workOn === st.id) return NONE;
    this.gap = 9;
    return { ...NONE, work: true };
  }

  // ---------------------------------------------------------------- quyết định

  /** Những bếp đang nấu được: bếp đã bị nhấc nồi đi thì không tính. */
  private stoves() {
    return this.sim.stations.filter((s) => s.kind === "stove" && s.ware && !s.bare && this.reachable.has(s.id));
  }

  private nearest(list: Station[]): Station | null {
    const chef = this.sim.chefs[this.id];
    let best: Station | null = null;
    let bestD = Infinity;
    for (const s of list) {
      if (!this.reachable.has(s.id)) continue;
      const d = Math.abs(s.c + 0.5 - chef.x) + Math.abs(s.r + 0.5 - chef.z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private kind(kind: Station["kind"], pred: (s: Station) => boolean = () => true) {
    return this.nearest(this.sim.stations.filter((s) => s.kind === kind && pred(s)));
  }

  private grab(s: Station | null): Task[] {
    return s ? [{ kind: "grab", station: s.id }] : this.pause();
  }

  private pause(near = -1, until: () => boolean = () => false, seconds = 0.4): Task[] {
    return [{ kind: "wait", until, near, ticks: Math.round(seconds * 60) }];
  }

  /** Bếp phù hợp nhất để nấu một phần nguyên liệu, hoặc null nếu lúc này chưa có bếp nào nhận. */
  private chooseWare(q: Portion, missing: Portion[]): Station | null {
    const chef = this.sim.chefs[this.id];
    let best: Station | null = null;
    let bestScore = Infinity;
    for (const s of this.stoves()) {
      const ware = WARES[s.ware!];
      if (!INGS[q.ing].cookIn.includes(s.ware!)) continue;
      if (s.cookState === "burnt" || s.contents.length >= ware.cap) continue;
      if (s.contents.some((c) => c.ing === q.ing)) continue;
      if (ware.drive === "press" && s.cookState === "cooking") continue;
      // Chỉ nấu chung với đồ của chính đơn này, để lúc múc ra đĩa không bị vướng.
      if (!s.contents.every((c) => missing.some((m) => m.ing === c.ing))) continue;
      let score = (Math.abs(s.c + 0.5 - chef.x) + Math.abs(s.r + 0.5 - chef.z)) * 0.1;
      if (s.contents.length > 0) {
        // Lò than phải đứng quạt: gom chung một lò thì quạt một lần. Bếp khác thì ưu tiên bếp trống
        // để nấu song song, và tránh bỏ thêm vào mẻ sắp chín (phải nấu lại từ đầu).
        if (ware.drive === "work") score -= 5;
        else score += 3 + (s.cookState === "done" ? 20 : (s.cook / ware.cookTime) * 6);
      }
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  private findPlate(): { item: Extract<Item, { kind: "plate" }>; at: Station | null } | null {
    const held = this.sim.chefs[this.id].held;
    if (held?.kind === "plate") return { item: held, at: null };
    for (const s of this.sim.stations) {
      if (s.item?.kind === "plate" && this.reachable.has(s.id)) return { item: s.item, at: s };
    }
    return null;
  }

  private decide(): Task[] {
    const sim = this.sim;
    const chef = sim.chefs[this.id];
    const held = chef.held;
    const menu = sim.level.recipes;
    const trash = this.kind("trash");

    // Đĩa bẩn đang cầm: bỏ vào bồn.
    if (held?.kind === "dirty") return this.grab(this.kind("sink"));
    if (held?.kind === "ing" && held.state === "burnt") return this.grab(trash);

    // Đang bưng nồi/chảo (vừa nhấc khỏi bếp để dọn đồ thừa): đổ bỏ rồi trả nó về đúng bếp.
    if (held?.kind === "ware") {
      if (held.contents.length > 0) return this.grab(trash);
      return this.grab(this.nearest(sim.stations.filter((s) => s.kind === "stove" && s.bare && s.ware === held.ware)));
    }

    // Đang dọn một bếp có đồ thừa: nồi chảo thì nhấc cả cái đi đổ, bếp khác thì lấy ra từng món rồi bỏ rác.
    if (this.purge >= 0) {
      const s = sim.stations[this.purge];
      if (held?.kind === "ing") return this.grab(trash);
      if (!held && s.contents.length > 0) return this.grab(s);
      if (s.contents.length === 0) this.purge = -1;
    }

    // Đồ cháy trên bếp: lấy ra khi rảnh tay.
    const burnt = this.stoves().find((s) => s.cookState === "burnt");
    if (burnt && !held) return this.grab(burnt);

    // Chọn đơn: giữ đơn đang làm, nếu nó đã mất thì chuyển sang đơn cùng món hoặc đơn gấp nhất.
    if (this.recipe && !sim.orders.some((o) => o.id === this.order)) {
      const alt = sim.orders.find((o) => o.recipe === this.recipe);
      if (alt) this.order = alt.id;
      else this.recipe = null;
    }
    if (!this.recipe) {
      if (sim.orders.length === 0) return this.pause(-1, () => sim.orders.length > 0, 0.5);
      const next = sim.orders.reduce((a, b) => (b.t < a.t ? b : a));
      this.recipe = next.recipe;
      this.order = next.id;
    }
    const need = RECIPES[this.recipe].contents;

    const plate = this.findPlate();
    if (plate && plate.item.contents.some((p) => !need.some((q) => same(p, q)))) {
      // Đĩa của đơn cũ không dùng lại được: đổ bỏ.
      return plate.at ? this.grab(plate.at) : this.grab(trash);
    }
    const missing = need.filter((q) => !plate?.item.contents.some((p) => same(p, q)));

    // Đang cầm một nguyên liệu: đưa nó đi nốt chặng đường của mình.
    if (held?.kind === "ing") {
      const q = missing.find((m) => m.ing === held.ing);
      if (!q) return this.grab(trash);
      const def = INGS[held.ing];
      const mustPrep = q.state === "chopped" || (q.state === "cooked" && def.cookFrom === "chopped");
      if (held.state === "raw" && mustPrep) {
        const prep = this.kind(def.prep!.at, (s) => !s.item);
        if (!prep) return this.pause();
        const done = () => prep.item?.kind === "ing" && prep.item.state === "chopped";
        return [{ kind: "work", station: prep.id, until: done }, { kind: "grab", station: prep.id }];
      }
      if (q.state === "cooked" && held.state === def.cookFrom) {
        const ware = this.chooseWare(q, missing);
        return ware ? this.grab(ware) : this.pause();
      }
      if (held.state === q.state) {
        if (plate?.at) return this.grab(plate.at);
        // Chưa có đĩa: xếp thẳng lên một cái đĩa sạch ở giá.
        return this.grab(this.kind("rack", (s) => s.clean > 0));
      }
      return this.grab(trash);
    }

    // Chưa có đĩa: lấy đĩa sạch, hết thì đi rửa.
    if (!plate) {
      const rack = this.kind("rack", (s) => s.clean > 0);
      if (rack) return this.grab(rack);
      const sink = this.kind("sink", (s) => s.dirty > 0);
      if (sink) return [{ kind: "work", station: sink.id, until: () => sink.dirty === 0 }];
      const ret = this.kind("return", (s) => s.item?.kind === "dirty");
      if (ret) return this.grab(ret);
      return this.pause(-1, () => false, 0.5);
    }

    const pickUp: Task[] = plate.at ? [{ kind: "grab", station: plate.at.id }] : [];

    // Bếp đã chín: múc ra đĩa ngay, bếp nào sắp khét thì múc trước.
    const ready = this.stoves()
      .filter((s) => s.cookState === "done" && s.contents.every((c) => missing.some((m) => same(m, c))) && canPlate(menu, plate.item.contents, s.contents))
      .sort((a, b) => this.burnLeft(a) - this.burnLeft(b));
    if (ready.length) return [...pickUp, { kind: "grab", station: ready[0].id }];

    if (missing.length === 0) return [...pickUp, ...this.grab(this.kind("window"))];

    // Còn thiếu món: đặt đĩa xuống một bàn trống rồi đi lấy nguyên liệu.
    if (!plate.at) return this.grab(this.kind("counter", (s) => !s.item));

    // Bếp còn đồ của đơn cũ: dọn sạch.
    const stale = this.stoves().find((s) => s.contents.length > 0 && s.cookState !== "burnt" && s.contents.some((c) => !missing.some((m) => m.ing === c.ing)));
    if (stale) {
      this.purge = stale.id;
      return this.grab(stale);
    }
    // Nguyên liệu nằm dở trên thớt hay trên bàn: cầm lên, phần còn lại ở trên sẽ lo.
    const loose = this.nearest(sim.stations.filter((s) => (isPrepKind(s.kind) || s.kind === "counter") && s.item?.kind === "ing"));
    if (loose) return this.grab(loose);

    const cooking = (ing: string) => this.stoves().some((s) => s.contents.some((c) => c.ing === ing));
    const todo = missing.filter((m) => !cooking(m.ing));

    // Máy xay và lò than đã đủ đồ thì bật máy / đứng quạt.
    for (const s of this.stoves()) {
      const ware = WARES[s.ware!];
      if (ware.drive === "auto" || s.contents.length === 0) continue;
      if (s.cookState !== "idle" && !(ware.drive === "work" && s.cookState === "cooking")) continue;
      const more = todo.some((m) => m.state === "cooked" && INGS[m.ing].cookIn.includes(s.ware!) && s.contents.length < ware.cap);
      if (more) continue;
      return [{ kind: "work", station: s.id, until: ware.drive === "press" ? () => s.cookState !== "idle" : () => s.cookState === "done" || s.contents.length === 0 }];
    }

    // Bắt đầu phần kế tiếp: đồ nấu lâu và lành trước, đồ sống kế đó, đồ dễ khét sau cùng.
    const rank = (m: Portion) => {
      if (m.state !== "cooked") return 1;
      const ware = this.chooseWare(m, missing);
      if (!ware) return 9;
      const def = WARES[ware.ware!];
      const risky = def.burnTime > 0 && def.burnTime < 8;
      return risky ? 2 : 0 - def.cookTime / 100;
    };
    const next = todo
      .map((m) => ({ m, r: rank(m) }))
      .filter((x) => x.r < 9)
      .sort((a, b) => a.r - b.r)[0];
    if (next) return this.grab(this.kind("crate", (s) => s.ing === next.m.ing));

    // Mọi thứ đã lên bếp: đứng chờ cạnh bếp sắp chín nhất.
    const pending = this.stoves()
      .filter((s) => s.contents.length > 0 && s.cookState !== "done" && s.cookState !== "burnt")
      .sort((a, b) => WARES[a.ware!].cookTime - a.cook - (WARES[b.ware!].cookTime - b.cook))[0];
    if (pending) return this.pause(pending.id, () => pending.cookState === "done" || pending.cookState === "burnt" || pending.contents.length === 0, 1);
    return this.pause();
  }

  private burnLeft(s: Station) {
    const ware = WARES[s.ware!];
    return ware.burnTime > 0 ? ware.cookTime + ware.burnTime - s.cook : Infinity;
  }
}

export interface BotRun {
  score: number;
  served: number;
  failed: number;
  seconds: number;
}

/** Cho bot chơi một mình tới hết màn (hoặc tới khi `until` đúng). */
export function runBot(sim: Sim, opts: { until?: () => boolean; maxSeconds?: number } = {}): BotRun {
  const bot = new Bot(sim);
  const dt = 1 / 60;
  const max = Math.round((opts.maxSeconds ?? sim.level.time + 5) * 60);
  let ticks = 0;
  while (!sim.over && ticks < max && !opts.until?.()) {
    sim.step(dt, [bot.step(), NONE]);
    sim.events.length = 0;
    ticks++;
  }
  return { score: sim.score, served: sim.stats.served, failed: sim.stats.failed, seconds: ticks * dt };
}
