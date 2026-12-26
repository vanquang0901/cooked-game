import * as THREE from "three";
import type { SkinDef } from "./characters";
import { at, ball, box, cyl, group, mat, torus } from "./kit";

/**
 * Dudu và Bubu: đôi gấu mùa Noel. Khác dàn đầu bếp thường ở dáng người (đầu bánh bao thật to, thân bé xíu)
 * và ở trang phục: mũ ông già Noel có chóp đổ sang bên, áo choàng đỏ viền lông trắng, tay áo đi theo bàn tay.
 */

/** Nét riêng của từng bạn gấu. */
export interface NoelLook {
  /** Màu má. */
  cheek: number;
  /** Màu vành tai, và màu lòng tai (không có thì tai một màu). */
  ear: number;
  earInner: number | null;
  /** Màu bàn chân (Bubu đi ủng sẫm) và đuôi. */
  foot: number;
  tail: number;
  /** Bubu thắt nơ sẫm ở cổ; Dudu thì để lộ hai ve cổ áo trắng. */
  bow: boolean;
  /** Chóp mũ đổ về bên nào: -1 bên trái, 1 bên phải của nhân vật. */
  lean: -1 | 1;
}

const RED = 0xdd3d2b;
const FLUFF = 0xfffaf2;
const EYE = 0x3a231f;
const MOUTH = 0x4a2a24;
const TONGUE = 0xf47c88;
const HEART = 0xff5a7a;

// Đầu dáng bánh bao như trong tranh: bè ngang, hai má phình, đáy phẳng.
// Đây là bán trục của quả cầu gốc trước khi nắn.
const HX = 0.325;
const HY = 0.3;
const HZ = 0.27;
/** Hai má phình thêm ngần này so với quả cầu, mạnh nhất ở ngay dưới xích đạo. */
const CHEEK = 0.12;
/** Đáy đầu bị ép phẳng bớt ngần này. */
const FLAT = 0.14;

const widen = (y: number) => 1 + CHEEK * Math.exp(-(((y + 0.35) / 0.45) ** 2));
const squash = (y: number) => (y < 0 ? y * (1 - FLAT * y * y) : y);

/** Nắn một điểm (x, y, z) của quả cầu đơn vị thành điểm trên mặt đầu. */
function onHead(out: THREE.Vector3, x: number, y: number, z: number) {
  const w = widen(y);
  return out.set(HX * w * x, HY * squash(y), HZ * w * z);
}

let headGeo: THREE.BufferGeometry | null = null;

/** Lưới của cái đầu bánh bao. Dựng một lần rồi dùng chung cho mọi bạn gấu, như các khối cơ bản trong kit. */
function headGeometry() {
  if (headGeo) return headGeo;
  const g = new THREE.SphereGeometry(1, 32, 22);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();
  const down = new THREE.Vector3();
  const around = new THREE.Vector3();
  const n = new THREE.Vector3();
  const E = 1e-3;
  const spot = (out: THREE.Vector3, polar: number, turn: number) => onHead(out, Math.sin(polar) * Math.cos(turn), Math.cos(polar), Math.sin(polar) * Math.sin(turn));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    onHead(p, x, y, z);
    // Pháp tuyến tính thẳng từ mặt cong (không lấy trung bình các tam giác), nên đường khâu của quả cầu không lộ ra.
    const polar = Math.acos(Math.min(1, Math.max(-1, y)));
    if (Math.sin(polar) < 1e-4) {
      n.set(0, Math.sign(y), 0);
    } else {
      const turn = Math.atan2(z, x);
      spot(down, polar + E, turn).sub(spot(q, polar - E, turn));
      spot(around, polar, turn + E).sub(spot(q, polar, turn - E));
      n.crossVectors(around, down).normalize();
      if (n.dot(p) < 0) n.negate();
    }
    pos.setXYZ(i, p.x, p.y, p.z);
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  g.computeBoundingSphere();
  g.userData.shared = true;
  headGeo = g;
  return g;
}

/** Độ sâu của mặt trước đầu tại (x, y), trong hệ tọa độ của đầu. */
function faceZ(x: number, y: number) {
  // Lần ngược phép nắn: tìm vĩ độ trên quả cầu gốc cho ra đúng độ cao y.
  const t = y / HY;
  let y0 = t;
  if (t < 0) for (let i = 0; i < 6; i++) y0 -= (squash(y0) - t) / (1 - 3 * FLAT * y0 * y0);
  const w = widen(y0);
  const x0 = x / (HX * w);
  return HZ * w * Math.sqrt(Math.max(0, 1 - x0 * x0 - y0 * y0));
}

// Thân áo là một quả cầu dẹt đặt ở độ cao COAT_AT: bán trục theo y và z để các chi tiết bám lên mặt áo.
const COAT_R = 0.235;
const COAT_Y = 0.188;
const COAT_Z = 0.223;
const COAT_AT = 0.31;

