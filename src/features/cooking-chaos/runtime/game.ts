import { Sfx } from "../audio/sfx";
import { CHAOS_INFO, LEVELS } from "../data/levels";
import { WARES } from "../data/ingredients";
import { loadSave, starsOf, writeSave, type SaveData } from "../progress";
import { CHEF_SKINS, PLAYER_CSS } from "../render/characters";
import { bakeIcons } from "../render/icons";
import { ui } from "../render/kit";
import { Stage } from "../render/stage";
import { Sim } from "../sim/world";
import { hud, type Mode, type Result } from "../store";
import type { ChefInput, SimEvent } from "../types";
import { Input, keyLabels } from "./input";
import { Overlay } from "./overlay";

const STEP = 1 / 60;

/**
 * Bộ điều phối: nối mô phỏng, hình, tiếng, phím bấm và HUD lại với nhau.
 * React chỉ gọi các hàm công khai ở đây (bắt đầu màn, tạm dừng...) và đọc kho `hud`.
 */
export class Game {
  private canvas: HTMLCanvasElement;
  private stage: Stage;
  private sfx = new Sfx();
  private input = new Input();
  private overlay: Overlay;
  private sim: Sim | null = null;
  private save: SaveData;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private hudT = 0;
  private alarmT = 0;
  private countdown = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private observer: ResizeObserver;
  private disposed = false;

