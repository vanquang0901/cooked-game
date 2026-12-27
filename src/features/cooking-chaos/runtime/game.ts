import { Sfx } from "../audio/sfx";
import { landLevels, nextInLand } from "../data/lands";
import { CHAOS_INFO, LEVELS, ZONE_INFO } from "../data/levels";
import { INGS, WARES } from "../data/ingredients";
import { GuestView } from "../net/guest";
import { InputSender, RemoteInput, SNAP_HZ, makeRoomCode, normalizeRoomCode, type RoomState, type SnapMsg } from "../net/protocol";
import { Room, type CloseReason, type Role } from "../net/room";
import { encodeSnapshot } from "../net/snapshot";
import { LocalTransport, roomTopic, type Transport } from "../net/transport";
import { loadSave, starsOf, writeSave, type SaveData } from "../progress";
import { CHEF_SKINS, PLAYER_CSS } from "../render/characters";
import { bakeIcons } from "../render/icons";
import { ui } from "../render/kit";
import { Stage } from "../render/stage";
import { Sim } from "../sim/world";
import { NET_OFF, hud, recordKey, type Mode, type NetHud, type Result, type Screen } from "../store";
import type { ChefInput, LandId, SimEvent } from "../types";
import { Voice } from "../voice/voice";
import { Input, keyLabels } from "./input";
import { Overlay } from "./overlay";
import { frameGap, frozen, targetFps } from "./pacing";

const STEP = 1 / 60;
const COUNTDOWN = 3.4;
/** Khoảng cách giữa hai snapshot chủ phòng gửi cho khách (giây). */
const SNAP_DT = 1 / SNAP_HZ;

const noEdges = (i: ChefInput): ChefInput => ({ ...i, grab: false, work: false, dash: false });