const normal = new THREE.Vector3();

/** Dán một chi tiết lên mặt trước của đầu tại (x, y): tự tính độ sâu theo mặt cong và xoay cho áp sát bề mặt. */
function stick<T extends THREE.Object3D>(o: T, x: number, y: number, lift = 0): T {
  const E = 0.004;
  const z = faceZ(x, y);
  normal.set(-(faceZ(x + E, y) - faceZ(x - E, y)) / (2 * E), -(faceZ(x, y + E) - faceZ(x, y - E)) / (2 * E), 1).normalize();
  o.position.set(x + normal.x * lift, y + normal.y * lift, z + normal.z * lift);
  o.lookAt(o.position.x + normal.x, o.position.y + normal.y, o.position.z + normal.z);
  return o;
}

/**
 * Mũ ông già Noel kiểu trong tranh: chỏm thấp và tròn, vành lông dày ôm ngang trán, chóp đổ hẳn sang một bên.
 * Trả về cả mũ lẫn phần chóp, để hoạt ảnh đung đưa riêng cái chóp.
 */
function santaHat(lean: number) {
  // Vành nằm ngang nên trục y của nó là chiều trước-sau: bóp bớt cho vừa cái đầu dẹt.
  const brim = at(torus(0.262, 0.064, FLUFF, Math.PI * 2, 28), 0, 0, 0, Math.PI / 2);
  brim.scale.set(1, 0.85, 1);
  const hat = group(brim, at(ball(0.238, RED, 1, 0.76, 0.86, 22), 0, 0.045, 0));

  // Chóp mũ là một múi đỏ đổ sang bên, đầu chóp gắn quả bông trắng.
  const plume = group(at(ball(0.125, RED, 1.2, 0.82, 0.92, 16), lean * 0.07, 0.03, 0), at(ball(0.084, FLUFF, 1, 1, 1, 16), lean * 0.215, 0.07, 0.01));
  at(plume, lean * 0.055, 0.14, 0);
  plume.userData.rest = 0;
  hat.add(plume);
  return { hat, plume };
}

/** Bàn tay kèm cổ tay áo. Trục +x của nó chỉ về phía vai: hoạt ảnh xoay nó để tay áo luôn hướng vào thân. */
function mitten(fur: number) {
  return group(
    ball(0.088, fur, 1, 1, 1, 14),
    at(torus(0.06, 0.036, FLUFF, Math.PI * 2, 14), 0.062, 0, 0, 0, Math.PI / 2, 0),
    at(cyl(0.072, 0.058, 0.09, RED, 14), 0.12, 0, 0, 0, 0, -Math.PI / 2),
  );
}

export interface NoelParts {
  body: THREE.Group;
  head: THREE.Group;
  handL: THREE.Object3D;
  handR: THREE.Object3D;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  eyes: THREE.Object3D[];
  tail: THREE.Object3D;
  plume: THREE.Object3D;
}