  constructor(
    private host: HTMLElement,
    overlayEl: HTMLElement,
  ) {
    ui.font = getComputedStyle(host).fontFamily || ui.font;
    this.canvas = document.createElement("canvas");
    Object.assign(this.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" });
    host.prepend(this.canvas);

    const icons = bakeIcons();
    this.stage = new Stage(this.canvas, icons);
    this.overlay = new Overlay(overlayEl);
    this.save = loadSave();
    this.sfx.setMuted(this.save.muted);

    this.input.attach();
    this.input.onPause = () => this.togglePause();
    this.input.onMute = () => this.toggleMute();
    document.addEventListener("visibilitychange", this.onVisibility);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();

    hud.set({
      icons: icons.url,
      progress: this.save.progress,
      mode: this.save.mode,
      skins: this.save.skins,
      muted: this.save.muted,
      levelIndex: this.firstOpenLevel(),
      screen: "menu",
    });
    this.attract(hud.get().levelIndex);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------- điều hướng

  private firstOpenLevel() {
    let i = 0;
    while (i < LEVELS.length - 1 && starsOf(this.save.progress, LEVELS[i].id) > 0) i++;
    return i;
  }

  private persist() {
    const s = hud.get();
    this.save = { progress: s.progress, mode: s.mode, skins: s.skins, muted: s.muted };
    writeSave(this.save);
  }

  /** Dựng một màn làm phông nền cho menu: bếp có sẵn, các đầu bếp đứng nhún nhảy. */
  private attract(levelIndex: number) {
    const s = hud.get();
    this.overlay.clear();
    this.sim = new Sim({ level: LEVELS[levelIndex], skins: s.mode === "duo" ? [...s.skins] : [s.skins[0]] });
    this.stage.load(this.sim);
    this.input.enabled = false;
    this.sfx.setSizzle(0);
  }

  click() {
    this.sfx.unlock();
    this.sfx.play("click");
  }

  openMap() {
    this.click();
    hud.set({ screen: "map" });
  }

  backToMenu() {
    this.click();
    hud.set({ screen: "menu" });
  }

  setMode(mode: Mode) {
    this.click();
    if (hud.get().mode === mode) return;
    hud.set({ mode });
    this.persist();
    this.attract(hud.get().levelIndex);
  }

  cycleSkin(player: number, dir = 1) {
    this.click();
    const skins: [string, string] = [...hud.get().skins];
    let i = CHEF_SKINS.indexOf(skins[player]);
    do {
      i = (i + dir + CHEF_SKINS.length) % CHEF_SKINS.length;
    } while (CHEF_SKINS[i] === skins[1 - player]);
    skins[player] = CHEF_SKINS[i];
    hud.set({ skins });
    this.persist();
    this.attract(hud.get().levelIndex);
  }

  selectLevel(index: number) {
    this.click();
    hud.set({ levelIndex: index, screen: "intro" });
    this.attract(index);
  }

  closeIntro() {
    this.click();
    hud.set({ screen: "map" });
  }

  startLevel() {
    this.sfx.unlock();
    const s = hud.get();
    this.clearTimers();
    this.overlay.clear();
    this.sim = new Sim({
      level: LEVELS[s.levelIndex],
      skins: s.mode === "duo" ? [...s.skins] : [s.skins[0]],
      seed: (Date.now() & 0xfffffff) + s.levelIndex * 7919,
    });
    this.stage.load(this.sim);
    this.input.mode = s.mode;
    this.input.flush();
    this.input.enabled = false;
    this.acc = 0;
    this.countdown = 3.4;
    this.sfx.tempo = 112;
    hud.set({ screen: "countdown", countdown: 3, result: null, goals: this.sim.starThresholds(), chaos: null });
    this.pushHud();
    this.sfx.play("go", 3);
  }

  togglePause() {
    const screen = hud.get().screen;
    if (screen === "playing") {
      this.input.enabled = false;
      this.sfx.stopMusic();
      this.sfx.setSizzle(0);
      this.sfx.play("click");
      hud.set({ screen: "paused" });
    } else if (screen === "paused") {
      this.resume();
    }
  }

  resume() {
    if (hud.get().screen !== "paused") return;
    this.click();
    this.input.flush();
    this.input.enabled = true;
    this.sfx.startMusic();
    hud.set({ screen: "playing" });
  }

  retry() {
    this.click();
    this.sfx.stopMusic();
    this.startLevel();
  }

  next() {
    const s = hud.get();
    if (s.levelIndex >= LEVELS.length - 1) return this.quit();
    this.click();
    hud.set({ levelIndex: s.levelIndex + 1, screen: "intro", result: null });
    this.attract(s.levelIndex + 1);
  }

  quit() {
    this.click();
    this.clearTimers();
    this.sfx.stopMusic();
    hud.set({ screen: "map", result: null, chaos: null });
    this.attract(hud.get().levelIndex);
  }

  toggleMute() {
    const muted = !hud.get().muted;
    this.sfx.unlock();
    this.sfx.setMuted(muted);
    hud.set({ muted });
    this.persist();
  }

  private onVisibility = () => {
    if (document.hidden && hud.get().screen === "playing") this.togglePause();
  };

  private clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  private resize() {
    const r = this.host.getBoundingClientRect();
    this.stage.resize(r.width, r.height);
  }

  // --------------------------------------------------------------- vòng lặp

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const screen = hud.get().screen;
    const sim = this.sim;

    if (screen === "countdown") {
      const before = Math.ceil(this.countdown - 0.4);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown - 0.4);
      if (after !== before) {
        hud.set({ countdown: Math.max(0, after) });
        this.sfx.play("go", Math.max(0, after));
      }
      if (this.countdown <= 0) {
        hud.set({ screen: "playing", countdown: -1 });
        this.input.flush();
        this.input.enabled = true;
        this.sfx.startMusic();
      }
    }

    if (screen === "playing" && sim) {
      this.acc += dt;
      let first = true;
      let inputs: ChefInput[] = [];
      while (this.acc >= STEP) {
        if (first) {
          inputs = sim.chefs.map((c) => this.input.read(c.id));
          first = false;
        } else {
          inputs = inputs.map((i) => ({ ...i, grab: false, work: false, dash: false }));
        }
        sim.step(STEP, inputs);
        this.acc -= STEP;
        if (sim.events.length) {
          this.onEvents(sim.events, sim);
          sim.events.length = 0;
        }
        if (sim.over) break;
      }
      this.ambient(sim, dt);
    }

    const idle = screen === "menu" || screen === "map" || screen === "intro";
    this.stage.frame(dt, sim, { idle });
    this.updatePrompts(sim, screen === "playing");
    this.overlay.update(dt, (x, y, z) => this.stage.project(x, y, z));

    this.hudT -= dt;
    if (this.hudT <= 0 && sim && (screen === "playing" || screen === "countdown")) {
      this.hudT = 0.1;
      this.pushHud();
    }
  };

