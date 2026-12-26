import * as THREE from "three";
import { fuse } from "./fuse";
import { at, ball, box, cone, cyl, group, torus } from "./kit";
import { aimSleeve, buildNoel, type NoelLook } from "./noel";

/**
 * Dàn nhân vật của Cooking Chaos: các con vật tròn trịa, tay rời khỏi thân
 * (để cầm nắm và vung dao cho dễ nhìn), đội mũ bếp và quàng khăn màu người chơi.
 */

export type Species = "cat" | "frog" | "rabbit" | "pig" | "raccoon" | "bear";

export interface SkinDef {
  id: string;
  name: string;
  title: string;
  species: Species;
  fur: number;
  belly: number;
  dark: number;
  inner: number;
  /** Có mục này thì nhân vật là một bạn gấu mùa Noel: dáng và trang phục riêng, xem `noel.ts`. */
  noel?: NoelLook;
  /** Cỡ nhân vật lúc chơi so với đầu bếp thường (mặc định 1). Chỉ là hình: vùng va chạm không đổi. */
  scale?: number;
}

export const SKINS: Record<string, SkinDef> = {
  cat: { id: "cat", name: "Mướp", title: "Mèo mướp nhanh tay", species: "cat", fur: 0xf2a154, belly: 0xffe8c7, dark: 0xd97b2e, inner: 0xf7b6a8 },
  frog: { id: "frog", name: "Cốm", title: "Ếch xanh lắm chiêu", species: "frog", fur: 0x7ccb6b, belly: 0xe7f7c8, dark: 0x4fa34a, inner: 0xf7b6a8 },
  rabbit: { id: "rabbit", name: "Bông", title: "Thỏ trắng tỉ mỉ", species: "rabbit", fur: 0xf6efe6, belly: 0xffffff, dark: 0xd9cdbd, inner: 0xf7b6c2 },
  pig: { id: "pig", name: "Mỡ", title: "Heo hồng mê ăn", species: "pig", fur: 0xf6b4c0, belly: 0xfcdce2, dark: 0xe58a9c, inner: 0xe58a9c },
  raccoon: { id: "raccoon", name: "Chôm Chôm", title: "Gấu mèo chuyên chôm đồ", species: "raccoon", fur: 0x9a9aa6, belly: 0xe8e8ee, dark: 0x3a3a44, inner: 0x3a3a44 },
  dudu: {
    id: "dudu",
    name: "Dudu",
    title: "Gấu nâu ấm áp mùa Noel",
    species: "bear",
    fur: 0xe6b296,
    belly: 0xf3d2b8,
    dark: 0xb9805f,
    inner: 0x4f2a24,
    noel: { cheek: 0xffcc80, ear: 0xe6b296, earInner: 0x4f2a24, foot: 0xd6a184, tail: 0xd6a184, bow: false, lean: -1 },
    scale: 1.2,
  },
  bubu: {
    id: "bubu",
    name: "Bubu",
    title: "Gấu trúc nhí nhảnh Noel",
    species: "bear",
    fur: 0xfffaf4,
    belly: 0xffffff,
    dark: 0x4a2a26,
    inner: 0x4a2a26,
    noel: { cheek: 0xf8b4bb, ear: 0x4a2a26, earInner: null, foot: 0x4a2a26, tail: 0x4a2a26, bow: true, lean: 1 },
    scale: 1.2,
  },
};

export const CHEF_SKINS = ["cat", "frog", "rabbit", "pig", "dudu", "bubu"];
export const PLAYER_COLORS = [0xee5a3a, 0x3d8bd6];
export const PLAYER_CSS = ["#ee5a3a", "#3d8bd6"];

export interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  handL: THREE.Object3D;
  handR: THREE.Object3D;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  eyes: THREE.Object3D[];
  /** Điểm neo món đồ đang cầm. */
  hold: THREE.Object3D;
  tail: THREE.Object3D | null;
  ring: THREE.Mesh | null;
  /** Chóp mũ rủ, đung đưa theo bước chân. Góc nghỉ nằm ở `userData.rest`. */
  plume: THREE.Object3D | null;
  /** Bàn tay có tay áo: mỗi khung hình phải xoay cho tay áo hướng về vai. */
  sleeved: boolean;
}