export function buildNoel(skin: SkinDef): NoelParts {
  const look = skin.noel!;
  const body = new THREE.Group();

  const footL = at(ball(0.092, look.foot, 1.08, 0.66, 1.4, 12), -0.12, 0.055, 0.03);
  const footR = at(ball(0.092, look.foot, 1.08, 0.66, 1.4, 12), 0.12, 0.055, 0.03);

  // Áo choàng đỏ xòe như cái chuông, gấu áo và cổ áo viền lông trắng.
  body.add(
    at(ball(COAT_R, RED, 1, COAT_Y / COAT_R, COAT_Z / COAT_R, 20), 0, COAT_AT, 0),
    at(cyl(0.15, 0.245, 0.24, RED, 22), 0, 0.3, 0),
    at(torus(0.212, 0.058, FLUFF, Math.PI * 2, 24), 0, 0.168, 0, Math.PI / 2),
    at(torus(0.138, 0.056, FLUFF, Math.PI * 2, 22), 0, 0.5, 0, Math.PI / 2),
  );
  // Nẹp áo trắng là một cung tròn ôm theo bụng áo từ gấu lên cổ, hai nút bông nằm trên nẹp.
  const placket = group(at(torus(0.2, 0.019, FLUFF, 1.5, 14), 0, 0, 0, 0, 0, -0.58));
  placket.scale.set(COAT_Z / 0.2, COAT_Y / 0.2, 1.4);
  body.add(at(placket, 0, COAT_AT, 0, 0, -Math.PI / 2, 0));
  for (const up of [-0.14, 0.4]) {
    body.add(at(ball(0.033, FLUFF, 1, 1, 0.8, 10), 0, COAT_AT + Math.sin(up) * COAT_Y, Math.cos(up) * COAT_Z + 0.022));
  }
  if (look.bow) {
    // Nơ sẫm màu thắt ở cổ.
    body.add(
      at(ball(0.058, look.foot, 1.25, 0.8, 0.45, 12), -0.058, 0.456, 0.214, 0, 0, 0.32),
      at(ball(0.058, look.foot, 1.25, 0.8, 0.45, 12), 0.058, 0.456, 0.214, 0, 0, -0.32),
      at(ball(0.03, look.foot, 1, 1, 0.8, 10), 0, 0.456, 0.232),
    );
  } else {
    // Hai ve cổ áo trắng chúc mũi xuống, chụm lại trước ngực thành hình chữ V.
    body.add(at(ball(0.058, FLUFF, 1.35, 0.6, 0.5, 12), -0.066, 0.468, 0.186, 0.2, 0, -0.55), at(ball(0.058, FLUFF, 1.35, 0.6, 0.5, 12), 0.066, 0.468, 0.186, 0.2, 0, 0.55));
  }

  const tail = group(at(ball(0.068, look.tail, 1, 1, 1, 12), 0, 0, -0.05));
  at(tail, 0, 0.25, -0.2);
  body.add(tail);

  // Đầu to gần gấp rưỡi thân: bí quyết của dáng chibi.
  const head = new THREE.Group();
  head.position.set(0, 0.8, 0);
  body.add(head);
  head.add(new THREE.Mesh(headGeometry(), mat(skin.fur)));

  // Tai tròn nhỏ ở hai góc trên, ló ra ngay dưới vành mũ.
  for (const side of [-1, 1]) {
    head.add(at(ball(0.094, look.ear, 1, 1, 0.55, 14), side * 0.318, 0.128, -0.012));
    if (look.earInner !== null) head.add(at(ball(0.056, look.earInner, 1, 1, 0.4, 12), side * 0.32, 0.124, 0.024));
  }

  // Mặt nằm thấp trên đầu: hai mắt chấm tròn cách xa nhau, má thật to sát hai bên.
  const eyes: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = group(ball(0.034, EYE, 1, 1, 0.45, 14), at(ball(0.011, 0xffffff, 1, 1, 0.6, 8), 0.01, 0.014, 0.013));
    head.add(stick(eye, side * 0.132, -0.05, -0.004));
    eyes.push(eye);
    head.add(stick(ball(0.072, look.cheek, 1, 0.94, 0.2, 14), side * 0.222, -0.118, -0.007));
  }
  // Miệng chữ "w" đang há, thè cái lưỡi hồng.
  const mouth = group(
    at(torus(0.021, 0.0078, MOUTH, Math.PI, 10), -0.021, 0, 0, 0, 0, Math.PI),
    at(torus(0.021, 0.0078, MOUTH, Math.PI, 10), 0.021, 0, 0, 0, 0, Math.PI),
    at(ball(0.025, MOUTH, 1, 1.2, 0.36, 12), 0, -0.03, -0.005),
    at(ball(0.018, TONGUE, 1, 1.15, 0.4, 10), 0, -0.035, 0.002),
  );
  head.add(stick(mouth, 0, -0.07, 0.003));

  // Mũ đội hơi lệch: bên có quả bông nhô cao hơn một chút.
  const { hat, plume } = santaHat(look.lean);
  head.add(at(hat, 0, 0.165, -0.004, -0.06, 0, look.lean * 0.1));

  const handL = at(mitten(skin.fur), -0.33, 0.42, 0.05);
  const handR = at(mitten(skin.fur), 0.33, 0.42, 0.05, 0, Math.PI, 0);

  return { body, head, handL, handR, footL, footR, eyes, tail, plume };
}

/** Trái tim nhỏ rộng chừng 1,7 đơn vị: hai quả cầu dẹt chụm trên một khối vuông xoay nghiêng. */
export function buildHeart() {
  return group(
    at(ball(0.5, HEART, 1, 1, 0.6, 14), -0.354, 0.354, 0),
    at(ball(0.5, HEART, 1, 1, 0.6, 14), 0.354, 0.354, 0),
    at(box(1, 1, 0.52, HEART, 0.16), 0, 0, 0, 0, 0, Math.PI / 4),
  );
}

const AXIS = new THREE.Vector3(1, 0, 0);
const toShoulder = new THREE.Vector3();

/** Xoay bàn tay để tay áo chỉ về phía vai `(sx, sy)` (tọa độ trong hệ của nhân vật). */
export function aimSleeve(hand: THREE.Object3D, sx: number, sy: number) {
  toShoulder.set(sx - hand.position.x, sy - hand.position.y, -hand.position.z);
  if (toShoulder.lengthSq() < 1e-6) return;
  hand.quaternion.setFromUnitVectors(AXIS, toShoulder.normalize());
}