  private pushHud() {
    const sim = this.sim;
    if (!sim) return;
    hud.set({
      time: sim.time,
      score: sim.score,
      combo: sim.combo,
      orders: sim.orders.map((o) => ({ id: o.id, recipe: o.recipe, frac: Math.max(0, o.t / o.total), vip: o.vip })),
      plates: sim.plateCounts(),
      chaos: sim.chaos ? { id: sim.chaos.id, frac: Math.max(0, sim.chaos.t / sim.chaos.total) } : null,
    });
  }

  private updatePrompts(sim: Sim | null, active: boolean) {
    const mode = hud.get().mode;
    if (!sim) return;
    sim.chefs.forEach((chef, i) => {
      const parts: [string, string][] = [];
      if (active) {
        const keys = keyLabels(mode, i);
        if (chef.promptGrab) parts.push([keys.grab, chef.promptGrab]);
        if (chef.promptWork) parts.push([keys.work, chef.promptWork]);
      }
      this.overlay.prompt(i, parts, PLAYER_CSS[i]);
      // Bong bóng gợi ý không được che thứ đang thao tác: trạm ở phía trên màn hình thì
      // bong bóng nằm dưới chân đầu bếp, còn lại thì nổi trên đầu.
      const t = chef.target;
      const tz = t?.type === "station" ? sim.stations[t.id].r + 0.5 : t ? chef.z + Math.cos(chef.dir) : chef.z;
      const below = tz < chef.z - 0.4;
      const project = (x: number, y: number, z: number) => this.stage.project(x, y, z);
      if (below) this.overlay.placePrompt(i, chef.x, 0, chef.z + 0.62, project, true);
      else this.overlay.placePrompt(i, chef.x, 2.0, chef.z, project, false);
    });
  }

  /** Âm thanh nền phụ thuộc trạng thái: tiếng xèo, còi báo sắp khét, nhịp nhạc. */
  private ambient(sim: Sim, dt: number) {
    let cooking = 0;
    let danger = false;
    for (const s of sim.stations) {
      if (s.kind !== "stove" || s.contents.length === 0) continue;
      if (s.cookState === "cooking" || s.cookState === "done") cooking++;
      if (s.cookState === "done") {
        const ware = WARES[s.ware!];
        if ((s.cook - ware.cookTime) / ware.burnTime > 0.5) danger = true;
      }
    }
    this.sfx.setSizzle(cooking);
    this.alarmT -= dt;
    if (danger && this.alarmT <= 0) {
      this.alarmT = 0.55;
      this.sfx.play("alarm");
    }
    this.sfx.tempo = sim.chaos?.id === "rush" ? 134 : sim.time < 30 ? 126 : 112;
  }