export interface CharOpts {
  hat?: boolean;
  scarf?: number;
  apron?: boolean;
  ring?: number;
  sack?: boolean;
}

const EYE = 0x2b2220;

/** Gắn điểm cầm đồ và vòng màu người chơi dưới chân, rồi bật đổ bóng cho cả nhân vật. */
function finish(root: THREE.Group, color: number | undefined) {
  const hold = new THREE.Object3D();
  hold.position.set(0, 0.5, 0.46);
  root.add(hold);

  let ring: THREE.Mesh | null = null;
  if (color !== undefined) {
    ring = new THREE.Mesh(
      new THREE.RingGeometry(0.33, 0.42, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    ring.userData.noShadow = true;
    root.add(ring);
    const arrow = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 3),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    arrow.rotation.set(-Math.PI / 2, 0, Math.PI / 6 + Math.PI);
    arrow.position.set(0, 0.015, 0.5);
    arrow.userData.noShadow = true;
    root.add(arrow);
  }

  root.traverse((n) => {
    if ((n as THREE.Mesh).isMesh && !n.userData.noShadow) n.castShadow = true;
  });
  return { hold, ring };
}

export function buildCharacter(skin: SkinDef, opts: CharOpts = {}): Rig {
  const root = new THREE.Group();
  if (skin.noel) {
    // Đôi gấu Noel mặc sẵn đồ của mình: không đội mũ bếp, không quàng khăn hay đeo tạp dề.
    const parts = buildNoel(skin);
    root.add(parts.body, parts.footL, parts.footR, parts.handL, parts.handR);
    return { root, ...parts, ...finish(root, opts.ring), sleeved: true };
  }
  const body = new THREE.Group();
  root.add(body);

  const footL = at(ball(0.09, skin.dark, 1.05, 0.62, 1.45, 12), -0.12, 0.055, 0.03);
  const footR = at(ball(0.09, skin.dark, 1.05, 0.62, 1.45, 12), 0.12, 0.055, 0.03);
  root.add(footL, footR);

  body.add(at(ball(0.27, skin.fur, 1, 1.05, 0.93), 0, 0.37, 0));
  body.add(at(ball(0.2, skin.belly, 1, 1, 0.7), 0, 0.33, 0.115));
  if (opts.apron) {
    body.add(at(ball(0.215, 0xffffff, 0.98, 0.92, 0.62), 0, 0.31, 0.135));
    body.add(at(box(0.13, 0.08, 0.02, opts.scarf ?? 0xee5a3a, 0.012), 0, 0.27, 0.268));
  }
  if (opts.scarf !== undefined) {
    body.add(at(torus(0.165, 0.048, opts.scarf, Math.PI * 2, 20), 0, 0.585, 0.01, Math.PI / 2));
    body.add(at(ball(0.05, opts.scarf, 1, 1.2, 0.8, 10), 0.09, 0.55, 0.15, 0, 0, -0.4));
  }

  const head = new THREE.Group();
  head.position.set(0, 0.82, 0);
  body.add(head);
  head.add(ball(0.27, skin.fur, 1.08, 0.95, 1));

  const eyes: THREE.Object3D[] = [];
  const addEyes = (x: number, y: number, z: number, r = 0.036) => {
    for (const side of [-1, 1]) {
      const eye = group(ball(r, EYE, 1, 1.15, 0.7, 10), at(ball(r * 0.36, 0xffffff, 1, 1, 1, 6), side * -0.008, r * 0.42, r * 0.55));
      head.add(at(eye, side * x, y, z));
      eyes.push(eye);
    }
  };
  const blush = (x: number, y: number, z: number) => {
    for (const side of [-1, 1]) head.add(at(ball(0.045, 0xff8f8f, 1, 0.6, 0.3, 8), side * x, y, z, 0, side * 0.5, 0));
  };

  let tail: THREE.Object3D | null = null;

  switch (skin.species) {
    case "cat": {
      addEyes(0.105, 0.03, 0.238);
      blush(0.17, -0.05, 0.2);
      head.add(at(ball(0.022, skin.inner, 1.3, 0.8, 1, 8), 0, -0.02, 0.268));
      for (const side of [-1, 1]) {
        head.add(at(cone(0.095, 0.16, skin.fur, 10), side * 0.17, 0.25, -0.01, 0, 0, side * -0.35));
        head.add(at(cone(0.055, 0.1, skin.inner, 8), side * 0.165, 0.235, 0.03, 0, 0, side * -0.35));
      }
      for (let i = -1; i <= 1; i++) head.add(at(ball(0.03, skin.dark, 0.8, 0.5, 2.2, 8), i * 0.075, 0.235, 0.08, -0.5, 0, 0));
      tail = group(
        at(ball(0.055, skin.fur, 1, 1, 1, 10), 0, 0, 0),
        at(ball(0.055, skin.dark, 1, 1, 1, 10), 0, 0.07, -0.05),
        at(ball(0.055, skin.fur, 1, 1, 1, 10), 0, 0.15, -0.07),
        at(ball(0.06, skin.dark, 1, 1, 1, 10), 0, 0.23, -0.05),
      );
      at(tail, 0, 0.22, -0.26);
      break;
    }
    case "frog": {
      for (const side of [-1, 1]) {
        head.add(at(ball(0.095, skin.fur, 1, 1, 1, 12), side * 0.16, 0.2, 0.1));
        const eye = group(ball(0.07, 0xffffff, 1, 1, 0.8, 12), at(ball(0.036, EYE, 1, 1.1, 0.6, 10), 0, 0, 0.045));
        head.add(at(eye, side * 0.16, 0.215, 0.145));
        eyes.push(eye);
      }
      blush(0.19, -0.04, 0.19);
      head.add(at(torus(0.09, 0.012, skin.dark, Math.PI, 14), 0, 0, 0.245, 0.25, 0, Math.PI));
      break;
    }
    case "rabbit": {
      addEyes(0.1, 0.03, 0.24);
      blush(0.17, -0.05, 0.2);
      head.add(at(ball(0.02, skin.inner, 1.3, 0.8, 1, 8), 0, -0.015, 0.27));
      head.add(at(box(0.045, 0.045, 0.02, 0xffffff, 0.008), 0, -0.07, 0.262));
      for (const side of [-1, 1]) {
        head.add(at(ball(0.07, skin.fur, 1, 3.1, 0.7, 12), side * 0.11, 0.38, -0.1, -0.25, 0, side * -0.16));
        head.add(at(ball(0.04, skin.inner, 1, 3.6, 0.5, 10), side * 0.11, 0.38, -0.068, -0.25, 0, side * -0.16));
      }
      tail = at(ball(0.08, 0xffffff, 1, 1, 1, 10), 0, 0.26, -0.27);
      break;
    }
    case "pig": {
      addEyes(0.11, 0.05, 0.235);
      blush(0.18, -0.05, 0.19);
      head.add(at(cyl(0.085, 0.095, 0.07, skin.dark, 14), 0, -0.04, 0.27, Math.PI / 2));
      for (const side of [-1, 1]) {
        head.add(at(ball(0.016, 0xb45a6e, 1, 1.4, 0.6, 6), side * 0.032, -0.04, 0.307));
        head.add(at(cone(0.085, 0.12, skin.dark, 8), side * 0.17, 0.215, 0.07, 0.9, 0, side * -0.5));
      }
      tail = at(torus(0.04, 0.016, skin.dark, Math.PI * 1.6, 12), 0, 0.3, -0.27, 0, Math.PI / 2, 0);
      break;
    }
    case "bear": {
      addEyes(0.1, 0.03, 0.24);
      blush(0.17, -0.05, 0.2);
      head.add(at(ball(0.1, skin.belly, 1, 0.8, 0.7, 10), 0, -0.04, 0.22));
      head.add(at(ball(0.025, EYE, 1.3, 0.8, 1, 8), 0, -0.01, 0.29));
      for (const side of [-1, 1]) {
        head.add(at(ball(0.085, skin.fur, 1, 1, 0.7, 10), side * 0.2, 0.22, 0));
        head.add(at(ball(0.05, skin.inner, 1, 1, 0.5, 8), side * 0.2, 0.22, 0.035));
      }
      break;
    }
    case "raccoon": {
      // Mặt nạ đen quanh mắt: dấu hiệu nhận biết kẻ trộm từ xa.
      head.add(at(ball(0.2, skin.dark, 1.42, 0.42, 0.9, 14), 0, 0.035, 0.1));
      for (const side of [-1, 1]) {
        const eye = group(ball(0.05, 0xffffff, 1, 1.1, 0.6, 10), at(ball(0.028, EYE, 1, 1.1, 0.6, 8), side * -0.008, 0, 0.022));
        head.add(at(eye, side * 0.11, 0.04, 0.25));
        eyes.push(eye);
      }
      head.add(at(ball(0.1, skin.belly, 1, 0.75, 0.8, 10), 0, -0.07, 0.2));
      head.add(at(ball(0.026, EYE, 1.3, 0.8, 1, 8), 0, -0.04, 0.285));
      for (const side of [-1, 1]) {
        head.add(at(ball(0.08, skin.fur, 1, 1.1, 0.6, 10), side * 0.19, 0.22, 0));
        head.add(at(ball(0.045, skin.dark, 1, 1.1, 0.5, 8), side * 0.19, 0.24, 0.03));
      }
      tail = group();
      for (let i = 0; i < 5; i++) {
        tail.add(at(ball(0.075 - i * 0.004, i % 2 ? skin.dark : skin.fur, 1, 1, 1, 10), 0, i * 0.07, -i * 0.045));
      }
      at(tail, 0, 0.2, -0.26, -0.5, 0, 0);
      break;
    }
  }
  if (tail) body.add(tail);

  if (opts.hat) {
    const hat = group(
      at(cyl(0.165, 0.15, 0.13, 0xffffff, 18), 0, 0.065, 0),
      at(ball(0.13, 0xffffff, 1, 0.9, 1, 12), -0.085, 0.2, 0.02),
      at(ball(0.13, 0xffffff, 1, 0.9, 1, 12), 0.085, 0.2, 0.02),
      at(ball(0.14, 0xffffff, 1, 0.95, 1, 12), 0, 0.235, -0.03),
      at(ball(0.11, 0xfafafa, 1, 0.9, 1, 12), 0, 0.2, 0.09),
    );
    head.add(at(hat, 0, skin.species === "frog" ? 0.24 : 0.2, skin.species === "frog" ? -0.03 : 0.0, -0.08, 0, 0.06));
  }

  if (opts.sack) {
    body.add(at(ball(0.17, 0xcdb48c, 1, 1.1, 0.9, 12), 0.1, 0.45, -0.24));
    body.add(at(cyl(0.05, 0.07, 0.06, 0xb89a6e, 10), 0.1, 0.63, -0.24));
  }

  const handL = at(ball(0.085, skin.fur, 1, 1, 1, 12), -0.33, 0.42, 0.05);
  const handR = at(ball(0.085, skin.fur, 1, 1, 1, 12), 0.33, 0.42, 0.05);
  root.add(handL, handR);

  return { root, body, head, handL, handR, footL, footR, eyes, tail, ...finish(root, opts.ring), plume: null, sleeved: false };
}

/**
 * Gộp các khối tĩnh của nhân vật theo từng khớp chuyển động: mỗi mắt, đuôi, đầu (kèm tai, mũi, mũ) và thân.
 * Một đầu bếp từ hơn ba chục lệnh vẽ còn khoảng mười, mà hoạt ảnh vẫn y nguyên.
 */
export function fuseRig(rig: Rig, extra = false): Rig {
  // Mắt nằm lọt trong đầu nên bóng của nó luôn bị bóng đầu che: khỏi vẽ. Với nhân vật phụ (`extra`: khách ngồi bàn,
  // tên trộm) thì tay chân nhỏ xíu cũng thôi đổ bóng, bóng của thân và đầu là đủ.
  const dim = extra ? [...rig.eyes, rig.handL, rig.handR, rig.footL, rig.footR] : rig.eyes;
  for (const part of dim) part.traverse((n) => void (n.castShadow = false));
  for (const eye of rig.eyes) fuse(eye);
  if (rig.tail) fuse(rig.tail);
  if (rig.plume) fuse(rig.plume);
  if (rig.sleeved) {
    // Tay có tay áo là một cụm ba khối: gộp lại thành một.
    fuse(rig.handL);
    fuse(rig.handR);
  }
  fuse(rig.head, [...rig.eyes, rig.plume]);
  fuse(rig.body, [rig.head, rig.tail]);
  return rig;
}

export type Pose = "idle" | "carry" | "chop" | "wash" | "cheer" | "dizzy" | "sneak";

/** Hoạt ảnh thủ tục: không có khung hình vẽ tay, mọi chuyển động tính từ thời gian và vận tốc. */
export class CharAnim {
  private phase = Math.random() * 6;
  private t = Math.random() * 10;
  private squash = 0;
  private blink = 1 + Math.random() * 3;
  private hl = new THREE.Vector3(-0.33, 0.42, 0.05);
  private hr = new THREE.Vector3(0.33, 0.42, 0.05);

  bounce() {
    this.squash = 1;
  }

  update(rig: Rig, dt: number, speed: number, pose: Pose, dash = false) {
    this.t += dt;
    const moving = speed > 0.5;
    if (moving) this.phase += dt * (5.5 + speed * 1.9);
    const sw = Math.sin(this.phase);
    const t = this.t;

    // Thân: nhún khi đi, thở nhẹ khi đứng yên.
    let bob = moving ? Math.abs(sw) * 0.06 : Math.sin(t * 2.2) * 0.012;
    let roll = moving ? sw * 0.08 : 0;
    let lean = moving ? 0.14 : 0;
    if (pose === "chop") {
      bob = Math.abs(Math.sin(t * 16)) * 0.025;
      lean = 0.16;
    } else if (pose === "wash") {
      roll = Math.sin(t * 9) * 0.05;
      lean = 0.2;
    } else if (pose === "cheer") {
      bob = Math.abs(Math.sin(t * 9)) * 0.16;
      roll = Math.sin(t * 9) * 0.12;
    } else if (pose === "dizzy") {
      roll = Math.sin(t * 22) * 0.2;
      lean = -0.15;
    } else if (pose === "sneak") {
      lean = 0.3;
    }
    if (dash) lean = 0.5;

    this.squash = Math.max(0, this.squash - dt * 5.5);
    const sq = Math.sin(this.squash * Math.PI) * 0.2;
    const stretch = dash ? 0.16 : 0;
    rig.body.position.y = bob;
    rig.body.rotation.set(lean, 0, roll);
    rig.body.scale.set(1 + sq * 0.6 - stretch * 0.4, 1 - sq + stretch * 0.2, 1 + sq * 0.6 + stretch);

    const step = moving ? 1 : 0;
    rig.footL.position.set(-0.12, 0.055 + Math.max(0, sw) * 0.07 * step, 0.03 + sw * 0.12 * step);
    rig.footR.position.set(0.12, 0.055 + Math.max(0, -sw) * 0.07 * step, 0.03 - sw * 0.12 * step);

    // Tay: mỗi tư thế đặt một vị trí đích, rồi trượt mượt tới đó.
    // Đôi gấu Noel đầu to hơn hẳn: giơ tay lên thì phải dang rộng hơn cho khỏi cắm vào đầu.
    const wide = rig.sleeved ? 0.12 : 0;
    let lx = -0.33;
    let ly = 0.42 + bob;
    let lz = 0.05 - sw * 0.13 * step;
    let rx = 0.33;
    let ry = 0.42 + bob;
    let rz = 0.05 + sw * 0.13 * step;
    if (pose === "carry") {
      lx = -0.2;
      rx = 0.2;
      ly = ry = 0.47 + bob * 0.5;
      lz = rz = 0.4;
    } else if (pose === "chop") {
      lx = -0.17;
      ly = 0.6;
      lz = 0.42;
      rx = 0.12;
      ry = 0.62 + Math.abs(Math.sin(t * 16)) * 0.2;
      rz = 0.44;
    } else if (pose === "wash") {
      lx = -0.14 + Math.cos(t * 11) * 0.06;
      rx = 0.14 + Math.cos(t * 11 + 2) * 0.06;
      ly = ry = 0.6;
      lz = 0.42 + Math.sin(t * 11) * 0.05;
      rz = 0.42 + Math.sin(t * 11 + 2) * 0.05;
    } else if (pose === "cheer") {
      lx = -0.36 - wide;
      rx = 0.36 + wide;
      ly = ry = 0.95 + Math.sin(t * 9) * 0.08;
      lz = rz = 0.02;
    } else if (pose === "dizzy") {
      ly = ry = 0.8;
      lx = -0.4 - wide;
      rx = 0.4 + wide;
    } else if (pose === "sneak") {
      lx = -0.16;
      rx = 0.16;
      ly = ry = 0.52;
      lz = rz = 0.34 + Math.sin(t * 8) * 0.03;
    }
    const k = 1 - Math.exp(-22 * dt);
    this.hl.lerp(new THREE.Vector3(lx, ly, lz), k);
    this.hr.lerp(new THREE.Vector3(rx, ry, rz), k);
    rig.handL.position.copy(this.hl);
    rig.handR.position.copy(this.hr);

    rig.head.rotation.set(pose === "cheer" ? -0.2 : 0, 0, moving ? -roll * 0.5 : Math.sin(t * 1.3) * 0.03);
    if (rig.tail) rig.tail.rotation.y = Math.sin(t * 4 + (moving ? this.phase : 0)) * 0.35;
    if (rig.sleeved) {
      aimSleeve(rig.handL, -0.17, 0.46 + bob);
      aimSleeve(rig.handR, 0.17, 0.46 + bob);
    }
    if (rig.plume) {
      // Chóp mũ đung đưa nhè nhẹ, lắc mạnh theo nhịp chân và khi reo mừng.
      const swing = Math.sin(t * 2.6) * 0.07 + (moving ? sw * 0.22 : 0) + (pose === "cheer" ? Math.sin(t * 9) * 0.28 : 0);
      rig.plume.rotation.z = (rig.plume.userData.rest as number) + swing;
    }

    this.blink -= dt;
    const closed = this.blink < 0.1 || pose === "dizzy";
    for (const e of rig.eyes) e.scale.y = closed ? 0.12 : 1;
    if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.2;
  }
}

/** Khách ngồi ăn ngoài vỉa hè: dùng lại các loài, đổi màu lông cho đa dạng. */
export function customerSkin(i: number): SkinDef {
  const species: Species[] = ["bear", "cat", "rabbit", "pig", "bear", "frog"];
  const furs = [0xb9825a, 0x8f8fa8, 0xe9d2b0, 0xf2c1a0, 0xd9a05f, 0x8fcf9a];
  const sp = species[i % species.length];
  const fur = furs[i % furs.length];
  return { id: `c${i}`, name: "", title: "", species: sp, fur, belly: 0xfff1e0, dark: new THREE.Color(fur).multiplyScalar(0.75).getHex(), inner: 0xf7b6a8 };
}

