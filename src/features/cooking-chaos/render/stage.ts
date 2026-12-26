import * as THREE from "three";
import { INGS, WARES } from "../data/ingredients";
import type { Sim } from "../sim/world";
import type { Chef, Item, SimEvent } from "../types";
import { pixelRatioFor } from "./budget";
import { CharAnim, PLAYER_COLORS, SKINS, buildCharacter, customerSkin, fuseRig, type Pose, type Rig } from "./characters";
import { buildDish, buildIng, buildItem, itemKey } from "./food";
import { dropFused, fused } from "./fuse";
import type { IconSet } from "./icons";
import { at, ball, canvasTexture, group, shadows } from "./kit";
import { Particles } from "./particles";
import { seatStation, stationRot, type StationView } from "./stations";
import { buildHeart } from "./noel";
import { VESSELS } from "./vessels";
import { buildWorld, type Seat, type World } from "./world";

const PITCH = (56 * Math.PI) / 180;

interface ItemView {
  obj: THREE.Group;
  key: string;
  pop: number;
  placed: boolean;
  seen: boolean;
}

interface Bar {
  group: THREE.Group;
  fill: THREE.Mesh;
  fillMat: THREE.MeshBasicMaterial;
  bubble: THREE.Sprite | null;
  bubbleKey: string;
}

interface ChefView {
  rig: Rig;
  anim: CharAnim;
  light: THREE.PointLight;
  pulse: number;
  frame: THREE.Mesh;
  /** Ba ngôi sao quay trên đầu lúc chóng mặt. */
  stars: THREE.Group;
}

/** Một trái tim đang bay lên giữa Dudu và Bubu. */
interface Heart {
  obj: THREE.Object3D;
  t: number;
  life: number;
  x: number;
  z: number;
  sway: number;
  size: number;
}

/** Dudu và Bubu đứng gần nhau trong khoảng này (ô) thì thả tim. */
const LOVE_RANGE = 1.3;

/** Thời gian một trạm trên mâm xoay nhảy sang ô mới (giây). */
const HOP_TIME = 0.5;
/** Mâm xoay rung báo trước ngần này giây (khớp với thời gian báo trước của luật chơi). */
const SPIN_WARN = 2.5;

interface Customer {
  rig: Rig;
  anim: CharAnim;
  seat: Seat;
  cheer: number;
  dish: THREE.Object3D | null;
  dishT: number;
}

