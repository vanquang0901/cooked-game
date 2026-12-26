/**
 * Toàn bộ âm thanh được tổng hợp bằng Web Audio, không dùng file nào:
 * không lo bản quyền, không tốn băng thông, và nhạc đổi nhịp được theo tình huống.
 */

export type SfxName =
  | "click"
  | "pickup"
  | "place"
  | "nope"
  | "chop"
  | "chopDone"
  | "wash"
  | "washDone"
  | "addWare"
  | "cookDone"
  | "burn"
  | "alarm"
  | "serve"
  | "expire"
  | "order"
  | "throw"
  | "land"
  | "dash"
  | "chaos"
  | "thief"
  | "bonk"
  | "tick"
  | "whistle"
  | "star"
  | "go"
  | "flipWait"
  | "flip"
  | "blend"
  | "fan"
  | "warn"
  | "spin"
  | "splash"
  | "freeze"
  | "fixed";

const PENTA = [0, 2, 4, 7, 9];
const BASS = [0, 9, 5, 7];
// Hai câu nhạc xen kẽ, mỗi câu 16 nốt móc kép. -1 là nghỉ.
const PHRASES = [
  [4, -1, 3, 4, -1, 2, 3, -1, 4, 3, 2, -1, 0, -1, 2, -1],
  [2, 3, 4, -1, 5, -1, 4, 3, 2, -1, 3, 2, 0, -1, -1, 1],
  [4, -1, 3, 4, -1, 2, 3, -1, 4, 5, 6, -1, 5, -1, 4, -1],
  [7, -1, 6, 5, 4, -1, 3, 2, 3, -1, 2, 1, 0, -1, -1, -1],
];

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private fx: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private sizzleGain: GainNode | null = null;
  private muted = false;
  private playing = false;
  private nextNote = 0;
  private stepIndex = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  tempo = 112;

  /** Trình duyệt chỉ cho phát tiếng sau một thao tác của người dùng. */
  unlock() {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ctx.destination);
      this.music = ctx.createGain();
      this.music.gain.value = 0.16;
      this.music.connect(this.master);
      this.fx = ctx.createGain();
      this.fx.gain.value = 0.55;
      this.fx.connect(this.master);

      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Tiếng xèo xèo chạy nền, âm lượng theo số chảo đang nấu.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 5200;
      bp.Q.value = 0.6;
      this.sizzleGain = ctx.createGain();
      this.sizzleGain.gain.value = 0;
      src.connect(bp).connect(this.sizzleGain).connect(this.fx);
      src.start();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  setSizzle(level: number) {
    if (this.sizzleGain && this.ctx) this.sizzleGain.gain.setTargetAtTime(Math.min(0.1, level * 0.045), this.ctx.currentTime, 0.15);
  }

  private tone(freq: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number; at?: number; out?: GainNode | null } = {}) {
    const ctx = this.ctx;
    const out = opts.out ?? this.fx;
    if (!ctx || !out) return;
    const t = ctx.currentTime + (opts.at ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? "triangle";
    osc.frequency.setValueAtTime(freq, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const vol = opts.vol ?? 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private hiss(dur: number, opts: { freq?: number; to?: number; q?: number; vol?: number; type?: BiquadFilterType; at?: number; out?: GainNode | null } = {}) {
    const ctx = this.ctx;
    const out = opts.out ?? this.fx;
    if (!ctx || !out || !this.noise) return;
    const t = ctx.currentTime + (opts.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loopStart = Math.random() * 0.5;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? "bandpass";
    f.frequency.setValueAtTime(opts.freq ?? 2000, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    const vol = opts.vol ?? 0.3;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  play(name: SfxName, n = 0) {
    if (!this.ctx) return;
    switch (name) {
      case "click":
        this.tone(660, 0.05, { vol: 0.2 });
        break;
      case "pickup":
        this.tone(520, 0.08, { to: 820, vol: 0.22 });
        break;
      case "place":
        this.tone(420, 0.08, { to: 260, vol: 0.22 });
        break;
      case "nope":
        this.tone(170, 0.1, { type: "square", vol: 0.09 });
        this.tone(140, 0.12, { type: "square", vol: 0.09, at: 0.1 });
        break;
      case "chop":
        this.hiss(0.05, { freq: 2600, q: 0.8, vol: 0.3 });
        this.tone(190, 0.06, { to: 110, vol: 0.3, type: "sine" });
        break;
      case "chopDone":
        this.tone(880, 0.09, { vol: 0.2 });
        this.tone(1320, 0.14, { vol: 0.2, at: 0.07 });
        break;
      case "wash":
        this.hiss(0.16, { freq: 900, to: 2200, q: 0.7, vol: 0.14 });
        break;
      case "washDone":
        this.tone(1568, 0.25, { type: "sine", vol: 0.18 });
        this.tone(2093, 0.3, { type: "sine", vol: 0.14, at: 0.06 });
        break;
      case "addWare":
        this.hiss(0.3, { freq: 4500, q: 0.5, vol: 0.2 });
        this.tone(300, 0.08, { to: 200, vol: 0.15 });
        break;
      case "cookDone":
        [1046, 1318, 1568].forEach((f, i) => this.tone(f, 0.22, { type: "sine", vol: 0.2, at: i * 0.08 }));
        break;
      case "burn":
        this.hiss(0.6, { freq: 900, to: 200, q: 0.4, vol: 0.3, type: "lowpass" });
        this.tone(220, 0.5, { to: 60, type: "sawtooth", vol: 0.16 });
        break;
      case "alarm":
        this.tone(1250, 0.07, { type: "square", vol: 0.07 });
        this.tone(1250, 0.07, { type: "square", vol: 0.07, at: 0.12 });
        break;
      case "serve":
        [1318, 1760, 2093, 2637].forEach((f, i) => this.tone(f, 0.2, { type: "sine", vol: 0.2, at: i * 0.06 }));
        this.hiss(0.12, { freq: 7000, q: 2, vol: 0.12, at: 0.05 });
        break;
      case "expire":
        this.tone(420, 0.45, { to: 140, type: "sawtooth", vol: 0.14 });
        break;
      case "order":
        this.tone(660, 0.1, { vol: 0.14 });
        this.tone(880, 0.14, { vol: 0.14, at: 0.09 });
        break;
      case "throw":
        this.hiss(0.22, { freq: 500, to: 2600, q: 1.2, vol: 0.22 });
        break;
      case "land":
        this.tone(140, 0.09, { to: 80, type: "sine", vol: 0.3 });
        break;
      case "dash":
        this.hiss(0.16, { freq: 1800, to: 500, q: 0.8, vol: 0.16 });
        break;
      case "chaos":
        for (let i = 0; i < 4; i++) this.tone(i % 2 ? 940 : 700, 0.14, { type: "square", vol: 0.1, at: i * 0.15 });
        this.tone(1400, 0.4, { to: 300, type: "sawtooth", vol: 0.08, at: 0.6 });
        break;
      case "thief":
        [830, 740, 660, 587, 494].forEach((f, i) => this.tone(f, 0.09, { vol: 0.16, at: i * 0.08 }));
        break;
      case "bonk":
        this.tone(320, 0.18, { to: 90, type: "sine", vol: 0.4 });
        this.hiss(0.1, { freq: 1200, q: 0.6, vol: 0.2 });
        this.tone(1500, 0.3, { to: 900, type: "sine", vol: 0.1, at: 0.1 });
        break;
      case "tick":
        this.tone(1000, 0.04, { type: "square", vol: 0.1 });
        break;
      case "whistle":
        for (let i = 0; i < 6; i++) this.tone(i % 2 ? 2300 : 2050, 0.09, { type: "sine", vol: 0.16, at: i * 0.08 });
        break;
      case "star":
        this.tone(880 * Math.pow(1.26, n), 0.35, { type: "sine", vol: 0.25 });
        this.tone(1760 * Math.pow(1.26, n), 0.4, { type: "sine", vol: 0.12, at: 0.04 });
        break;
      case "go":
        this.tone(n > 0 ? 660 : 1046, n > 0 ? 0.14 : 0.4, { vol: 0.22 });
        break;
      case "flipWait":
        // Hai tiếng "ting ting" gọi người tới lật vỉ.
        this.tone(1175, 0.09, { type: "sine", vol: 0.2 });
        this.tone(1568, 0.14, { type: "sine", vol: 0.2, at: 0.1 });
        break;
      case "flip":
        this.tone(300, 0.1, { to: 620, vol: 0.2 });
        this.hiss(0.35, { freq: 5200, q: 0.5, vol: 0.22, at: 0.06 });
        break;
      case "blend":
        // Máy xay rú lên rồi giữ đều.
        this.tone(140, 0.7, { to: 420, type: "sawtooth", vol: 0.1 });
        this.hiss(0.7, { freq: 1200, to: 3200, q: 1.5, vol: 0.14 });
        break;
      case "fan":
        this.hiss(0.14, { freq: 700, to: 1600, q: 0.7, vol: 0.1 });
        break;
      case "warn":
        // Ba tiếng gõ mõ dồn dập: bếp sắp đổi khác.
        for (let i = 0; i < 3; i++) this.tone(620, 0.07, { type: "square", vol: 0.12, at: i * 0.16 });
        break;
      case "spin":
        this.hiss(0.3, { freq: 400, to: 2400, q: 0.9, vol: 0.2 });
        this.tone(110, 0.16, { to: 70, type: "sine", vol: 0.35, at: 0.42 });
        break;
      case "splash":
        this.hiss(0.6, { freq: 900, to: 300, q: 0.5, vol: 0.26, type: "lowpass" });
        this.hiss(0.25, { freq: 3200, q: 0.8, vol: 0.12, at: 0.05 });
        break;
      case "freeze":
        [1760, 2093, 2637, 3136].forEach((f, i) => this.tone(f, 0.22, { type: "sine", vol: 0.1, at: i * 0.06 }));
        break;
      case "fixed":
        this.tone(900, 0.05, { type: "square", vol: 0.14 });
        this.tone(660, 0.1, { vol: 0.2, at: 0.08 });
        this.tone(990, 0.22, { vol: 0.2, at: 0.18 });
        break;
    }
  }

  // ---------------------------------------------------------------- nhạc

  startMusic() {
    if (!this.ctx || this.playing) return;
    this.playing = true;
    this.stepIndex = 0;
    this.nextNote = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 60);
  }

  stopMusic() {
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    while (this.nextNote < ctx.currentTime + 0.18) {
      this.playStep(this.stepIndex, this.nextNote - ctx.currentTime);
      this.nextNote += 60 / this.tempo / 4;
      this.stepIndex++;
    }
  }

  private playStep(i: number, at: number) {
    const bar = Math.floor(i / 16) % 4;
    const s = i % 16;
    const root = 261.63; // Đô
    const deg = PHRASES[bar][s];
    if (deg >= 0) {
      const oct = Math.floor(deg / 5);
      const semi = PENTA[deg % 5] + oct * 12;
      this.tone(root * 2 * Math.pow(2, semi / 12), 0.16, { type: "square", vol: 0.1, at, out: this.music });
    }
    if (s % 4 === 0 || s === 10) {
      const b = root / 2 * Math.pow(2, (BASS[bar] - (BASS[bar] > 6 ? 12 : 0)) / 12);
      this.tone(b, 0.22, { type: "triangle", vol: 0.5, at, out: this.music });
    }
    if (s % 8 === 0) this.tone(130, 0.12, { to: 50, type: "sine", vol: 0.5, at, out: this.music });
    if (s % 4 === 2) this.hiss(0.04, { freq: 8000, q: 1, vol: 0.2, type: "highpass", at, out: this.music });
    if (s % 8 === 4) this.hiss(0.09, { freq: 2200, q: 0.7, vol: 0.22, at, out: this.music });
  }

  dispose() {
    this.stopMusic();
    void this.ctx?.close();
    this.ctx = null;
  }
}