const CLOSE_TEXT: Record<CloseReason, string> = {
  "not-found": "Không thấy phòng này. Kiểm tra lại mã, hoặc nhờ bạn mình tạo phòng mới nhé.",
  full: "Phòng này đã đủ 2 người rồi.",
  version: "Hai máy đang chạy hai phiên bản game khác nhau. Cả hai cùng tải lại trang rồi thử lại nhé.",
  "host-left": "Chủ phòng đã rời phòng.",
  "host-lost": "Mất kết nối với chủ phòng.",
  error: "Không kết nối được tới máy chủ phòng chơi. Kiểm tra mạng rồi thử lại nhé.",
};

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
  /** Màn hình của khung hình vừa vẽ, để biết lúc nào vừa chuyển màn. */
  private paced: Screen = "boot";
  /** Theo dõi tỉ lệ điểm ảnh của màn hình: nó đổi khi kéo cửa sổ sang màn khác hoặc phóng to trang. */
  private dprQuery: MediaQueryList | null = null;
  private acc = 0;
  private hudT = 0;
  private alarmT = 0;
  private countdown = 0;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private observer: ResizeObserver;
  private disposed = false;

  // Chơi online. `room` khác null từ lúc bắt đầu tạo/vào phòng cho tới khi rời.
  private room: Room | null = null;
  /** Tăng mỗi lần tạo, vào hoặc rời phòng, để bỏ qua kết quả của thao tác cũ còn dang dở. */
  private roomTicket = 0;
  /** Voice của phòng đang ở. Sống cùng `room`, từ phòng chờ tới hết trận. */
  private voice: Voice | null = null;
  /** (Khách) lớp dự đoán và nội suy của trận đang chơi. */
  private view: GuestView | null = null;
  /** (Chủ phòng) phím bấm của khách. */
  private remote = new RemoteInput();
  /** (Khách) bộ gom phím bấm để gửi lên chủ phòng. */
  private sender = new InputSender();
  private sendDt = 0;
  private snapT = 0;
  /** (Khách) mốc thời gian trong trận của snapshot mới nhất đã nhận. */
  private snapAt = -1;
  /** (Chủ phòng) sự kiện chờ gửi kèm snapshot kế tiếp. */
  private outbox: SimEvent[] = [];
  /** (Khách) snapshot mới nhất chưa chép vào Sim, và các sự kiện chưa phát. */
  private pendingSnap: SnapMsg | null = null;
  private inbox: SimEvent[] = [];
  /** Trận online đang chơi trên máy này, và trận đã chấm điểm xong. */
  private round = 0;
  private finishedRound = -1;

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

    this.input.attach(host);
    this.input.onPause = () => this.togglePause();
    this.input.onMute = () => this.toggleMute();
    this.input.onMic = () => this.toggleMic();
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.watchDpr();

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

  /** Các đầu bếp có mặt trong bếp, tùy chế độ chơi. */
  private simSkins(): string[] {
    const s = hud.get();
    if (s.mode === "duo") return [...s.skins];
    const room = this.joined;
    if (room && (room.role === "guest" || room.peer)) return [...room.state.skins];
    return [s.skins[0]];
  }

  /** Dựng một màn làm phông nền cho menu: bếp có sẵn, các đầu bếp đứng nhún nhảy. */
  private attract(levelIndex: number) {
    this.overlay.clear();
    this.view = null;
    this.pendingSnap = null;
    this.sim = new Sim({ level: LEVELS[levelIndex], skins: this.simSkins() });
    this.stage.load(this.sim);
    this.input.enabled = false;
    this.sfx.setSizzle(0);
  }

  click() {
    this.sfx.unlock();
    this.sfx.play("click");
  }

  /** Từ menu vào chơi: ra bản đồ hành trình. Khách online thì tới thẳng vùng chủ phòng đang chọn. */
  openMap() {
    this.click();
    hud.set({ screen: this.canLead() ? "lands" : "map" });
  }

  /** Chọn một vùng đất: mở bản đồ của vùng, trỏ sẵn vào màn đầu tiên chưa có sao. */
  selectLand(id: LandId) {
    if (!this.canLead()) return;
    this.click();
    const list = landLevels(id);
    const progress = hud.get().progress;
    const index = list.find((i) => starsOf(progress, LEVELS[i].id) === 0) ?? list[list.length - 1] ?? 0;
    hud.set({ levelIndex: index, screen: "map" });
    this.attract(index);
    this.hostRoom?.setState({ level: index, intro: false, phase: "lobby" });
  }

  backToMenu() {
    this.click();
    hud.set({ screen: "menu" });
  }

  setMode(mode: Mode) {
    this.click();
    if (hud.get().mode === mode) return;
    // Đổi sang chơi một máy thì rời phòng online đang ở (nếu có).
    if (this.room) this.dropRoom();
    hud.set({ mode, net: NET_OFF });
    this.persist();
    this.attract(hud.get().levelIndex);
  }

  cycleSkin(player: number, dir = 1) {
    this.click();
    const s = hud.get();
    const skins: [string, string] = [...s.skins];
    // Online: mỗi người chỉ chọn đầu bếp của mình, và không trùng với người kia.
    const room = s.mode === "online" ? this.joined : null;
    const taken = room ? room.state.skins[1 - room.seat] : skins[1 - player];
    let i = CHEF_SKINS.indexOf(room ? room.state.skins[room.seat] : skins[player]);
    do {
      i = (i + dir + CHEF_SKINS.length) % CHEF_SKINS.length;
    } while (CHEF_SKINS[i] === taken);
    skins[player] = CHEF_SKINS[i];
    hud.set({ skins });
    this.persist();
    if (room) room.setSkin(CHEF_SKINS[i]);
    else this.attract(s.levelIndex);
  }

  selectLevel(index: number) {
    if (!this.canLead()) return;
    this.click();
    hud.set({ levelIndex: index, screen: "intro" });
    this.attract(index);
    this.hostRoom?.setState({ level: index, intro: true, phase: "lobby" });
  }

  closeIntro() {
    if (!this.canLead()) return;
    this.click();
    hud.set({ screen: "map" });
    this.hostRoom?.setState({ intro: false, phase: "lobby" });
  }

  startLevel() {
    const s = hud.get();
    const host = this.hostRoom;
    // Online: chỉ chủ phòng được bắt đầu, và phải đủ hai người.
    if (s.mode === "online" && !host?.peer) return;
    this.sfx.unlock();
    const seed = (Date.now() & 0xfffffff) + s.levelIndex * 7919;
    if (host) {
      this.round = host.state.round + 1;
      host.setState({ level: s.levelIndex, intro: false, phase: "countdown", round: this.round, seed, pausedBy: -1 });
    }
    this.beginRound(seed, true);
  }

  /** Dựng căn bếp của một trận mới. Chủ phòng và khách dùng chung seed nên bếp giống hệt nhau. */
  private beginRound(seed: number, countdown: boolean) {
    const s = hud.get();
    this.clearTimers();
    this.overlay.clear();
    this.sim = new Sim({ level: LEVELS[s.levelIndex], skins: this.simSkins(), seed });
    this.stage.load(this.sim);
    this.input.mode = s.mode;
    this.input.flush();
    this.input.enabled = false;
    this.acc = 0;
    this.snapT = 0;
    this.sendDt = 0;
    this.remote.reset();
    this.sender.reset();
    this.outbox = [];
    this.inbox = [];
    this.pendingSnap = null;
    this.snapAt = -1;
    const room = s.mode === "online" ? this.joined : null;
    this.view = room?.role === "guest" ? new GuestView(this.sim, room.seat) : null;
    this.sfx.tempo = 112;
    hud.set({ result: null, goals: this.sim.starThresholds(), chaos: null, twist: null });
    this.setNet({ peerLost: false });
    if (countdown) {
      this.countdown = COUNTDOWN;
      hud.set({ screen: "countdown", countdown: 3 });
      this.sfx.play("go", 3);
    } else {
      // Vào lại giữa trận: không đếm ngược nữa.
      hud.set({ screen: "playing", countdown: -1 });
      this.input.enabled = true;
      this.sfx.startMusic();
    }
    this.pushHud();
    if (room) {
      // Hai máy nhìn cùng một căn bếp: chỉ cho người chơi biết đầu bếp nào là của mình.
      const me = this.sim.chefs[room.seat];
      if (me) this.overlay.float("Bạn đây!", me.x, 2.5, me.z, "info", 26, 0.3);
    }
  }

  togglePause() {
    const screen = hud.get().screen;
    const room = hud.get().mode === "online" ? this.joined : null;
    if (room?.role === "guest") {
      // Khách không tự dừng được trận: xin chủ phòng dừng, và chỉ gỡ được lần dừng do mình xin.
      if (screen === "playing") room.requestPause(true);
      else if (screen === "paused" && room.state.pausedBy === 1) room.requestPause(false);
      return;
    }
    if (screen === "playing") this.pause(0);
    else if (screen === "paused") this.resume();
  }

  private pause(by: number) {
    this.input.enabled = false;
    this.sfx.stopMusic();
    this.sfx.setSizzle(0);
    this.sfx.play("click");
    hud.set({ screen: "paused" });
    this.hostRoom?.setState({ phase: "paused", pausedBy: by });
  }

  resume() {
    if (hud.get().screen !== "paused") return;
    const room = hud.get().mode === "online" ? this.joined : null;
    if (room?.role === "guest") {
      this.click();
      if (room.state.pausedBy === 1) room.requestPause(false);
      return;
    }
    this.click();
    this.input.flush();
    this.input.enabled = true;
    this.sfx.startMusic();
    hud.set({ screen: "playing" });
    this.setNet({ peerLost: false });
    this.hostRoom?.setState({ phase: "play", pausedBy: -1 });
  }

  retry() {
    if (!this.canLead()) return;
    this.click();
    this.sfx.stopMusic();
    this.startLevel();
  }

  next() {
    if (!this.canLead()) return;
    const s = hud.get();
    // Màn cuối của vùng đất: không có màn kế, quay về bản đồ.
    const index = nextInLand(s.levelIndex);
    if (index < 0) return this.quit();
    this.click();
    hud.set({ levelIndex: index, screen: "intro", result: null });
    this.attract(index);
    this.hostRoom?.setState({ level: index, intro: true, phase: "lobby" });
  }

  /** Rời màn vừa chơi (hoặc bản đồ vùng) để ra bản đồ hành trình chọn vùng đất khác. */
  travel() {
    if (!this.canLead()) return;
    this.click();
    const s = hud.get();
    if (s.screen !== "map") this.toMap();
    hud.set({ screen: "lands" });
    this.hostRoom?.setState({ intro: false, phase: "lobby", pausedBy: -1 });
  }

  quit() {
    // Khách không tự về bản đồ được (bản đồ do chủ phòng điều khiển): thoát trận nghĩa là rời phòng.
    if (!this.canLead()) return this.leaveRoom();
    this.click();
    this.toMap();
    this.hostRoom?.setState({ intro: false, phase: "lobby", pausedBy: -1 });
  }

  private toMap() {
    this.clearTimers();
    this.sfx.stopMusic();
    hud.set({ screen: "map", result: null, chaos: null, twist: null });
    this.setNet({ peerLost: false });
    this.attract(hud.get().levelIndex);
  }

  // ------------------------------------------------------------ phòng online

  /** Phòng đã vào xong (bắt tay xong với chủ phòng, hoặc mình là chủ phòng đã mở kênh). */
  private get joined() {
    return this.room?.status === "open" ? this.room : null;
  }

  /** Phòng mà mình đang làm chủ, nếu có. */
  private get hostRoom() {
    const room = this.joined;
    return room?.role === "host" && hud.get().mode === "online" ? room : null;
  }

  /** Mình có quyền chọn màn, bắt đầu, chơi lại không. Chơi một máy thì luôn có; online thì chỉ chủ phòng. */
  private canLead() {
    return hud.get().mode !== "online" || this.hostRoom !== null;
  }

  private setNet(patch: Partial<NetHud>) {
    const prev = hud.get().net;
    const next = { ...prev, ...patch };
    for (const k of Object.keys(next) as (keyof NetHud)[]) {
      if (next[k] !== prev[k]) {
        hud.set({ net: next });
        return;
      }
    }
  }

  /** Chép những gì menu cần biết từ `Room` sang kho HUD. */
  private syncNet() {
    const room = this.room;
    if (!room || room.status === "closed") return;
    const prev = hud.get().net;
    const skins = room.state.skins;
    const skinsChanged = prev.skins[0] !== skins[0] || prev.skins[1] !== skins[1];
    const peerChanged = prev.peer !== room.peer;
    this.setNet({
      status: room.status,
      role: room.role,
      code: room.code,
      peer: room.peer,
      skins: skinsChanged ? skins : prev.skins,
      rtt: room.rtt,
      linkDown: room.linkDown,
      waiting: room.waiting,
      pausedBy: room.state.pausedBy,
    });
    this.voice?.setPresent(room.status === "open" && room.peer);
    // Có người vào, rời, hoặc đổi đầu bếp lúc đang ở menu: dựng lại bếp nền cho đúng người.
    const screen = hud.get().screen;
    const idle = screen === "menu" || screen === "lands" || screen === "map" || screen === "intro";
    if (idle && room.status === "open" && (skinsChanged || peerChanged)) this.attract(hud.get().levelIndex);
  }

  createRoom() {
    this.click();
    void this.enterRoom("host", makeRoomCode());
  }

  joinRoom(raw: string) {
    this.click();
    const code = normalizeRoomCode(raw);
    if (!code) {
      hud.set({ net: { ...NET_OFF, error: "Mã phòng gồm 5 chữ và số, ví dụ K7QXM." } });
      return;
    }
    void this.enterRoom("guest", code);
  }

  leaveRoom() {
    this.click();
    const at = hud.get().screen;
    const inGame = at !== "menu" && at !== "map" && at !== "lands";
    this.dropRoom();
    hud.set({ net: NET_OFF });
    if (inGame) this.toMap();
    else this.attract(hud.get().levelIndex);
  }

  private async makeTransport(code: string): Promise<Transport> {
    const topic = roomTopic(code);
    // `?net=local`: thử nghiệm giữa hai tab cùng máy, không cần mạng.
    if (new URLSearchParams(window.location.search).get("net") === "local") return new LocalTransport(topic);
    const { SupabaseTransport } = await import("../net/supabase");
    return new SupabaseTransport(topic);
  }

  private async enterRoom(role: Role, code: string) {
    if (this.room || hud.get().net.status !== "off") return;
    const s = hud.get();
    const ticket = ++this.roomTicket;
    hud.set({ net: { ...NET_OFF, status: "connecting", role, code } });
    let transport: Transport;
    try {
      transport = await this.makeTransport(code);
    } catch (e) {
      console.error(e);
      if (ticket === this.roomTicket) hud.set({ net: { ...NET_OFF, error: CLOSE_TEXT.error } });
      return;
    }
    if (ticket !== this.roomTicket || this.disposed) return;
    const room = new Room({
      role,
      code,
      transport,
      skin: s.skins[0],
      skins: CHEF_SKINS,
      level: s.levelIndex,
      hooks: {
        change: () => this.syncNet(),
        state: (next, prev) => this.onRoomState(next, prev),
        peer: (present) => this.onPeer(present),
        input: (round, d) => {
          if (round === this.round) this.remote.receive(d);
        },
        snap: (msg) => this.onSnap(msg),
        pause: (on) => this.onPauseRequest(on),
        signal: (d) => this.voice?.receive(d),
        closed: (reason) => this.onRoomClosed(reason),
      },
    });
    this.room = room;
    const voice = new Voice({
      role,
      send: (sig) => room.sendSignal(sig),
      change: (v) => {
        if (this.voice === voice) this.setNet({ mic: v.mic, voice: v.link, peerMic: v.peerMic, micError: v.micError });
      },
    });
    this.voice = voice;
    this.round = 0;
    this.finishedRound = -1;
    await room.open();
  }

  /** Rời phòng (nếu đang ở trong) và dọn mọi thứ thuộc về trận online. */
  private dropRoom() {
    this.roomTicket++;
    const room = this.room;
    this.room = null;
    // Đóng mic và cuộc gọi trước khi chào rời phòng.
    const voice = this.voice;
    this.voice = null;
    voice?.dispose();
    room?.leave();
    this.view = null;
    this.pendingSnap = null;
    this.inbox = [];
    this.outbox = [];
  }

  private onRoomClosed(reason: CloseReason) {
    const wasIn = reason === "host-left" || reason === "host-lost";
    const screen = hud.get().screen;
    this.dropRoom();
    hud.set({ net: { ...NET_OFF, [wasIn ? "notice" : "error"]: CLOSE_TEXT[reason] } });
    if (!wasIn) return;
    // Chủ phòng không còn: trận (nếu đang chơi) dừng lại, về bản đồ.
    this.sfx.play("nope");
    if (screen === "menu") this.attract(hud.get().levelIndex);
    else this.toMap();
  }

  /** (Chủ phòng) khách vừa vào hoặc vừa mất. */
  private onPeer(present: boolean) {
    const room = this.hostRoom;
    if (!room) return;
    const screen = hud.get().screen;
    const sim = this.sim;
    // Dù khách vừa mất, vừa có tín hiệu lại hay vừa vào lại từ đầu, bộ đếm phím của họ không còn nối
    // tiếp được nữa: lấy tin kế tiếp làm mốc, không bấm hộ phím nào.
    this.remote.resync();
    if (present) {
      this.sfx.play("order");
      // Khách vào (lại) giữa trận: gửi ngay một snapshot để bên kia thấy căn bếp hiện tại.
      if (sim && (screen === "playing" || screen === "paused")) this.sendSnap(sim);
      return;
    }
    if (screen === "countdown") {
      // Chưa kịp nấu gì: hủy trận, về bản đồ chờ người khác.
      this.sfx.play("nope");
      this.toMap();
      room.setState({ intro: false, phase: "lobby", pausedBy: -1 });
    } else if (screen === "playing") {
      this.pause(-1);
      this.setNet({ peerLost: true });
    } else if (screen === "paused") {
      room.setState({ pausedBy: -1 });
      this.setNet({ peerLost: true });
    }
  }

  /** (Chủ phòng) khách đã rớt mạng: chơi nốt màn một mình. Đầu bếp của khách đứng nghỉ, thả đồ đang cầm. */
  continueSolo() {
    if (!this.hostRoom || !this.sim) return;
    this.sim.benchChef(1);
    this.resume();
  }

  /** (Chủ phòng) khách xin tạm dừng hoặc chơi tiếp. */
  private onPauseRequest(on: boolean) {
    const room = this.hostRoom;
    if (!room) return;
    const screen = hud.get().screen;
    if (on && screen === "playing") this.pause(1);
    else if (!on && screen === "paused" && room.state.pausedBy === 1) this.resume();
  }

  /** (Khách) chủ phòng vừa đổi trạng thái phòng: màn hình của mình đi theo. */
  private onRoomState(next: RoomState, prev: RoomState | null) {
    const room = this.joined;
    if (!room || room.role !== "guest") return;
    const level = Math.max(0, Math.min(LEVELS.length - 1, Math.round(next.level)));
    const s = hud.get();
    const inGame = s.screen === "countdown" || s.screen === "playing" || s.screen === "paused";
    const live = next.phase === "countdown" || next.phase === "play" || next.phase === "paused";

    if (live && next.round !== this.round) {
      // Trận mới, hoặc mình vừa vào phòng khi trận đang diễn ra.
      this.round = next.round;
      this.sfx.unlock();
      this.sfx.stopMusic();
      hud.set({ levelIndex: level, net: { ...hud.get().net, skins: next.skins } });
      this.beginRound(next.seed, next.phase === "countdown" && prev !== null);
      if (next.phase === "paused") this.guestPause();
      return;
    }

    if (live) {
      if (next.phase === "paused" && s.screen === "playing") this.guestPause();
      else if (next.phase === "play" && s.screen === "paused") {
        this.input.flush();
        this.input.enabled = true;
        this.sfx.startMusic();
        hud.set({ screen: "playing" });
      }
      return;
    }

    if (next.phase === "results" && next.round === this.round) {
      // Bình thường snapshot cuối đã tới trước tin này. Nếu nó rớt, chấm điểm với những gì đang có.
      this.drainSnap();
      if (this.sim && inGame && this.finishedRound !== this.round) this.finish(this.sim);
      if (hud.get().screen === "results") return;
    }

    // Phòng chờ: xem bản đồ hoặc thẻ giới thiệu màn mà chủ phòng đang mở.
    const screen = next.intro && next.phase === "lobby" ? "intro" : "map";
    const moved = s.levelIndex !== level || s.screen !== screen;
    if (inGame || s.screen === "results") {
      this.clearTimers();
      this.sfx.stopMusic();
    }
    hud.set({ levelIndex: level, screen, result: null, chaos: null, twist: null });
    if (moved || inGame) this.attract(level);
  }

  private guestPause() {
    this.input.enabled = false;
    this.sfx.stopMusic();
    this.sfx.setSizzle(0);
    hud.set({ screen: "paused" });
  }

  /** (Khách) snapshot vừa tới. Chỉ cất đi; vòng lặp sẽ chép vào Sim ở khung hình kế tiếp. */
  private onSnap(msg: SnapMsg) {
    if (msg.r !== this.round || !this.view) return;
    for (const e of msg.ev) this.inbox.push(e);
    // Tab bị ẩn lâu thì sự kiện dồn lại: giữ phần mới nhất, đừng phát cả trăm tiếng một lúc.
    if (this.inbox.length > 60) this.inbox.splice(0, this.inbox.length - 60);
    // Snapshot tới sai thứ tự: giữ cái mới nhất, đừng để căn bếp giật lùi về quá khứ.
    const at = Number((msg.d as { e?: unknown }).e);
    if (at < this.snapAt) return;
    if (Number.isFinite(at)) this.snapAt = at;
    this.pendingSnap = msg;
  }

  /** (Khách) chép snapshot mới nhất vào Sim rồi phát các sự kiện đi kèm. */
  private drainSnap() {
    const view = this.view;
    const sim = this.sim;
    if (!view || !sim) return;
    const msg = this.pendingSnap;
    this.pendingSnap = null;
    const events = this.inbox;
    this.inbox = [];
    try {
      if (msg) view.apply(msg.d, msg.a);
      // Tiếng lướt của mình đã phát ngay lúc bấm (dự đoán), không phát lại lần nữa.
      const mine = view.me;
      this.onEvents(
        events.filter((e) => e.type !== "end" && !(e.type === "dash" && e.chef === mine)),
        sim,
      );
    } catch (e) {
      // Tin hỏng hoặc không khớp màn đang chơi: bỏ qua, snapshot kế tiếp sẽ tự sửa.
      console.warn("Bỏ qua một snapshot không đọc được", e);
    }
    if (sim.over && this.finishedRound !== this.round) this.finish(sim);
  }

  /** (Chủ phòng) gửi trạng thái hiện tại cùng các sự kiện từ lần gửi trước. */
  private sendSnap(sim: Sim) {
    const room = this.hostRoom;
    if (!room) return;
    room.sendSnap(this.round, this.remote.ack, encodeSnapshot(sim), this.outbox);
    this.outbox = [];
  }

  toggleMute() {
    const muted = !hud.get().muted;
    this.sfx.unlock();
    this.sfx.setMuted(muted);
    hud.set({ muted });
    this.persist();
  }

  /** Bật hoặc tắt mic của mình. Chỉ có tác dụng khi đang ở trong phòng online. */
  toggleMic() {
    if (!this.voice || !this.joined) return;
    this.click();
    void this.voice.toggleMic();
  }

  private onVisibility = () => {
    if (document.hidden && hud.get().screen === "playing") this.togglePause();
  };

  private onPageHide = () => {
    // Đóng tab hoặc tải lại trang: báo cho người kia biết ngay thay vì để họ chờ hết thời gian im lặng.
    this.room?.leave();
  };

  private clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  private resize() {
    const r = this.host.getBoundingClientRect();
    this.stage.resize(r.width, r.height);
  }

  /** Tính lại cỡ khung vẽ mỗi khi tỉ lệ điểm ảnh đổi, rồi chờ lần đổi kế tiếp. */
  private watchDpr = () => {
    this.dprQuery?.removeEventListener("change", this.watchDpr);
    this.dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.dprQuery.addEventListener("change", this.watchDpr);
    this.resize();
  };

  // --------------------------------------------------------------- vòng lặp

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const screen = hud.get().screen;
    const gap = now - this.last;
    // Màn hình tần số cao gọi vòng lặp dày hơn mức game cần: bỏ qua lượt thừa cho máy đỡ nóng.
    if (screen === this.paced && gap < frameGap(targetFps(screen))) return;
    let dt = Math.min(0.1, Math.max(0, gap / 1000));
    // Vừa chuyển màn thì vẽ ngay, và không để quãng nghỉ dài của màn vẽ thưa dồn vào màn mới.
    if (screen !== this.paced) dt = Math.min(dt, STEP);
    this.paced = screen;
    this.last = now;
    const sim = this.sim;
    const still = frozen(screen);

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
        this.hostRoom?.setState({ phase: "play" });
        this.input.flush();
        this.input.enabled = true;
        this.sfx.startMusic();
      }
    }

    if (this.view && sim && (screen === "countdown" || screen === "paused")) this.drainSnap();

    if (screen === "playing" && sim) {
      if (this.view) this.guestFrame(sim, this.view, dt);
      else this.simFrame(sim, dt);
      this.ambient(sim, dt);
    }

    const idle = screen === "menu" || screen === "lands" || screen === "map" || screen === "intro";
    this.stage.frame(still ? 0 : dt, sim, { idle });
    this.updatePrompts(sim, screen === "playing");
    this.overlay.update(still ? 0 : dt, (x, y, z) => this.stage.project(x, y, z));

    this.hudT -= dt;
    if (this.hudT <= 0 && sim && (screen === "playing" || screen === "countdown")) {
      this.hudT = 0.1;
      this.pushHud();
    }
  };

  /** Chạy luật chơi: dùng cho chơi một máy và cho chủ phòng online. */
  private simFrame(sim: Sim, dt: number) {
    const host = this.hostRoom;
    this.acc += dt;
    let first = true;
    let local: ChefInput[] = [];
    while (this.acc >= STEP) {
      if (first) {
        // Online mỗi người một bàn phím: máy này chỉ đọc phím của đầu bếp số 0.
        local = host ? [this.input.read(0)] : sim.chefs.map((c) => this.input.read(c.id));
        first = false;
      } else {
        local = local.map(noEdges);
      }
      sim.step(STEP, host ? [local[0], this.remote.read()] : local);
      this.acc -= STEP;
      if (sim.events.length) {
        if (host?.peer) this.outbox.push(...sim.events);
        this.onEvents(sim.events, sim);
        sim.events.length = 0;
      }
      if (sim.over) break;
    }
    // Màn vừa kết thúc thì finish() đã tự gửi snapshot cuối cùng.
    if (!host || sim.over) return;
    this.snapT += dt;
    if (this.snapT >= SNAP_DT) {
      // Giữ lại phần dư để nhịp gửi trung bình đúng bằng SNAP_HZ dù khung hình dài ngắn thế nào.
      this.snapT = Math.min(this.snapT - SNAP_DT, SNAP_DT);
      this.sendSnap(sim);
    }
  }

  /** Máy khách online: không chạy luật chơi, chỉ dự đoán bước đi của mình và vẽ theo snapshot. */
  private guestFrame(sim: Sim, view: GuestView, dt: number) {
    this.drainSnap();
    if (hud.get().screen !== "playing") return;
    this.acc += dt;
    this.sendDt += dt;
    if (this.acc >= STEP) {
      const input = this.input.read(0);
      // Gửi kèm thứ mình đang nhắm trên màn hình này, để cú bấm có kết quả đúng như gợi ý mình thấy.
      const wire = this.sender.update(input, view.tick, this.sendDt, sim.chefs[view.me]?.target ?? null);
      this.sendDt = 0;
      if (wire) this.room?.sendInput(this.round, wire);
      let first = true;
      while (this.acc >= STEP) {
        view.predict(first ? input : noEdges(input), STEP);
        first = false;
        this.acc -= STEP;
      }
      // Bước dự đoán chỉ có thể phát ra sự kiện "lướt": cho nghe và thấy ngay, khỏi chờ chủ phòng.
      if (sim.events.length) {
        this.onEvents(sim.events, sim);
        sim.events.length = 0;
      }
    }
    view.frame(dt);
  }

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
      twist: this.twistHud(sim),
    });
  }

  /** Dòng nhắc ở góc màn hình về căn bếp biến đổi: mâm còn mấy giây thì xoay, sàn đang ngập hay đóng băng. */
  private twistHud(sim: Sim): { label: string; warn: boolean; color: string } | null {
    const tw = sim.level.twist;
    if (!tw || sim.over) return null;
    if (tw.kind === "carousel") {
      const left = Math.max(0, Math.ceil(sim.spin.t));
      return { label: `${tw.name}: ${left} giây nữa`, warn: sim.spin.t <= 2.5, color: "#ee5a3a" };
    }
    const zn = sim.zone;
    if (!zn) return null;
    const info = ZONE_INFO[zn.effect];
    return { label: zn.on ? info.on : info.warn, warn: true, color: info.color };
  }

  private updatePrompts(sim: Sim | null, active: boolean) {
    const mode = hud.get().mode;
    if (!sim) return;
    // Online: chỉ hiện gợi ý phím cho đầu bếp của máy này.
    const me = mode === "online" ? (this.joined?.seat ?? 0) : -1;
    sim.chefs.forEach((chef, i) => {
      const parts: [string, string][] = [];
      if (active && (me < 0 || i === me)) {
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
      const ware = WARES[s.ware!];
      // Máy xay và phin không có lửa; lò than chỉ xèo khi có người quạt.
      const hot = s.ware !== "blender" && s.ware !== "phin" && (ware.drive !== "work" || sim.chefs.some((c) => c.workOn === s.id));
      if (hot && s.cookState !== "idle" && s.cookState !== "burnt") cooking++;
      if (s.cookState === "done" && ware.burnTime > 0 && (s.cook - ware.cookTime) / ware.burnTime > 0.5) danger = true;
      // Vỉ nướng chờ lật quá nửa thời hạn cũng réo còi như sắp khét.
      if (s.cookState === "flip" && (s.cook - ware.cookTime / 2) / (ware.flip ?? 1) > 0.5) danger = true;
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
          if (e.msg && c) this.overlay.float(e.msg, c.x, 2.4, c.z, "bad", 20);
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
        case "flipWait": {
          this.sfx.play("flipWait");
          const s = sim.stations[e.station];
          if (s) this.overlay.float("Lật đi!", s.c + 0.5, 2.0, s.r + 0.5, "info", 20);
          break;
        }
        case "flip":
          this.sfx.play("flip");
          break;
        case "wareStart":
          this.sfx.play("blend");
          break;
        case "fan":
          this.sfx.play("fan");
          break;
        case "burn": {
          this.sfx.play("burn");
          const s = sim.stations[e.station];
          if (s) this.overlay.float("Khét rồi!", s.c + 0.5, 2.0, s.r + 0.5, "bad", 22);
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
        case "chaosStart": {
          this.sfx.play(e.id === "thief" ? "thief" : "chaos");
          if (e.id === "pipe") this.sfx.play("splash");
          hud.set({ chaosSeq: hud.get().chaosSeq + 1 });
          // Sự kiện gắn với một trạm: chỉ thẳng vào trạm đó cho người chơi biết chạy đi đâu.
          const spot = sim.chaos && sim.chaos.at >= 0 ? sim.stations[sim.chaos.at] : null;
          if (spot && e.id === "shortage" && spot.ing) this.overlay.float(`Hết ${INGS[spot.ing].name}!`, spot.c + 0.5, 2.3, spot.r + 0.5, "bad", 24);
          if (spot && e.id === "pipe") this.overlay.float("Sửa ống nước ở đây!", spot.c + 0.5, 2.5, spot.r + 0.5, "info", 24);
          refresh = true;
          break;
        }
        case "spinWarn": {
          this.sfx.play("warn");
          const tw = sim.level.twist;
          if (tw?.kind === "carousel") {
            const cx = tw.ring.reduce((a, p) => a + p[0] + 0.5, 0) / tw.ring.length;
            const cz = tw.ring.reduce((a, p) => a + p[1] + 0.5, 0) / tw.ring.length;
            this.overlay.float("Sắp xoay!", cx, 2.4, cz, "info", 26);
          }
          refresh = true;
          break;
        }
        case "spin":
          this.sfx.play("spin");
          refresh = true;
          break;
        case "zoneWarn": {
          this.sfx.play("warn");
          const zn = sim.zone;
          if (zn) this.overlay.float(ZONE_INFO[e.effect].warn, (zn.c0 + zn.c1 + 1) / 2, 1.4, (zn.r0 + zn.r1 + 1) / 2, "bad", 26);
          refresh = true;
          break;
        }
        case "zoneOn":
          this.sfx.play(e.effect === "ice" ? "freeze" : "splash");
          refresh = true;
          break;
        case "zoneOff":
          refresh = true;
          break;
        case "pipeFixed": {
          this.sfx.play("fixed");
          const s = sim.stations[e.station];
          this.overlay.float(`Sửa xong! +${e.bonus}k`, s.c + 0.5, 2.3, s.r + 0.5, "gold", 24);
          refresh = true;
          break;
        }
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
    this.finishedRound = this.round;
    // Gửi snapshot cuối TRƯỚC khi báo "hết màn", để khách chấm điểm trên đúng trạng thái chốt.
    this.sendSnap(sim);
    this.input.enabled = false;
    this.sfx.stopMusic();
    this.sfx.setSizzle(0);
    this.sfx.play("whistle");
    this.pushHud();
    const s = hud.get();
    const level = sim.level;
    const stars = sim.starsFor(sim.score);
    const key = recordKey(s.mode);
    const prev = s.progress[key][level.id];
    const best = Math.max(prev?.best ?? 0, sim.score);
    const progress = {
      ...s.progress,
      [key]: { ...s.progress[key], [level.id]: { stars: Math.max(prev?.stars ?? 0, stars), best } },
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
      hasNext: nextInLand(s.levelIndex) >= 0 && starsOf(progress, level.id) > 0,
      landDone: nextInLand(s.levelIndex) < 0 && starsOf(progress, level.id) > 0,
    };
    hud.set({ screen: "results", result, progress, chaos: null, twist: null });
    this.persist();
    this.hostRoom?.setState({ phase: "results", pausedBy: -1 });
    for (let i = 0; i < stars; i++) {
      this.timers.push(setTimeout(() => this.sfx.play("star", i), 900 + i * 420));
    }
  }

  /** Tên và mô tả sự kiện hỗn loạn đang diễn ra, cho banner. */
  static chaosInfo = CHAOS_INFO;

  dispose() {
    this.disposed = true;
    this.dropRoom();
    cancelAnimationFrame(this.raf);
    this.clearTimers();
    this.observer.disconnect();
    this.dprQuery?.removeEventListener("change", this.watchDpr);
    this.input.detach();
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    this.overlay.clear();
    this.sfx.dispose();
    this.stage.dispose();
    this.stage.renderer.forceContextLoss();
    this.canvas.remove();
  }
}