  private onEvents(events: SimEvent[], sim: Sim) {
    this.stage.handle(events, sim);
    let refresh = false;
    for (const e of events) {
      switch (e.type) {
        case "pickup":
        case "plateUp":
        case "catch":
          this.sfx.play("pickup");
          break;
        case "place":
        case "plateReturn":
        case "trash":
          this.sfx.play("place");
          break;
        case "nope": {
          this.sfx.play("nope");
          const c = sim.chefs[e.chef];
          if (e.msg) this.overlay.float(e.msg, c.x, 2.4, c.z, "bad", 20);
          break;
        }
        case "chop":
          this.sfx.play("chop");
          break;
        case "chopDone":
          this.sfx.play("chopDone");
          break;
        case "wash":
          this.sfx.play("wash");
          break;
        case "washDone":
          this.sfx.play("washDone");
          refresh = true;
          break;
        case "addWare":
          this.sfx.play("addWare");
          break;
        case "cookDone":
          this.sfx.play("cookDone");
          break;
        case "burn": {
          this.sfx.play("burn");
          const s = sim.stations[e.station];
          this.overlay.float("Khét rồi!", s.c + 0.5, 2.0, s.r + 0.5, "bad", 22);
          break;
        }
        case "serve": {
          this.sfx.play("serve");
          this.overlay.float(`+${e.amount}k`, e.x, 1.9, e.z, "gold", e.vip ? 40 : 32);
          if (e.tip > 0) this.overlay.float(`tip +${e.tip}k`, e.x, 1.9, e.z, "good", 20, 0.2, 30);
          if (e.combo >= 2) this.overlay.float(`Chuỗi x${e.combo}!`, e.x, 1.9, e.z, "info", 20, 0.4, 56);
          refresh = true;
          break;
        }
        case "expire":
          this.sfx.play("expire");
          refresh = true;
          break;
        case "orderNew":
          this.sfx.play("order");
          refresh = true;
          break;
        case "throw":
          this.sfx.play("throw");
          break;
        case "land":
          this.sfx.play("land");
          break;
        case "dash":
          this.sfx.play("dash");
          break;
        case "chaosStart":
          this.sfx.play(e.id === "thief" ? "thief" : "chaos");
          hud.set({ chaosSeq: hud.get().chaosSeq + 1 });
          refresh = true;
          break;
        case "chaosEnd":
          refresh = true;
          break;
        case "thiefGrab":
          this.sfx.play("thief");
          this.overlay.float("Chôm được rồi nha!", e.x, 2.0, e.z, "bad", 20);
          break;
        case "thiefHit":
          this.sfx.play("bonk");
          this.overlay.float(`Đuổi được trộm! +${e.bonus}k`, e.x, 2.1, e.z, "gold", 24);
          break;
        case "tick":
          this.sfx.play("tick");
          break;
        case "end":
          this.finish(sim);
          return;
      }
    }
    if (refresh) {
      this.hudT = 0.1;
      this.pushHud();
    }
  }

  private finish(sim: Sim) {
    this.input.enabled = false;
    this.sfx.stopMusic();
    this.sfx.setSizzle(0);
    this.sfx.play("whistle");
    this.pushHud();
    const s = hud.get();
    const level = sim.level;
    const stars = sim.starsFor(sim.score);
    const prev = s.progress[s.mode][level.id];
    const best = Math.max(prev?.best ?? 0, sim.score);
    const progress = {
      ...s.progress,
      [s.mode]: { ...s.progress[s.mode], [level.id]: { stars: Math.max(prev?.stars ?? 0, stars), best } },
    };
    const result: Result = {
      score: sim.score,
      stars,
      goals: sim.starThresholds(),
      served: sim.stats.served,
      failed: sim.stats.failed,
      tips: sim.stats.tips,
      bestCombo: sim.stats.bestCombo,
      thiefScared: sim.stats.thiefScared,
      best,
      newBest: sim.score > (prev?.best ?? 0) && sim.score > 0,
      hasNext: s.levelIndex < LEVELS.length - 1 && starsOf(progress, level.id) > 0,
    };
    hud.set({ screen: "results", result, progress, chaos: null });
    this.persist();
    for (let i = 0; i < stars; i++) {
      this.timers.push(setTimeout(() => this.sfx.play("star", i), 900 + i * 420));
    }
  }

  /** Tên và mô tả sự kiện hỗn loạn đang diễn ra, cho banner. */
  static chaosInfo = CHAOS_INFO;

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.clearTimers();
    this.observer.disconnect();
    this.input.detach();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.overlay.clear();
    this.sfx.dispose();
    this.stage.dispose();
    this.stage.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
