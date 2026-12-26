import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/**
 * Bộ đồ nghề dựng hình: mọi model trong game ghép từ vài khối cơ bản này.
 * Geometry và material được cache theo tham số để hàng trăm món đồ dùng chung tài nguyên GPU.
 */

const mats = new Map<string, THREE.MeshLambertMaterial>();
const geos = new Map<string, THREE.BufferGeometry>();

export interface MatOpts {
  emissive?: number;
  emissiveIntensity?: number;
  opacity?: number;
  flat?: boolean;
  side?: THREE.Side;
}

export function mat(color: number, opts: MatOpts = {}) {
  const key = `${color}|${opts.emissive ?? ""}|${opts.emissiveIntensity ?? ""}|${opts.opacity ?? ""}|${opts.flat ?? ""}|${opts.side ?? ""}`;
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshLambertMaterial({
      color,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 1,
      transparent: opts.opacity !== undefined && opts.opacity < 1,
      opacity: opts.opacity ?? 1,
      flatShading: opts.flat ?? false,
      side: opts.side ?? THREE.FrontSide,
    });
    m.userData.shared = true;
    mats.set(key, m);
  }
  return m;
}

function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geos.get(key);
  if (!g) {
    g = make();
    g.userData.shared = true;
    geos.set(key, g);
  }
  return g as T;
}

type Color = number | THREE.Material;
const toMat = (c: Color) => (typeof c === "number" ? mat(c) : c);

export function box(w: number, h: number, d: number, color: Color, radius = 0.04) {
  const r = Math.min(radius, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  // Góc bo nhỏ chỉ rộng vài điểm ảnh trên màn hình: một nấc bo là đủ (108 tam giác thay vì 300),
  // pháp tuyến vẫn được làm mượt nên ánh sáng trên góc trông vẫn tròn.
  const seg = r <= 0.05 ? 1 : 2;
  const g =
    r > 0.004
      ? geo(`rb|${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, seg, r))
      : geo(`b|${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
  return new THREE.Mesh(g, toMat(color));
}

export function cyl(rTop: number, rBottom: number, h: number, color: Color, seg = 20, open = false) {
  const g = geo(`c|${rTop}|${rBottom}|${h}|${seg}|${open}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open));
  return new THREE.Mesh(g, toMat(color));
}

/** Hình cầu, có thể bóp méo theo từng trục để ra hình trứng, hình dẹt... */
export function ball(r: number, color: Color, sx = 1, sy = 1, sz = 1, seg = 18) {
  const g = geo(`s|${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(8, Math.round(seg * 0.7))));
  const m = new THREE.Mesh(g, toMat(color));
  m.scale.set(sx, sy, sz);
  return m;
}

export function dome(r: number, color: Color, sy = 1, seg = 18) {
  const g = geo(`d|${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2));
  const m = new THREE.Mesh(g, toMat(color));
  m.scale.y = sy;
  return m;
}

export function cone(r: number, h: number, color: Color, seg = 14) {
  const g = geo(`k|${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg));
  return new THREE.Mesh(g, toMat(color));
}

export function capsule(r: number, len: number, color: Color) {
  const g = geo(`cap|${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14));
  return new THREE.Mesh(g, toMat(color));
}

export function torus(R: number, r: number, color: Color, arc = Math.PI * 2, seg = 24) {
  const g = geo(`t|${R}|${r}|${arc}|${seg}`, () => new THREE.TorusGeometry(R, r, 8, seg, arc));
  return new THREE.Mesh(g, toMat(color));
}

export function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
}

export function group(...children: THREE.Object3D[]) {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  return g;
}

export function shadows<T extends THREE.Object3D>(o: T, cast = true, receive = true): T {
  o.traverse((n) => {
    if ((n as THREE.Mesh).isMesh) {
      n.castShadow = cast;
      n.receiveShadow = receive;
    }
  });
  return o;
}

/** Font chữ của giao diện, để chữ vẽ trên canvas (biển hiệu) cùng kiểu với HUD. */
export const ui = { font: "'Arial Rounded MT Bold', 'Helvetica Neue', sans-serif" };

/** Vải/giấy vẽ bằng canvas 2D, dùng cho biển hiệu, mái hiên sọc, nền gạch. */
export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Số giả ngẫu nhiên ổn định theo chỉ số, để đồ trang trí không nhảy lung tung giữa các lần dựng. */
export function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export const PALETTE = {
  cream: 0xfff3dc,
  paper: 0xfffaf0,
  orange: 0xff9f43,
  tomato: 0xee5a3a,
  leaf: 0x5bb85d,
  sky: 0x6ec1e4,
  brown: 0x5a3a22,
  wood: 0xc98b55,
  woodDark: 0x9a6638,
  woodLight: 0xe6b77e,
  steel: 0xb9c2cc,
  steelDark: 0x5a606b,
  iron: 0x34373e,
  white: 0xffffff,
  plate: 0xfdfdf8,
  plateRim: 0x3d7fd6,
};