/** Cho một texture lặp lại theo từng ô gạch. */
function tiled(tex: THREE.Texture) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function lerpAngle(a: number, b: number, t: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Sân khấu 3D: sở hữu renderer, camera và mọi vật thể hiển thị.
 * Không chứa luật chơi. Mỗi khung hình nó đọc trạng thái từ Sim rồi chép lên các model.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);

  private world: World | null = null;
  private dynamic = new THREE.Group();
  private chefs: ChefView[] = [];
  private hearts: Heart[] = [];
  private heartT = 0;
  private cuddling = false;
  private thiefRig: Rig | null = null;
  private thiefAnim = new CharAnim();
  private thiefMark: THREE.Sprite | null = null;
  private alertTex: THREE.Texture | null = null;
  /** Lớp phủ mảng sàn ngập/đóng băng, vũng nước quanh ống vỡ và biển "hết hàng". */
  private zoneMesh: THREE.Mesh | null = null;
  private zoneKey = "";
  private leakMesh: THREE.Mesh | null = null;
  private soldMark: THREE.Sprite | null = null;
  private waterTex: THREE.Texture | null = null;
  private iceTex: THREE.Texture | null = null;
  private soldTex: THREE.Texture | null = null;
  private customers: Customer[] = [];
  private items = new Map<number, ItemView>();
  private bars = new Map<number, Bar>();
  private bubbleTex = new Map<string, THREE.Texture>();
  private fx = new Particles();
  private time = 0;
  private shake = 0;
  private dark = 0;
  private w = 1;
  private h = 1;
  private gridW = 11;
  private gridH = 6;
  private target = new THREE.Vector3();
  /** Độ lệch camera của khung hình gần nhất (lắc lư ở màn chờ, rung khi có va chạm). */
  private ox = 0;
  private oy = 0;
  private tmp = new THREE.Vector3();
  private steamT = 0;
  private bellT = 0;
  private bg = new THREE.Color();
  private tint = new THREE.Color();
  private tintOne = new THREE.Color();

  constructor(
    canvas: HTMLCanvasElement,
    private icons: IconSet,
  ) {
    // Không ép "high-performance": trên máy hai card đồ họa nó bật card rời, vừa nóng vừa hao pin, mà game không cần.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    // Vũng nước tràn được cắt gọn trong khuôn bếp bằng mặt phẳng cắt riêng của material.
    this.renderer.localClippingEnabled = true;
    this.scene.add(this.dynamic);
    this.scene.add(this.fx.mesh);
  }

  // ------------------------------------------------------------ dựng màn

  load(sim: Sim) {
    this.unload();
    const world = buildWorld(sim);
    this.world = world;
    this.scene.add(world.root);
    this.scene.background = this.bg.set(world.mood.bg);
    this.gridW = sim.W;
    this.gridH = sim.H;

    sim.chefs.forEach((chef, i) => {
      const color = PLAYER_COLORS[i % PLAYER_COLORS.length];
      const skin = SKINS[chef.skin] ?? SKINS.cat;
      const rig = fuseRig(buildCharacter(skin, { hat: true, scarf: color, apron: true, ring: color }));
      rig.root.scale.setScalar(skin.scale ?? 1);
      rig.root.position.set(chef.x, 0, chef.z);
      const light = new THREE.PointLight(0xffe2b0, 0, 5, 1.4);
      light.position.set(0, 1.5, 0.2);
      rig.root.add(light);
      this.dynamic.add(rig.root);
      const frame = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.62, 4, 1),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }),
      );
      frame.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
      frame.visible = false;
      frame.renderOrder = 3;
      this.dynamic.add(frame);
      const stars = group();
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        stars.add(at(ball(0.075, k === 1 ? 0xfff2a8 : 0xffd447, 1, 1, 1, 8), Math.cos(a) * 0.34, k * 0.03, Math.sin(a) * 0.34));
      }
      stars.visible = false;
      this.dynamic.add(stars);
      this.chefs.push({ rig, anim: new CharAnim(), light, pulse: chef.pulse, frame, stars });
    });
    this.buildHazards(sim);

    const thief = fuseRig(buildCharacter(SKINS.raccoon, { sack: true }), true);
    thief.root.visible = false;
    thief.root.scale.setScalar(0.92);
    this.dynamic.add(thief.root);
    this.thiefRig = thief;
    // Dấu chấm than nảy trên đầu tên trộm, để thấy nó ngay cả lúc bếp đang rối hoặc mất điện.
    this.alertTex ??= canvasTexture(96, 96, (ctx) => {
      ctx.fillStyle = "#ee5a3a";
      ctx.beginPath();
      ctx.arc(48, 48, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#fffaf0";
      ctx.stroke();
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(41, 20, 14, 36);
      ctx.beginPath();
      ctx.arc(48, 70, 8, 0, Math.PI * 2);
      ctx.fill();
    });
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.alertTex, depthTest: false, transparent: true }));
    mark.renderOrder = 24;
    mark.visible = false;
    this.dynamic.add(mark);
    this.thiefMark = mark;

    world.seats.forEach((seat, i) => {
      const rig = fuseRig(buildCharacter(customerSkin(i + sim.W), {}), true);
      rig.root.position.set(seat.x, 0.16, seat.z);
      rig.root.rotation.y = seat.dir;
      rig.root.scale.setScalar(0.86);
      this.dynamic.add(rig.root);
      this.customers.push({ rig, anim: new CharAnim(), seat, cheer: 0, dish: null, dishT: 0 });
    });

    this.fit();
  }

  private unload() {
    const free = (root: THREE.Object3D) => {
      root.traverse((n) => {
        const m = n as THREE.Mesh;
        if (!m.isMesh && !(n as THREE.Sprite).isSprite) return;
        // Khối cơ bản và material trong kit được dùng chung giữa các màn, không hủy.
        if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
        for (const mat of ([] as THREE.Material[]).concat(m.material)) {
          if (!mat.userData.shared) mat.dispose();
        }
      });
    };
    if (this.world) {
      this.scene.remove(this.world.root);
      free(this.world.root);
      for (const t of this.world.textures) t.dispose();
      this.world = null;
    }
    free(this.dynamic);
    this.dynamic.clear();
    dropFused();
    this.chefs = [];
    this.hearts = [];
    this.cuddling = false;
    this.customers = [];
    this.items.clear();
    this.bars.clear();
    this.thiefRig = null;
    this.thiefMark = null;
    this.zoneMesh = null;
    this.zoneKey = "";
    this.leakMesh = null;
    this.soldMark = null;
    this.fx.clear();
    this.dark = 0;
    this.shake = 0;
  }

  resize(w: number, h: number) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    const ratio = pixelRatioFor(this.w, this.h, window.devicePixelRatio || 1);
    if (ratio !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.w, this.h, false);
    this.fit();
    // Đổi cỡ làm khung vẽ bị xóa trắng: vẽ lại ngay, khỏi chờ tới khung hình kế (màn tạm dừng vẽ rất thưa).
    this.renderer.render(this.scene, this.camera);
  }

  /** Đặt camera trực giao nhìn chếch xuống, vừa khít bếp cộng vỉa hè bên phải. */
  private fit() {
    const W = this.gridW;
    const H = this.gridH;
    const aspect = this.w / this.h;
    const needW = W + 5.5;
    const needH = H * Math.sin(PITCH) + 3.0 * Math.cos(PITCH) + 1.5;
    const halfH = Math.max(needH / 2, needW / 2 / aspect);
    const halfW = halfH * aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.target.set(W / 2 + 1.62, 0.5, H / 2 - 0.55);
    this.camera.updateProjectionMatrix();
    this.aim(this.ox, this.oy);
  }

  private aim(ox: number, oy: number) {
    this.ox = ox;
    this.oy = oy;
    const t = this.target;
    this.camera.position.set(t.x + ox, t.y + Math.sin(PITCH) * 40 + oy, t.z + Math.cos(PITCH) * 40);
    this.camera.lookAt(t.x + ox, t.y + oy, t.z);
  }

  /** Tọa độ màn hình (px) của một điểm trong thế giới, cho lớp chữ nổi HTML. */
  project(x: number, y: number, z: number) {
    this.tmp.set(x, y, z).project(this.camera);
    return { x: (this.tmp.x * 0.5 + 0.5) * this.w, y: (-this.tmp.y * 0.5 + 0.5) * this.h };
  }

  // ------------------------------------------------------------- sự kiện

  handle(events: SimEvent[], sim: Sim) {
    const world = this.world;
    if (!world) return;
    for (const e of events) {
      switch (e.type) {
        case "pickup":
        case "place":
        case "plateUp":
        case "catch":
          this.chefs[e.chef]?.anim.bounce();
          break;
        case "chop": {
          const s = sim.stations[e.station];
          const v = world.stations[e.station];
          this.fx.puff({ x: v.itemX, y: v.top + 0.1, z: v.itemZ, color: INGS[e.ing].tint, count: 4, speed: 1.6, up: 1.8, gravity: 9, size: 0.045, life: 0.45 });
          if (s.kind === "mortar") v.kick = 1;
          break;
        }
        case "chopDone": {
          const s = sim.stations[e.station];
          this.sparkle(s.c + 0.5, 1.15, s.r + 0.5, 0xfff2a8);
          break;
        }
        case "wash": {
          const s = sim.stations[e.station];
          this.fx.puff({ x: s.c + 0.5, y: 0.95, z: s.r + 0.5, color: 0xffffff, count: 3, speed: 0.5, up: 0.9, size: 0.05, life: 0.6, spread: 0.2 });
          this.fx.puff({ x: s.c + 0.5, y: 0.95, z: s.r + 0.5, color: 0x9fe3ff, count: 2, speed: 1.2, up: 1.6, gravity: 7, size: 0.03, life: 0.4 });
          break;
        }
        case "washDone": {
          const s = sim.stations[e.rack];
          this.sparkle(s.c + 0.5, 1.3, s.r + 0.5, 0xbff0ff);
          break;
        }
        case "addWare": {
          const s = sim.stations[e.station];
          this.fx.puff({ x: s.c + 0.5, y: 1.2, z: s.r + 0.5, color: 0xffffff, count: 6, speed: 0.9, up: 1.2, size: 0.06, life: 0.5 });
          break;
        }
        case "cookDone": {
          const s = sim.stations[e.station];
          this.sparkle(s.c + 0.5, (world.stations[e.station].look?.steamY ?? 1.1) + 0.4, s.r + 0.5, 0x9df29a);
          break;
        }
        case "flipWait": {
          const s = sim.stations[e.station];
          this.sparkle(s.c + 0.5, 1.35, s.r + 0.5, 0xffd447, 6);
          break;
        }
        case "flip": {
          const s = sim.stations[e.station];
          this.chefs[e.chef]?.anim.bounce();
          world.stations[e.station].kick = 1;
          this.fx.puff({ x: s.c + 0.5, y: 1.1, z: s.r + 0.5, color: 0xffb347, count: 8, speed: 1.5, up: 1.6, gravity: 6, size: 0.04, life: 0.45 });
          this.fx.puff({ x: s.c + 0.5, y: 1.1, z: s.r + 0.5, color: 0xffffff, count: 4, speed: 0.6, up: 1.2, size: 0.07, grow: 0.1, life: 0.6 });
          break;
        }
        case "wareStart": {
          const s = sim.stations[e.station];
          this.sparkle(s.c + 0.5, 1.6, s.r + 0.5, 0x9fe3ff, 7);
          break;
        }
        case "fan": {
          const s = sim.stations[e.station];
          this.fx.puff({ x: s.c + 0.5, y: 1.0, z: s.r + 0.5, color: 0xffa040, count: 2, speed: 1.3, up: 1.7, gravity: 3, size: 0.03, life: 0.5, spread: 0.2 });
          break;
        }
        case "burn": {
          const s = sim.stations[e.station];
          this.fx.puff({ x: s.c + 0.5, y: 1.2, z: s.r + 0.5, color: 0x2b2420, count: 16, speed: 1.2, up: 1.6, size: 0.12, grow: 0.2, life: 1.2 });
          this.shake = Math.max(this.shake, 0.25);
          break;
        }
        case "serve": {
          this.sparkle(e.x, 1.3, e.z, 0xffd447, 14);
          this.fx.puff({ x: e.x, y: 1.2, z: e.z, color: 0xffffff, count: 6, speed: 1.4, up: 2.2, gravity: 6, size: 0.04, life: 0.7 });
          this.bellT = 0.6;
          const free = this.customers.filter((c) => !c.dish);
          const c = free[Math.floor(Math.random() * free.length)] ?? this.customers[0];
          if (c) {
            c.cheer = 1.6;
            if (c.dish) this.dynamic.remove(c.dish);
            const dish = fused(`dish:${e.recipe}`, () => shadows(buildDish(e.recipe)));
            dish.scale.setScalar(0.8);
            const k = 0.45;
            dish.position.set(c.seat.tx + (c.seat.x - c.seat.tx) * k, 0.53, c.seat.tz + (c.seat.z - c.seat.tz) * k);
            this.dynamic.add(dish);
            c.dish = dish;
            c.dishT = 6;
          }
          break;
        }
        case "expire":
          this.shake = Math.max(this.shake, 0.35);
          break;
        case "trash": {
          const s = sim.stations[e.station];
          this.fx.puff({ x: s.c + 0.5, y: 0.9, z: s.r + 0.5, color: 0xcfd6c4, count: 7, speed: 1, up: 1.4, size: 0.06, life: 0.5 });
          break;
        }
        case "throw":
          this.chefs[e.chef]?.anim.bounce();
          break;
        case "land":
          this.fx.puff({ x: e.x, y: 0.1, z: e.z, color: 0xe9dcc4, count: 5, speed: 1.1, up: 0.6, size: 0.06, life: 0.4 });
          break;
        case "dash": {
          const c = sim.chefs[e.chef];
          this.fx.puff({ x: c.x, y: 0.1, z: c.z, color: 0xf3e9d6, count: 7, speed: 1.4, up: 0.5, size: 0.08, life: 0.45, spread: 0.15 });
          break;
        }
        case "thiefGrab":
          this.fx.puff({ x: e.x, y: 0.9, z: e.z, color: 0xffffff, count: 8, speed: 1.3, up: 1.2, size: 0.07, life: 0.5 });
          break;
        case "thiefHit":
          this.sparkle(e.x, 1.2, e.z, 0xffe14a, 16);
          this.shake = Math.max(this.shake, 0.3);
          break;
        case "chaosStart": {
          this.shake = Math.max(this.shake, 0.45);
          const spot = sim.chaos && sim.chaos.at >= 0 ? world.stations[sim.chaos.at] : null;
          if (spot && e.id === "pipe") this.fx.puff({ x: spot.x, y: 1.1, z: spot.z, color: 0x9fe3ff, count: 22, speed: 2.6, up: 3.2, gravity: 8, size: 0.06, life: 0.9 });
          if (spot && e.id === "shortage") this.fx.puff({ x: spot.x, y: 1.1, z: spot.z, color: 0xcbb38a, count: 10, speed: 1.2, up: 1.4, size: 0.07, life: 0.6 });
          break;
        }
        case "spin":
          this.shake = Math.max(this.shake, 0.3);
          break;
        case "zoneOn":
          this.shake = Math.max(this.shake, 0.22);
          break;
        case "pipeFixed": {
          const v = world.stations[e.station];
          this.sparkle(v.x, 1.4, v.z, 0x9fe3ff, 16);
          this.chefs[e.chef]?.anim.bounce();
          break;
        }
        case "plateReturn": {
          const s = sim.stations[e.station];
          this.fx.puff({ x: s.c + 0.5, y: 1.15, z: s.r + 0.5, color: 0xcbb38a, count: 4, speed: 0.8, up: 0.8, size: 0.05, life: 0.4 });
          break;
        }
      }
    }
  }

  private sparkle(x: number, y: number, z: number, color: number, count = 9) {
    this.fx.puff({ x, y, z, color, count, speed: 2.2, up: 1.8, gravity: 5, size: 0.055, life: 0.65, drag: 2.5 });
  }

  // ------------------------------------------------------------ khung hình

  frame(dt: number, sim: Sim | null, opts: { idle?: boolean } = {}) {
    this.time += dt;
    const world = this.world;
    if (world && sim) {
      for (const v of this.items.values()) v.seen = false;
      this.syncChefs(sim, dt, opts.idle ?? false);
      this.syncLove(sim, dt);
      this.syncStations(sim, dt);
      this.syncLoose(sim, dt);
      this.syncThief(sim, dt);
      this.syncHazards(sim, dt);
      for (const [id, v] of this.items) {
        if (v.seen) continue;
        this.dynamic.remove(v.obj);
        this.items.delete(id);
      }
      this.syncCustomers(dt);
      this.syncLights(sim, dt);
    }
    this.fx.update(dt);

    this.shake = Math.max(0, this.shake - dt * 1.8);
    const s = this.shake * this.shake * 0.5;
    const sway = opts.idle ? Math.sin(this.time * 0.25) * 0.35 : 0;
    // Đồng hồ đứng (tạm dừng) thì giữ nguyên góc máy, không rung ngẫu nhiên tiếp.
    if (dt > 0) this.aim(sway + (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    this.renderer.render(this.scene, this.camera);
  }

  private showItem(item: Item, x: number, y: number, z: number, rotY: number, dt: number, snap = false, scale = 1, rate = 26) {
    let v = this.items.get(item.id);
    if (!v) {
      v = { obj: new THREE.Group(), key: "", pop: 0, placed: false, seen: true };
      this.dynamic.add(v.obj);
      this.items.set(item.id, v);
    }
    const key = itemKey(item);
    if (v.key !== key) {
      v.obj.clear();
      // Nước trong nồi đổi màu khi khét mà khóa hình dạng không ghi điều đó: thêm vào khóa của bản mẫu.
      const burnt = item.kind === "ware" && item.cookState === "burnt" ? "|burnt" : "";
      v.obj.add(fused(key + burnt, () => shadows(buildItem(item))));
      if (v.key) v.pop = 1;
      v.key = key;
    }
    v.seen = true;
    if (!v.placed || snap) {
      v.obj.position.set(x, y, z);
      v.placed = true;
    } else {
      const k = 1 - Math.exp(-rate * dt);
      v.obj.position.x += (x - v.obj.position.x) * k;
      v.obj.position.y += (y - v.obj.position.y) * k;
      v.obj.position.z += (z - v.obj.position.z) * k;
    }
    v.obj.rotation.y = rotY;
    v.pop = Math.max(0, v.pop - dt * 4.5);
    v.obj.scale.setScalar(scale * (1 + Math.sin(v.pop * Math.PI) * 0.28));
  }

  private chefPose(chef: Chef, sim: Sim): Pose {
    if (chef.workOn >= 0) return sim.stations[chef.workOn].kind === "sink" ? "wash" : "chop";
    if (chef.held) return "carry";
    return "idle";
  }

  private syncChefs(sim: Sim, dt: number, idle: boolean) {
    sim.chefs.forEach((chef, i) => {
      const v = this.chefs[i];
      if (!v) return;
      const root = v.rig.root;
      const k = 1 - Math.exp(-30 * dt);
      root.position.x += (chef.x - root.position.x) * k;
      root.position.z += (chef.z - root.position.z) * k;
      root.rotation.y = lerpAngle(root.rotation.y, chef.dir, 1 - Math.exp(-22 * dt));
      if (chef.pulse !== v.pulse) {
        v.pulse = chef.pulse;
        v.anim.bounce();
      }
      const speed = Math.hypot(chef.vx, chef.vz);
      v.anim.update(v.rig, dt, speed, idle ? "cheer" : this.chefPose(chef, sim), chef.dashT > 0);
      if (v.rig.ring) v.rig.ring.visible = !idle;
      root.updateMatrixWorld(true);
      if (chef.held) {
        v.rig.hold.getWorldPosition(this.tmp);
        const held = chef.held;
        if (held.kind === "ware") {
          // Bưng nồi/chảo: quay cán chảo về phía người cầm, và thu nhỏ một chút cho khỏi che mất đầu bếp.
          this.showItem(held, this.tmp.x, this.tmp.y - 0.04, this.tmp.z, chef.dir + Math.PI, dt, false, VESSELS[held.ware]?.held ?? 0.8);
        } else {
          this.showItem(held, this.tmp.x, this.tmp.y - (held.kind === "ing" ? 0.06 : 0), this.tmp.z, chef.dir, dt, false, 0.92);
        }
      }
      v.light.intensity = 10 * this.dark;
      v.stars.visible = sim.mods.dizzy && !idle;
      if (v.stars.visible) {
        v.stars.position.set(root.position.x, 1.6 * root.scale.y + Math.sin(this.time * 5) * 0.03, root.position.z);
        v.stars.rotation.y = this.time * 7 + i;
      }

      // Khung chọn: cho biết phím bấm sẽ tác động lên trạm nào.
      const t = chef.target;
      if (t && !idle) {
        v.frame.visible = true;
        const pulse = 1 + Math.sin(this.time * 7) * 0.035;
        if (t.type === "station") {
          const s = sim.stations[t.id];
          const sv = this.world?.stations[t.id];
          v.frame.position.set(sv?.x ?? s.c + 0.5, (s.kind === "trash" ? 0.02 : 0.912) + (sv?.lift ?? 0), sv?.z ?? s.r + 0.5);
          v.frame.scale.setScalar(pulse * 1.12);
        } else {
          const f = sim.floor.find((x) => x.id === t.id);
          if (f) v.frame.position.set(f.x, 0.02, f.z);
          v.frame.scale.setScalar(pulse * 0.6);
        }
      } else {
        v.frame.visible = false;
      }
    });
  }

  private bar(id: number, x: number, y: number, z: number) {
    let b = this.bars.get(id);
    if (!b) {
      const group = new THREE.Group();
      const backMat = new THREE.MeshBasicMaterial({ color: 0x4a2f1c, depthTest: false, transparent: true });
      const back = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.17), backMat);
      back.renderOrder = 20;
      const fillMat = new THREE.MeshBasicMaterial({ color: 0x5bd16a, depthTest: false, transparent: true });
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.09), fillMat);
      fill.renderOrder = 21;
      fill.position.z = 0.001;
      group.add(back, fill);
      this.dynamic.add(group);
      b = { group, fill, fillMat, bubble: null, bubbleKey: "" };
      this.bars.set(id, b);
    }
    b.group.position.set(x, y, z);
    b.group.quaternion.copy(this.camera.quaternion);
    return b;
  }

  private setBar(b: Bar, frac: number, color: number, visible = true) {
    const f = Math.max(0.001, Math.min(1, frac));
    b.fill.scale.x = f;
    b.fill.position.x = -0.36 * (1 - f);
    b.fillMat.color.set(color);
    b.fill.visible = visible;
    (b.group.children[0] as THREE.Mesh).visible = visible;
  }

  /** Bong bóng trắng vẽ icon những thứ đang có trong nồi/chảo. */
  private bubbleTexture(keys: string[]) {
    const id = keys.join("|");
    let tex = this.bubbleTex.get(id);
    if (tex) return tex;
    const n = keys.length;
    const canvas = document.createElement("canvas");
    canvas.width = 30 + n * 88;
    canvas.height = 112;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fffaf0";
    ctx.strokeStyle = "#5a3a22";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 30);
    ctx.fill();
    ctx.stroke();
    keys.forEach((k, i) => {
      const img = this.icons.canvas[k];
      if (img) ctx.drawImage(img, 15 + i * 88, 12, 88, 88);
    });
    tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.bubbleTex.set(id, tex);
    return tex;
  }

  private setBubble(b: Bar, keys: string[]) {
    const id = keys.join("|");
    if (b.bubbleKey === id) return;
    b.bubbleKey = id;
    if (b.bubble) {
      b.group.remove(b.bubble);
      b.bubble.material.dispose();
      b.bubble = null;
    }
    if (keys.length === 0) return;
    const tex = this.bubbleTexture(keys);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    const h = 0.5;
    sprite.scale.set((h * (30 + keys.length * 88)) / 112, h, 1);
    sprite.position.set(0, 0.38, 0);
    sprite.renderOrder = 22;
    b.group.add(sprite);
    b.bubble = sprite;
  }

  private syncStations(sim: Sim, dt: number) {
    const world = this.world!;
    this.steamT -= dt;
    const steam = this.steamT <= 0;
    if (steam) this.steamT = 0.16;
    const bigfire = sim.mods.cookMul > 1;

    for (const v of world.stations) {
      const s = v.station;
      if (v.move) this.syncSeat(v, sim, dt);
      const x = v.x;
      const z = v.z;

      if (s.item) {
        // Trên băng chuyền món đồ trượt thong thả sang ô kế chứ không nhảy phắt một cái.
        this.showItem(s.item, v.itemX, v.top + v.lift, v.itemZ, v.live.rotation.y + (s.item.kind === "ing" ? 0.4 : 0), dt, false, 1, s.kind === "belt" ? 5 : 26);
      }

      switch (s.kind) {
        case "belt":
          for (const a of v.arrows) {
            const p = (((a.userData.phase as number) + this.time / 1.5) % 1) - 0.5;
            a.position.z = p;
            // Mũi tên thu nhỏ dần ở hai mép để không thò ra ngoài ô.
            a.scale.setScalar(Math.max(0.01, Math.min(1, (0.5 - Math.abs(p)) / 0.12)));
          }
          break;
        case "board":
        case "grinder":
        case "mortar": {
          const it = s.item;
          const b = this.bars.get(s.id);
          const chopping = it?.kind === "ing" && it.chop > 0;
          if (chopping) this.setBar(this.bar(s.id, x, s.kind === "board" ? 1.75 : 1.95, z), it.chop, 0x5bd16a);
          else if (b) this.setBar(b, 0, 0x5bd16a, false);
          if (s.kind === "grinder" && v.spin && sim.chefs.some((c) => c.workOn === s.id)) v.spin.rotation.y -= dt * 9;
          if (s.kind === "mortar" && v.spin) {
            // Chày: nằm tựa miệng cối, mỗi nhát giã thì dựng thẳng và nện xuống giữa cối.
            v.kick = Math.max(0, v.kick - dt * 4.5);
            const k = v.kick;
            v.spin.position.set(0.2 * (1 - k), 1.3 - 0.16 * Math.sin(k * Math.PI) - 0.06 * k, -0.16 * (1 - k));
            v.spin.rotation.set(0.25 * (1 - k), 0, -0.45 * (1 - k));
          }
          break;
        }
        case "sink": {
          v.sinkPlates.forEach((p, i) => (p.visible = i < s.dirty));
          if (v.water) v.water.position.y = 0.845 + Math.sin(this.time * 3) * 0.006;
          const b = this.bars.get(s.id);
          const pipe = sim.chaos?.id === "pipe" && sim.chaos.at === s.id ? sim.chaos : null;
          if (pipe) {
            // Ống vỡ: nước phun thành tia, thanh vàng là tiến độ sửa.
            const bar = this.bar(s.id, x, 1.9, z);
            this.setBar(bar, pipe.fix, 0xffd447, pipe.fix > 0);
            this.setBubble(bar, ["ui:wrench"]);
            if (bar.bubble) bar.bubble.position.x = Math.sin(this.time * 30) * 0.015;
            if (steam) this.fx.puff({ x, y: 1.2, z, color: 0x9fe3ff, count: 3, speed: 1.7, up: 2.8, gravity: 8, size: 0.05, life: 0.75, spread: 0.1 });
          } else {
            if (b) this.setBubble(b, []);
            if (s.dirty > 0 && s.wash > 0) this.setBar(this.bar(s.id, x, 1.75, z), s.wash, 0x6ec1e4);
            else if (b) this.setBar(b, 0, 0x6ec1e4, false);
          }
          break;
        }
        case "rack":
          v.rackPlates.forEach((p, i) => (p.visible = i < s.clean));
          break;
        case "window":
          if (v.bell) {
            this.bellT = Math.max(0, this.bellT - dt);
            v.bell.rotation.z = Math.sin(this.bellT * 40) * this.bellT * 0.6;
          }
          break;
        case "stove":
          this.syncStove(v, sim, dt, steam, bigfire);
          break;
      }
    }
  }

  private syncStove(v: StationView, sim: Sim, dt: number, steam: boolean, bigfire: boolean) {
    const s = v.station;
    const x = v.x;
    const z = v.z;
    const ware = WARES[s.ware!];
    const look = v.look!;
    // Nồi/chảo đã bị nhấc đi: chỉ còn mặt bếp trơ trọi, tắt lửa.
    if (v.vessel) v.vessel.visible = !s.bare;
    if (v.liquid && look.liquid === "pot") v.liquid.visible = !s.bare;
    const n = s.contents.length;
    const burnt = s.cookState === "burnt";
    const done = s.cookState === "done";
    const worked = ware.drive === "work" && sim.chefs.some((c) => c.workOn === s.id);
    // Đang thật sự chín dần: bếp tự nấu thì cứ có đồ là chín, lò than phải có người quạt.
    const cooking = ware.drive === "work" ? worked : s.cookState === "cooking" || s.cookState === "flip" || s.cookState === "side2";
    // Lửa: bếp thường cháy suốt khi có đồ, lò than chỉ rực lên lúc quạt, máy xay và phin không có lửa.
    const on = ware.drive === "work" ? worked : n > 0 && !burnt;

    if (v.burner) {
      const idleGlow = ware.drive === "work" && n > 0 && !burnt ? 0.35 : 0;
      (v.burner.material as THREE.MeshLambertMaterial).emissiveIntensity = on ? 1.6 + Math.sin(this.time * 20) * 0.3 : idleGlow;
    }
    v.flames.forEach((f, i) => {
      f.visible = on;
      const flick = 0.75 + Math.sin(this.time * 18 + i * 1.7) * 0.25;
      f.scale.set(bigfire ? 1.5 : 1, flick * (bigfire ? 2.6 : 1), bigfire ? 1.5 : 1);
    });

    // Bộ phận chuyển động: lưỡi máy xay quay và cối rung, quạt nan phe phẩy.
    if (s.ware === "blender") {
      const run = s.cookState === "cooking";
      if (v.spin && run) v.spin.rotation.y += dt * 42;
      if (v.shake) v.shake.position.x = run ? Math.sin(this.time * 70) * 0.008 : 0;
    } else if (s.ware === "brazier" && v.spin) {
      v.spin.rotation.x = (v.spin.userData.rest as number) + (worked ? Math.sin(this.time * 17) * 0.55 : 0);
    }

    const key = `${s.cookState}:${s.contents.map((p) => `${p.ing}.${p.state}`).join(",")}`;
    if (key !== v.contentsKey && v.wareContents) {
      v.contentsKey = key;
      v.wareContents.clear();
      s.contents.forEach((p, i) => {
        const m = fused(`in:${p.ing}:${p.state}`, () => shadows(buildIng(p.ing, p.state), false, false));
        const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
        const r = n > 1 ? look.spread : 0;
        m.scale.setScalar(n > 1 ? look.many : look.one);
        m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        m.rotation.y = i * 1.3;
        v.wareContents!.add(m);
      });
      if (v.liquid) {
        const mat = v.liquid.material as THREE.MeshLambertMaterial;
        if (burnt) mat.color.set(0x3a2c24);
        else if (look.liquid === "tint" && n > 0) {
          // Sinh tố mang màu trộn của những thứ bỏ vào cối.
          this.tint.setRGB(0, 0, 0);
          for (const p of s.contents) this.tint.add(this.tintOne.set(INGS[p.ing].tint).multiplyScalar(1 / n));
          mat.color.copy(this.tint);
        } else mat.color.set(n > 0 ? look.liquidFull : look.liquidEmpty);
      }
    }
    const progress = done ? 1 : s.cookState === "idle" ? 0 : Math.min(1, s.cook / ware.cookTime);
    if (v.wareContents) {
      // Máy xay: bật máy là trái cây tan thành sinh tố. Phin: pha xong chỉ còn ly cà phê.
      const blended = look.liquid === "tint" && s.cookState !== "idle" && !burnt;
      v.wareContents.visible = !s.bare && !blended && !(look.hideDone && done);
      v.kick = s.kind === "stove" ? Math.max(0, v.kick - dt * 3.5) : v.kick;
      v.wareContents.position.y = look.y + (cooking ? Math.sin(this.time * 14) * 0.006 : 0) + Math.sin(v.kick * Math.PI) * 0.22;
      v.wareContents.rotation.x = v.kick * Math.PI;
    }
    if (v.liquid && look.liquid === "tint") {
      v.liquid.visible = n > 0 && s.cookState !== "idle" && !burnt;
      v.liquid.scale.y = 0.3 + 0.5 * progress;
    } else if (v.liquid && look.liquid === "fill") {
      v.liquid.visible = progress > 0.03;
      v.liquid.scale.y = Math.max(0.03, progress * 0.88);
    }

    if (steam && n > 0 && look.steam !== null) {
      const y = look.steamY;
      if (burnt) {
        this.fx.puff({ x, y, z, color: 0x3a3230, count: 1, speed: 0.25, up: 1.3, size: 0.11, grow: 0.16, life: 1.3, spread: 0.12, drag: 0.6 });
      } else if (cooking) {
        this.fx.puff({ x, y, z, color: look.steam, count: s.ware === "steamer" ? 2 : 1, speed: 0.2, up: 1.0, size: 0.06, grow: 0.08, life: 0.9, spread: 0.14, drag: 0.6 });
      } else if (done) {
        const danger = ware.burnTime > 0 ? (s.cook - ware.cookTime) / ware.burnTime : 0;
        this.fx.puff({ x, y, z, color: danger > 0.5 ? 0x77706c : look.steam, count: 1, speed: 0.2, up: 1.2, size: 0.07 + danger * 0.05, grow: 0.1, life: 1.0, spread: 0.12, drag: 0.6 });
      }
    }

    const existing = this.bars.get(s.id);
    if (n === 0) {
      if (existing) {
        this.setBar(existing, 0, 0xffffff, false);
        this.setBubble(existing, []);
      }
      return;
    }
    const b = this.bar(s.id, x, look.barY, z);
    const icons = s.contents.map((p) => (p.state === "burnt" ? "ing:burnt" : `ing:${p.ing}:${p.state}`));
    // Nhắc việc phải tự tay làm: lật vỉ, bật máy, quạt than.
    const todo =
      s.cookState === "flip" ? "ui:flip" : ware.drive === "press" && s.cookState === "idle" ? "ui:power" : ware.drive === "work" && !done && !burnt && !worked ? "ui:fan" : null;
    this.setBubble(b, todo ? [...icons, todo] : icons);
    if (b.bubble) b.bubble.position.x = 0;
    if (s.cookState === "flip") {
      // Thanh vàng tụt dần: còn bấy nhiêu thời gian để lật trước khi cháy mặt.
      const left = 1 - (s.cook - ware.cookTime / 2) / (ware.flip ?? 1);
      const blink = Math.sin(this.time * (left < 0.4 ? 26 : 14)) > 0;
      this.setBar(b, left, blink ? 0xffffff : left < 0.4 ? 0xee5a3a : 0xffd447);
      if (b.bubble) b.bubble.position.x = Math.sin(this.time * 40) * 0.02;
    } else if (s.cookState === "cooking" || s.cookState === "side2") {
      this.setBar(b, s.cook / ware.cookTime, ware.drive === "work" && !worked ? 0xb9a58a : 0xff9f43);
    } else if (done) {
      const danger = ware.burnTime > 0 ? (s.cook - ware.cookTime) / ware.burnTime : 0;
      const blink = danger > 0.5 && Math.sin(this.time * (danger > 0.8 ? 26 : 14)) > 0;
      this.setBar(b, 1 - danger, blink ? 0xffffff : danger > 0.5 ? 0xee5a3a : 0x5bd16a);
      if (b.bubble) b.bubble.position.x = danger > 0.5 ? Math.sin(this.time * 40) * 0.02 : 0;
    } else {
      this.setBar(b, 1, 0x2b2420, false);
    }
  }

  /** Trạm trên mâm xoay: rung lên báo trước, rồi nhảy vòng cung sang ô mới khi luật chơi đổi chỗ nó. */
  private syncSeat(v: StationView, sim: Sim, dt: number) {
    const s = v.station;
    const m = v.move!;
    const tx = s.c + 0.5;
    const tz = s.r + 0.5;
    const rot = stationRot(s);
    if (m.c !== s.c || m.r !== s.r) {
      m.c = s.c;
      m.r = s.r;
      m.fromX = v.x;
      m.fromZ = v.z;
      m.fromRot = v.live.rotation.y;
      m.t = 0;
    }
    if (m.t < 1) {
      m.t = Math.min(1, m.t + dt / HOP_TIME);
      const e = m.t * m.t * (3 - 2 * m.t);
      seatStation(v, m.fromX + (tx - m.fromX) * e, m.fromZ + (tz - m.fromZ) * e, lerpAngle(m.fromRot, rot, e), Math.sin(m.t * Math.PI) * 0.6);
      if (m.t >= 1) this.fx.puff({ x: tx, y: 0.1, z: tz, color: 0xe9dcc4, count: 8, speed: 1.6, up: 0.6, size: 0.08, life: 0.45, spread: 0.3 });
      return;
    }
    const warn = sim.spin.t < SPIN_WARN && !sim.over;
    if (warn) seatStation(v, tx, tz, rot + Math.sin(this.time * 34 + s.id) * 0.035, Math.abs(Math.sin(this.time * 11 + s.id)) * 0.05);
    else if (v.lift !== 0 || v.live.rotation.y !== rot) seatStation(v, tx, tz, rot, 0);
  }

  /** Dựng sẵn (ẩn) các lớp phủ: mảng sàn ngập/đóng băng, vũng nước ống vỡ, biển "hết hàng". */
  private buildHazards(sim: Sim) {
    this.waterTex ??= tiled(canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = "#4aa8e8";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      for (const [x, y] of [[14, 30], [70, 18], [40, 72], [92, 88], [8, 108]]) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 12, y - 9, x + 24, y);
        ctx.stroke();
      }
    }));
    this.iceTex ??= tiled(canvasTexture(128, 128, (ctx) => {
      ctx.fillStyle = "#d4f1ff";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      for (const [x, y, l] of [[18, 26, 34], [70, 60, 26], [30, 96, 22], [96, 20, 16]]) {
        ctx.beginPath();
        ctx.moveTo(x, y + l);
        ctx.lineTo(x + l, y);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(90,160,205,0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 50);
      ctx.lineTo(34, 62);
      ctx.lineTo(52, 44);
      ctx.lineTo(88, 104);
      ctx.lineTo(128, 96);
      ctx.moveTo(52, 44);
      ctx.lineTo(60, 0);
      ctx.stroke();
    }));
    this.soldTex ??= canvasTexture(192, 112, (ctx) => {
      ctx.fillStyle = "#fffaf0";
      ctx.strokeStyle = "#d8432b";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.roundRect(8, 8, 176, 96, 22);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d8432b";
      ctx.font = "900 62px 'Arial Rounded MT Bold', 'Helvetica Neue', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("HẾT", 96, 60);
    });

    const flat = (geo: THREE.BufferGeometry, mat: THREE.Material, order: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = order;
      m.visible = false;
      this.dynamic.add(m);
      return m;
    };
    this.zoneMesh = flat(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: this.waterTex, transparent: true, opacity: 0.5, depthWrite: false }), 1);
    // Vũng nước tràn chỉ vẽ trong khuôn bếp, không tràn ra vỉa hè.
    const { W, H } = sim;
    const walls = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(-1, 0, 0), W), new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), H)];
    this.leakMesh = flat(new THREE.CircleGeometry(1, 40), new THREE.MeshLambertMaterial({ color: 0x4aa8e8, transparent: true, opacity: 0.55, depthWrite: false, clippingPlanes: walls }), 2);
    const sold = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soldTex, depthTest: false, transparent: true }));
    sold.renderOrder = 23;
    sold.visible = false;
    this.dynamic.add(sold);
    this.soldMark = sold;
  }

  private syncHazards(sim: Sim, dt: number) {
    const zm = this.zoneMesh;
    const zn = sim.zone;
    if (zm) {
      zm.visible = zn !== null;
      if (zn) {
        const w = zn.c1 - zn.c0 + 1;
        const h = zn.r1 - zn.r0 + 1;
        const ice = zn.effect === "ice";
        const slick = zn.effect === "slick";
        const mat = zm.material as THREE.MeshLambertMaterial;
        const tex = ice ? this.iceTex! : this.waterTex!;
        const key = `${zn.effect}:${zn.c0}:${zn.r0}:${w}:${h}`;
        if (key !== this.zoneKey) {
          this.zoneKey = key;
          mat.map = tex;
          // Sàn ướt mưa: cùng vân nước nhưng xám hơn và mỏng dính.
          mat.color.set(slick ? 0x7f95bb : 0xffffff);
          mat.needsUpdate = true;
          tex.repeat.set(w, h);
          zm.scale.set(w, h, 1);
        }
        if (!ice) tex.offset.set(Math.sin(this.time * 0.7) * 0.06, this.time * 0.05);
        else tex.offset.set(0, 0);
        // Báo trước: nhấp nháy mờ sát mặt sàn. Có tác dụng: nước dâng ngập cổ chân, băng phủ kín gạch.
        const blink = Math.sin(this.time * 12) > 0 ? 1 : 0;
        const want = !zn.on ? 0.16 + 0.3 * blink : ice ? 0.82 : slick ? 0.6 : 0.62 + Math.sin(this.time * 2.2) * 0.05;
        mat.opacity += (want - mat.opacity) * (zn.on ? 1 - Math.exp(-8 * dt) : 1);
        zm.position.set(zn.c0 + w / 2, zn.on && !ice && !slick ? 0.085 : 0.016, zn.r0 + h / 2);
        if (zn.on && Math.random() < dt * (ice ? 5 : 7)) {
          const px = zn.c0 + Math.random() * w;
          const pz = zn.r0 + Math.random() * h;
          if (ice) this.fx.puff({ x: px, y: 0.1, z: pz, color: 0xffffff, count: 1, speed: 0.2, up: 0.7, size: 0.045, life: 0.5 });
          else this.fx.puff({ x: px, y: 0.12, z: pz, color: 0xcdeeff, count: 2, speed: 0.6, up: 1.1, gravity: 6, size: 0.035, life: 0.45 });
        }
      } else {
        this.zoneKey = "";
      }
    }

    const leak = sim.leak;
    if (this.leakMesh) {
      this.leakMesh.visible = leak !== null;
      if (leak) {
        this.leakMesh.position.set(leak.x, 0.06, leak.z);
        this.leakMesh.scale.setScalar(leak.r + Math.sin(this.time * 3) * 0.03);
      }
    }

    const sold = this.soldMark;
    if (sold) {
      const ch = sim.chaos;
      const v = ch?.id === "shortage" && ch.at >= 0 ? this.world?.stations[ch.at] : null;
      sold.visible = !!v;
      if (v) {
        sold.position.set(v.x, 1.7 + Math.sin(this.time * 4) * 0.05, v.z);
        sold.scale.set(1.1, 0.64, 1);
      }
    }
  }

  private syncLoose(sim: Sim, dt: number) {
    for (const f of sim.floor) {
      this.showItem(f.item, f.x, 0.02, f.z, f.id * 1.7, dt);
    }
    for (const s of sim.shots) {
      const t = s.dist / s.range;
      this.showItem(s.item, s.x, 0.85 + Math.sin(Math.min(1, t) * Math.PI) * 0.55, s.z, this.time * 14, dt, true);
    }
  }

  /** Điều bất ngờ nho nhỏ: Dudu và Bubu đứng cạnh nhau thì tim bay lên giữa hai bạn. */
  private syncLove(sim: Sim, dt: number) {
    const a = this.chefs[sim.chefs.findIndex((c) => c.skin === "dudu")];
    const b = this.chefs[sim.chefs.findIndex((c) => c.skin === "bubu")];
    let near = false;
    if (a && b) {
      const pa = a.rig.root.position;
      const pb = b.rig.root.position;
      near = Math.hypot(pa.x - pb.x, pa.z - pb.z) < LOVE_RANGE;
      if (near && dt > 0) {
        const x = (pa.x + pb.x) / 2;
        const z = (pa.z + pb.z) / 2;
        if (!this.cuddling) {
          // Vừa chạm mặt: hai bạn nhún một cái mừng nhau.
          a.anim.bounce();
          b.anim.bounce();
          this.sparkle(x, 1.7, z, 0xffb3c6, 6);
          this.heartT = 0;
        }
        this.heartT -= dt;
        if (this.heartT <= 0 && this.hearts.length < 7) {
          this.heartT = 0.4 + Math.random() * 0.35;
          const obj = fused("heart", buildHeart);
          obj.scale.setScalar(0.001);
          this.dynamic.add(obj);
          this.hearts.push({
            obj,
            t: 0,
            life: 1.5 + Math.random() * 0.4,
            x: x + (Math.random() - 0.5) * 0.5,
            z: z + (Math.random() - 0.5) * 0.2,
            sway: Math.random() * 6,
            size: 0.11 + Math.random() * 0.08,
          });
        }
      }
    }
    this.cuddling = near;

    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.t += dt;
      const k = h.t / h.life;
      if (k >= 1) {
        this.dynamic.remove(h.obj);
        this.hearts.splice(i, 1);
        continue;
      }
      // Phồng lên lúc xuất hiện, teo dần lúc tan; luôn quay mặt về phía máy quay.
      const pop = k < 0.16 ? (k / 0.16) * (1.25 - 0.25 * (k / 0.16)) : k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1;
      h.obj.position.set(h.x + Math.sin(h.t * 3.1 + h.sway) * 0.1, 1.75 + k * (2 - k) * 0.95, h.z);
      h.obj.quaternion.copy(this.camera.quaternion);
      h.obj.rotateZ(Math.sin(h.t * 4.2 + h.sway) * 0.28);
      h.obj.scale.setScalar(h.size * Math.max(0.001, pop));
    }
  }

  private syncThief(sim: Sim, dt: number) {
    const rig = this.thiefRig;
    if (!rig) return;
    const th = sim.thief;
    const mark = this.thiefMark;
    if (th.state === "none") {
      rig.root.visible = false;
      if (mark) mark.visible = false;
      return;
    }
    if (!rig.root.visible) {
      rig.root.visible = true;
      rig.root.position.set(th.x, 0, th.z);
    }
    const k = 1 - Math.exp(-24 * dt);
    rig.root.position.x += (th.x - rig.root.position.x) * k;
    rig.root.position.z += (th.z - rig.root.position.z) * k;
    rig.root.rotation.y = lerpAngle(rig.root.rotation.y, th.dir, 1 - Math.exp(-14 * dt));
    const moving = th.state !== "grab";
    const pose: Pose = th.scared ? "dizzy" : th.loot ? "carry" : "sneak";
    this.thiefAnim.update(rig, dt, moving ? (th.scared ? 7 : 3.5) : 0, pose);
    rig.root.updateMatrixWorld(true);
    if (th.loot) {
      rig.hold.getWorldPosition(this.tmp);
      this.showItem(th.loot, this.tmp.x, this.tmp.y, this.tmp.z, th.dir, dt, false, 0.85);
    }
    if (mark) {
      mark.visible = !th.scared;
      const bob = Math.abs(Math.sin(this.time * 6)) * 0.14;
      mark.position.set(rig.root.position.x, 1.72 + bob, rig.root.position.z);
      mark.scale.setScalar(0.44 + (th.state === "grab" ? Math.sin(this.time * 18) * 0.05 : 0));
    }
    if (th.scared && Math.random() < dt * 14) {
      this.fx.puff({ x: th.x, y: 1.3, z: th.z, color: 0xffe14a, count: 1, speed: 1.2, up: 0.6, size: 0.05, life: 0.4 });
    }
  }

  private syncCustomers(dt: number) {
    for (const c of this.customers) {
      c.cheer = Math.max(0, c.cheer - dt);
      c.anim.update(c.rig, dt, 0, c.cheer > 0 ? "cheer" : "idle");
      if (c.dish) {
        c.dishT -= dt;
        if (c.dishT <= 0) {
          this.dynamic.remove(c.dish);
          c.dish = null;
        } else if (c.dishT < 0.4) {
          c.dish.scale.setScalar(Math.max(0.01, (c.dishT / 0.4) * 0.8));
        }
      }
    }
  }

  private syncLights(sim: Sim, dt: number) {
    const world = this.world!;
    const want = sim.mods.blackout ? 1 : 0;
    this.dark += (want - this.dark) * (1 - Math.exp(-6 * dt));
    const d = this.dark;
    world.hemi.intensity = world.mood.hemi * (1 - 0.9 * d);
    world.sun.intensity = world.mood.sunI * (1 - 0.96 * d);
    const night = world.mood.night;
    for (const b of world.bulbs) b.intensity = (b.userData.base ??= b.intensity) * (1 - d);
    for (const m of world.glow) m.emissiveIntensity = (0.12 + night * 0.85) * (1 - d);
    this.bg.set(world.mood.bg).multiplyScalar(1 - 0.85 * d);
  }

  dispose() {
    this.unload();
    for (const t of this.bubbleTex.values()) t.dispose();
    this.alertTex?.dispose();
    this.waterTex?.dispose();
    this.iceTex?.dispose();
    this.soldTex?.dispose();
    this.fx.mesh.geometry.dispose();
    this.renderer.dispose();
  }
}
