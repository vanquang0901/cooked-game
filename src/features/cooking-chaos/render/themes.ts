import type * as THREE from "three";
import type { LandId } from "../types";
import { at, ball, box, cone, cyl, group, hash, torus } from "./kit";

/**
 * Diện mạo riêng của từng vùng đất: màu tường, mái, nền, biển hiệu và cảnh phía sau bếp.
 * Phố Ẩm Thực (saigon) không có mục ở đây: nó giữ nguyên cảnh phố gốc trong `world.ts`.
 */
export interface LandTheme {
  sign: string;
  signBg: string;
  signFg: string;
  wall: number;
  roof: number;
  /** Hai màu gạch nền bếp và hai màu nền ngoài bếp (ban ngày; ban đêm được pha thêm màu của khung giờ). */
  floor: [string, string];
  pavement: [string, string];
  awning: [string, string];
  /** Ô trống trong bản đồ là gì: mặt nước hay đá tảng. */
  gap: "water" | "rock";
  lanterns: number[];
  /** Màu mặt nước sau bếp, nếu vùng này nằm bên sông hay biển. */
  water?: number;
  /** Cảnh sau bếp, trải từ x = -2 tới W + 6, z từ -4 tới -1. */
  backdrop: (W: number) => THREE.Object3D[];
}

// ------------------------------------------------------------------ vật cảnh

function palm(x: number, z: number, h: number, lean = 0.12) {
  const g = group(
    at(cyl(0.09, 0.13, h * 0.55, 0x9a7a52, 8), 0, h * 0.275, 0, 0, 0, lean),
    at(cyl(0.075, 0.09, h * 0.5, 0xa88a60, 8), -lean * h * 0.42, h * 0.76, 0, 0, 0, lean * 1.6),
  );
  const tx = -lean * h * 0.8;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    g.add(at(ball(0.2, i % 2 ? 0x3f9a3c : 0x5bb85d, 3.2, 0.22, 0.9, 8), tx + Math.cos(a) * 0.52, h + 0.02 - 0.1 * (i % 2), Math.sin(a) * 0.52, 0, -a, -0.35));
  }
  g.add(at(ball(0.1, 0x7a5a36, 1, 1, 1, 8), tx + 0.1, h - 0.12, 0.06), at(ball(0.1, 0x8a6a40, 1, 1, 1, 8), tx - 0.09, h - 0.14, -0.05));
  return at(g, x, 0, z);
}

function pine(x: number, z: number, h: number, color = 0x2f7a4a) {
  return at(
    group(
      at(cyl(0.08, 0.12, h * 0.35, 0x6b4526, 8), 0, h * 0.175, 0),
      at(cone(h * 0.3, h * 0.42, color, 9), 0, h * 0.46, 0),
      at(cone(h * 0.23, h * 0.36, color, 9), 0, h * 0.7, 0),
      at(cone(h * 0.15, h * 0.3, 0x3f9a5a, 9), 0, h * 0.92, 0),
    ),
    x,
    0,
    z,
  );
}

function tree(x: number, z: number, crown: number, accent: number, h = 1.2) {
  return at(
    group(
      at(cyl(0.11, 0.15, h, 0x8a5a33, 8), 0, h / 2, 0),
      at(ball(0.62, crown, 1, 0.9, 1, 12), 0, h + 0.4, 0),
      at(ball(0.44, accent, 1, 0.9, 1, 10), 0.38, h + 0.16, 0.18),
      at(ball(0.36, accent, 1, 0.9, 1, 10), -0.34, h + 0.3, 0.2),
    ),
    x,
    0,
    z,
  );
}

/** Ghe gỗ chở đầy trái cây, hoặc thuyền đánh cá. */
function boat(x: number, z: number, hull: number, cargo: number[], ry = 0.1, len = 2.2) {
  const g = group(
    at(box(len, 0.3, 0.7, hull, 0.12), 0, 0.14, 0),
    at(cone(0.36, 0.7, hull, 4), len / 2 + 0.22, 0.2, 0, 0, Math.PI / 4, -Math.PI / 2),
    at(cone(0.36, 0.6, hull, 4), -len / 2 - 0.18, 0.2, 0, 0, Math.PI / 4, Math.PI / 2),
    at(box(len - 0.3, 0.04, 0.56, 0xe6c48f, 0.01), 0, 0.3, 0),
    at(cyl(0.03, 0.03, 1.1, 0x6b4526, 6), -len * 0.3, 0.8, 0),
  );
  cargo.forEach((c, k) => {
    for (let i = 0; i < 5; i++) g.add(at(ball(0.13, c, 1, 1, 1, 8), -len * 0.15 + k * 0.5 + (hash(i + k * 7) - 0.5) * 0.4, 0.4 + hash(i + k) * 0.12, (hash(i + 3 + k) - 0.5) * 0.36));
  });
  return at(g, x, 0, z, 0, ry, 0);
}

/** Nhà sàn mái dốc. */
function stiltHouse(x: number, z: number, wall: number, roof: number, w = 2.2) {
  const g = group(at(box(w, 0.9, 1.2, wall, 0.04), 0, 1.25, 0), at(box(w + 0.2, 0.08, 1.4, 0x7a5a36, 0.02), 0, 0.78, 0));
  for (const [px, pz] of [
    [-w / 2 + 0.15, -0.45],
    [w / 2 - 0.15, -0.45],
    [-w / 2 + 0.15, 0.45],
    [w / 2 - 0.15, 0.45],
  ]) {
    g.add(at(cyl(0.06, 0.07, 0.8, 0x6b4526, 6), px, 0.4, pz));
  }
  const top = cone(1, 0.9, roof, 4);
  top.scale.set(w * 0.62, 1, 0.95);
  g.add(at(top, 0, 2.15, 0, 0, Math.PI / 4, 0));
  g.add(at(box(0.4, 0.5, 0.05, 0x4a3526, 0.02), 0, 1.15, 0.61), at(box(0.3, 0.3, 0.05, 0xfff3dc, 0.02), w * 0.3, 1.35, 0.61));
  for (let i = 0; i < 4; i++) g.add(at(box(0.5, 0.04, 0.1, 0x8a6a40, 0.01), 0.1 + i * 0.1, 0.15 + i * 0.18, 0.75 + (3 - i) * 0.12));
  return at(g, x, 0, z);
}

/** Một căn nhà phố có mái ngói, cửa và cửa sổ. `tall` > 2.6 cho nhà ống. */
function house(x: number, z: number, w: number, h: number, wall: number, roof: number, shutter = 0x5aa9c8) {
  const g = group(at(box(w, h, 0.9, wall, 0.05), 0, h / 2, 0), at(box(w + 0.3, 0.16, 1.1, roof, 0.05), 0, h + 0.06, 0, 0.12));
  const cols = w > 2.4 ? 3 : 2;
  for (let i = 0; i < cols; i++) {
    const wx = -w / 2 + ((i + 0.5) * w) / cols;
    if (i === 0) g.add(at(box(0.5, 0.95, 0.06, 0x7a4a2c, 0.03), wx, 0.48, 0.47));
    for (let floor = 0; floor < Math.max(1, Math.floor(h / 1.25)); floor++) {
      const wy = floor === 0 ? h * 0.68 : 0.9 + floor * 1.15;
      if (wy > h - 0.3) continue;
      g.add(at(box(0.46, 0.5, 0.06, 0xfff3dc, 0.02), wx, wy, 0.47), at(box(0.36, 0.4, 0.07, shutter, 0.02), wx, wy, 0.475));
    }
  }
  return at(g, x, 0, z);
}

/** Đảo đá vôi phủ cây. */
function karst(x: number, z: number, r: number, h: number) {
  return at(
    group(
      at(ball(r, 0x8f9a94, 1, h / r, 0.9, 10), 0, h * 0.45, 0),
      at(ball(r * 0.7, 0x7d8a84, 1, (h * 0.8) / r, 0.9, 9), r * 0.6, h * 0.3, 0.2),
      at(ball(r * 0.85, 0x4f9a5a, 1, 0.5, 0.9, 9), 0, h * 1.18, 0),
      at(ball(r * 0.5, 0x3f8a4a, 1, 0.5, 0.9, 8), r * 0.6, h * 0.92, 0.2),
    ),
    x,
    0,
    z,
  );
}

function bush(x: number, z: number, color: number, dot: number, n = 6) {
  const g = group(at(ball(0.4, color, 1.2, 0.75, 1, 10), 0, 0.3, 0), at(ball(0.3, color, 1, 0.8, 1, 9), 0.32, 0.26, 0.1));
  for (let i = 0; i < n; i++) {
    const a = hash(i + x) * Math.PI * 2;
    g.add(at(ball(0.05, dot, 1, 1, 1, 6), Math.cos(a) * 0.34, 0.36 + hash(i + 2) * 0.2, Math.sin(a) * 0.3 + 0.1));
  }
  return at(g, x, 0, z);
}

/** Luống hoa nhiều màu chạy theo trục x. */
function flowerBed(x: number, z: number, len: number, colors: number[]) {
  const g = group(at(box(len, 0.16, 0.5, 0x7a5a36, 0.04), 0, 0.08, 0), at(box(len - 0.1, 0.05, 0.4, 0x4f9a45, 0.02), 0, 0.17, 0));
  const n = Math.round(len / 0.22);
  for (let i = 0; i < n; i++) g.add(at(ball(0.08, colors[i % colors.length], 1, 1, 1, 7), -len / 2 + 0.14 + i * 0.22, 0.27 + hash(i) * 0.06, (hash(i + 5) - 0.5) * 0.24));
  return at(g, x, 0, z);
}

// ------------------------------------------------------------------ chín vùng

export const THEMES: Partial<Record<LandId, LandTheme>> = {
  mientay: {
    sign: "CHỢ NỔI • CÁ KHO TỘ",
    signBg: "#2f7a5a",
    signFg: "#fff3b0",
    wall: 0xc9a06a,
    roof: 0x9a7a45,
    floor: ["#d9b98a", "#c7a573"],
    pavement: ["#b98f5e", "#a87f50"],
    awning: ["#fff6e5", "#2fa39a"],
    gap: "water",
    lanterns: [0x2fb6a8, 0xffc93c, 0xee5a3a, 0x7cc25e],
    water: 0x6fb7a8,
    backdrop: (W) => [
      boat(1.2, -2.5, 0x8a5a33, [0xf2a03a, 0x5fbf4e]),
      boat(W * 0.55, -3.5, 0x6b4526, [0xe8452f, 0xffd447], -0.15),
      boat(W + 1.8, -2.3, 0x9a6638, [0x7cc25e, 0xf2a03a], 0.2),
      palm(-1.7, -1.5, 2.6),
      palm(W * 0.82, -1.35, 2.3, -0.1),
      palm(W + 4.8, -1.6, 3.0),
      stiltHouse(W + 4.4, -3.6, 0xc98b55, 0x7a5a36, 2.0),
      // Bèo lục bình trôi trên sông.
      ...[0, 1, 2, 3, 4].map((i) => at(group(ball(0.22, 0x4f9a45, 1, 0.12, 1, 8), at(ball(0.07, 0xb08fd8, 1, 1.2, 1, 6), 0.02, 0.07, 0)), -1 + i * (W + 5) * 0.24 + hash(i) * 0.8, 0.03, -1.9 - hash(i + 3) * 2)),
    ],
  },

  phuquoc: {
    sign: "CHỢ ĐÊM • HẢI SẢN NƯỚNG",
    signBg: "#1f6fa8",
    signFg: "#ffe27a",
    wall: 0xf3e2c0,
    roof: 0x3d8bd6,
    floor: ["#ecd9b0", "#dfc898"],
    pavement: ["#f0dca8", "#e6cf96"],
    awning: ["#fff6e5", "#3d8bd6"],
    gap: "water",
    lanterns: [0xffc93c, 0x6ec1e4, 0xff9f43, 0xf06aa8],
    water: 0x3fa9d6,
    backdrop: (W) => [
      palm(-1.6, -1.4, 3.0),
      palm(W * 0.3, -1.3, 2.4, -0.14),
      palm(W + 1.2, -1.5, 2.8),
      palm(W + 5.0, -1.3, 2.5, -0.1),
      boat(W * 0.62, -3.0, 0x3d8bd6, [], 0.12, 2.6),
      at(box(0.5, 0.34, 0.03, 0xd9302a, 0.01), W * 0.62 - 0.5, 1.2, -3.0),
      boat(0.4, -3.8, 0xee5a3a, [], -0.2, 1.8),
      // Phao và lưới phơi trên bãi.
      ...[0, 1, 2].map((i) => at(torus(0.2, 0.07, i % 2 ? 0xffffff : 0xee5a3a, Math.PI * 2, 14), W + 2.6 + i * 0.5, 0.1, -1.3 - i * 0.2, Math.PI / 2 - 0.3)),
      ...[0, 1, 2, 3].map((i) => at(ball(0.3 + hash(i) * 0.2, 0xb9b3a6, 1.3, 0.6, 1, 8), W * 0.1 + i * (W * 0.3), 0.1, -1.15 - hash(i + 2) * 0.3)),
    ],
  },

  dalat: {
    sign: "CHỢ ĐÊM • SINH TỐ • BÁNH TRÁNG",
    signBg: "#7a4a9a",
    signFg: "#ffe9f2",
    wall: 0xf2dfe6,
    roof: 0x8a4f5e,
    floor: ["#e9e2d6", "#d8cfc0"],
    pavement: ["#9fc58a", "#93ba7e"],
    awning: ["#fff6e5", "#f06aa8"],
    gap: "rock",
    lanterns: [0xf06aa8, 0xb08fd8, 0xffc93c, 0x9ede6a],
    backdrop: (W) => [
      ...[0, 1, 2, 3, 4, 5, 6].map((i) => pine(-2 + i * ((W + 8) / 6) + hash(i) * 0.6, -1.6 - (i % 2) * 1.5, 2.4 + hash(i + 4) * 1.2, i % 2 ? 0x2f7a4a : 0x25683e)),
      // Biệt thự mái nhọn có ống khói.
      at(
        group(
          at(box(2.4, 1.5, 1.0, 0xfff3dc, 0.05), 0, 0.75, 0),
          at(cone(1.75, 1.3, 0xb5503a, 4), 0, 2.15, 0, 0, Math.PI / 4, 0),
          at(box(0.28, 0.8, 0.28, 0x9a6a5a, 0.03), 0.7, 2.3, 0),
          at(box(0.5, 0.9, 0.06, 0x7a4a2c, 0.03), -0.5, 0.45, 0.51),
          at(box(0.5, 0.5, 0.06, 0x6ec1e4, 0.02), 0.5, 0.95, 0.51),
          at(box(0.4, 0.4, 0.06, 0x6ec1e4, 0.02), 0, 1.9, 0.72),
        ),
        W * 0.42,
        0,
        -3.0,
      ),
      flowerBed(W * 0.18, -1.15, 2.6, [0xf06aa8, 0xffc93c, 0xb08fd8, 0xffffff]),
      flowerBed(W * 0.78, -1.15, 2.6, [0xe8364f, 0xffffff, 0xff9f43, 0xb08fd8]),
      bush(W + 4.4, -1.3, 0x4f9a45, 0xb08fd8, 10),
    ],
  },

  taynguyen: {
    sign: "BUÔN MA THUỘT • CÀ PHÊ PHIN",
    signBg: "#5a3a22",
    signFg: "#ffd98a",
    wall: 0xc98b55,
    roof: 0x6b4526,
    floor: ["#d9b08a", "#c99a70"],
    pavement: ["#b5653a", "#a85a32"],
    awning: ["#ffe9c9", "#8a4f2e"],
    gap: "rock",
    lanterns: [0xee5a3a, 0xffc93c, 0x8a4f2e, 0x5bb85d],
    backdrop: (W) => {
      // Nhà rông: mái tranh cao vút như lưỡi rìu.
      const roof = cone(1, 3.4, 0xc9a06a, 4);
      roof.scale.set(1.7, 1, 0.55);
      const rong = group(
        at(box(2.6, 0.7, 1.1, 0x9a6638, 0.04), 0, 1.05, 0),
        at(box(2.8, 0.08, 1.3, 0x6b4526, 0.02), 0, 0.68, 0),
        at(roof, 0, 3.1, 0, 0, Math.PI / 4, 0),
        at(box(0.5, 0.5, 0.05, 0x4a3526, 0.02), 0, 1.0, 0.56),
      );
      for (const [px, pz] of [
        [-1.1, -0.4],
        [1.1, -0.4],
        [-1.1, 0.4],
        [1.1, 0.4],
      ]) {
        rong.add(at(cyl(0.07, 0.08, 0.7, 0x6b4526, 6), px, 0.35, pz));
      }
      for (let i = 0; i < 4; i++) rong.add(at(box(0.6, 0.04, 0.1, 0x8a6a40, 0.01), 0, 0.12 + i * 0.16, 0.72 + (3 - i) * 0.12));
      // Giàn cồng chiêng.
      const gongs = group(at(cyl(0.04, 0.04, 1.3, 0x6b4526, 6), -0.9, 0.65, 0), at(cyl(0.04, 0.04, 1.3, 0x6b4526, 6), 0.9, 0.65, 0), at(cyl(0.035, 0.035, 1.9, 0x6b4526, 6), 0, 1.3, 0, 0, 0, Math.PI / 2));
      [0.34, 0.27, 0.2].forEach((r, i) => gongs.add(at(cyl(r, r, 0.05, 0xc9973a, 16), -0.5 + i * 0.52, 1.3 - r - 0.08, 0, Math.PI / 2), at(ball(r * 0.3, 0xe6b84a, 1, 1, 0.5, 8), -0.5 + i * 0.52, 1.3 - r - 0.08, 0.04)));
      return [
        at(rong, W * 0.3, 0, -3.0),
        at(gongs, W * 0.74, 0, -1.6),
        ...[0, 1, 2, 3, 4].map((i) => bush(-1.6 + i * ((W + 7) / 4.4) + hash(i) * 0.5, -1.25 - (i % 2) * 0.5, 0x2f7a4a, 0xd9302a, 9)),
        tree(W + 4.6, -2.6, 0x3f8a4a, 0x5bb85d, 1.9),
        tree(-1.9, -3.0, 0x3f8a4a, 0x5bb85d, 1.7),
      ];
    },
  },

  hoian: {
    sign: "PHỐ HỘI • CAO LẦU • MÌ QUẢNG",
    signBg: "#8a4f1a",
    signFg: "#ffe27a",
    wall: 0xf2c24a,
    roof: 0x6e4a3a,
    floor: ["#e6d2a8", "#d6bf90"],
    pavement: ["#c9b99a", "#bcab8a"],
    awning: ["#fff3c2", "#d9302a"],
    gap: "water",
    lanterns: [0xee5a3a, 0xffc93c, 0xf06aa8, 0x2fb6a8, 0xb08fd8, 0xff9f43],
    backdrop: (W) => {
      const out: THREE.Object3D[] = [];
      const walls = [0xf2c24a, 0xf6d37c, 0xeab53a, 0xf9e0a0];
      for (let i = 0; i < 4; i++) {
        const x = -1.4 + i * ((W + 6) / 3.4);
        out.push(house(x, -2.6, 2.7, 2.0 + (i % 2) * 0.5, walls[i], 0x6e4a3a, 0x3f7a5a));
        // Giàn hoa giấy và chùm đèn lồng trước hiên.
        for (let k = 0; k < 6; k++) out.push(at(ball(0.2, k % 2 ? 0xf06aa8 : 0xe84d9a, 1, 0.8, 1, 8), x - 1.0 + k * 0.22 + hash(k + i) * 0.1, 2.0 + (i % 2) * 0.5 + hash(k) * 0.15, -2.05));
        for (let k = 0; k < 3; k++) {
          const c = [0xee5a3a, 0xffc93c, 0x2fb6a8][(k + i) % 3];
          out.push(at(ball(0.13, c, 1, 1.25, 1, 10), x + 0.3 + k * 0.38, 1.35 - (k % 2) * 0.18, -2.05), at(cyl(0.008, 0.008, 0.5, 0x4a2a18, 4), x + 0.3 + k * 0.38, 1.7, -2.05));
        }
      }
      // Cây cầu gỗ có mái che.
      const bridge = group(
        at(box(2.4, 0.5, 0.9, 0x9a4a3a, 0.12), 0, 0.3, 0),
        at(box(2.0, 0.7, 0.8, 0xb5553a, 0.04), 0, 0.9, 0),
        at(box(2.6, 0.16, 1.2, 0x4a3a30, 0.05), 0, 1.36, 0, 0.1),
        at(box(0.6, 0.6, 0.06, 0x2a1a14, 0.2), 0, 0.82, 0.41),
      );
      out.push(at(bridge, W + 4.6, 0, -1.5, 0, -0.3, 0));
      return out;
    },
  },

  hue: {
    sign: "CỐ ĐÔ • BÁNH BÈO • BÚN BÒ",
    signBg: "#6a3d8a",
    signFg: "#ffe27a",
    wall: 0xe9d9b8,
    roof: 0xe6b422,
    floor: ["#d9d2c4", "#c7bfb0"],
    pavement: ["#b9b2a4", "#aca596"],
    awning: ["#fff6e5", "#8a5ab8"],
    gap: "water",
    lanterns: [0xb08fd8, 0xffc93c, 0xee5a3a, 0x8a5ab8],
    backdrop: (W) => {
      const out: THREE.Object3D[] = [at(box(W + 9, 1.5, 0.7, 0x8f8a82, 0.04), W / 2 + 1.5, 0.75, -2.9)];
      for (let i = 0; i < Math.round((W + 9) / 0.7); i++) {
        if (i % 2) out.push(at(box(0.36, 0.26, 0.72, 0x7d7870, 0.02), -3 + i * 0.7, 1.62, -2.9));
      }
      // Cổng thành hai tầng mái ngói vàng.
      const gate = group(
        at(box(2.6, 2.1, 1.0, 0x9a948a, 0.05), 0, 1.05, 0),
        at(box(0.9, 1.3, 0.06, 0x2a1a14, 0.3), 0, 0.65, 0.51),
        at(box(2.2, 0.7, 0.8, 0xc8352b, 0.04), 0, 2.45, 0),
        at(box(3.0, 0.14, 1.3, 0xe6b422, 0.05), 0, 2.86, 0, 0.1),
        at(box(1.6, 0.5, 0.6, 0xc8352b, 0.04), 0, 3.15, 0),
        at(box(2.2, 0.14, 1.0, 0xe6b422, 0.05), 0, 3.46, 0, 0.1),
      );
      out.push(at(gate, W * 0.4, 0, -2.9));
      // Kỳ đài.
      out.push(at(cyl(0.04, 0.05, 3.4, 0xcfd6dc, 6), W + 3.6, 1.7 + 1.5, -2.9), at(box(0.9, 0.56, 0.03, 0xd9302a, 0.01), W + 4.07, 4.3, -2.9), at(ball(0.11, 0xffd447, 1, 1, 0.2, 5), W + 4.07, 4.3, -2.87));
      // Hồ sen và hàng phượng đỏ.
      out.push(at(cyl(1.1, 1.1, 0.04, 0x5aa9a0, 20), W * 0.82, 0.02, -1.5));
      for (let i = 0; i < 6; i++) {
        const a = hash(i) * Math.PI * 2;
        const r = 0.2 + hash(i + 3) * 0.7;
        out.push(at(cyl(0.16, 0.16, 0.012, 0x4f9a45, 10), W * 0.82 + Math.cos(a) * r, 0.05, -1.5 + Math.sin(a) * r * 0.5));
        if (i % 2) out.push(at(ball(0.07, 0xf6a4c0, 1, 1.2, 1, 7), W * 0.82 + Math.cos(a) * r, 0.14, -1.5 + Math.sin(a) * r * 0.5));
      }
      out.push(tree(-1.7, -1.5, 0x4f9a45, 0xe8452f, 1.5), tree(W * 0.12 + 1, -1.4, 0x4f9a45, 0xee5a3a, 1.3), tree(W + 5.2, -1.6, 0x4f9a45, 0xe8452f, 1.4));
      return out;
    },
  },

  hanoi: {
    sign: "PHỐ CỔ • BÚN CHẢ • BÚN ĐẬU",
    signBg: "#1f5a4a",
    signFg: "#ffe9a8",
    wall: 0xe6c98a,
    roof: 0x8a4a3a,
    floor: ["#d6cfc0", "#c4bba8"],
    pavement: ["#b0aca4", "#a39f96"],
    awning: ["#f3ead8", "#2f7a5a"],
    gap: "rock",
    lanterns: [0xee5a3a, 0xffc93c, 0xee5a3a, 0xffd447],
    backdrop: (W) => {
      const out: THREE.Object3D[] = [];
      const walls = [0xe9d28a, 0xa8c8b8, 0xf0b9a0, 0xd9d2c0, 0xb8cbe0, 0xf2dc9a, 0xc9b8d8];
      const n = Math.max(6, Math.round((W + 8) / 1.75));
      for (let i = 0; i < n; i++) {
        const x = -2.4 + i * 1.75;
        const h = 2.6 + hash(i) * 1.6;
        out.push(house(x, -2.7, 1.6, h, walls[i % walls.length], i % 2 ? 0x8a4a3a : 0x6e5a4a, i % 3 ? 0x3f7a5a : 0x7a5a36));
        // Ban công sắt có chậu cây.
        out.push(at(box(1.3, 0.05, 0.3, 0x55585e, 0.01), x, 1.55, -2.1), at(box(1.3, 0.3, 0.03, 0x3a3f4a, 0.01), x, 1.7, -1.96), at(ball(0.16, 0x4fa34a, 1, 1, 1, 8), x + 0.4, 1.75, -2.08));
      }
      // Cột điện với mớ dây rối quen thuộc.
      for (const px of [-0.9, W + 3.2]) out.push(at(cyl(0.07, 0.09, 3.6, 0x77736a, 8), px, 1.8, -1.5), at(box(0.9, 0.08, 0.08, 0x55585e, 0.02), px, 3.3, -1.5));
      for (let i = 0; i < 5; i++) out.push(at(cyl(0.012, 0.012, W + 4.2, 0x2a2d33, 4), W / 2 + 1.15, 3.3 - i * 0.09 - hash(i) * 0.05, -1.5 + (i - 2) * 0.03, 0, 0, Math.PI / 2 + (hash(i + 2) - 0.5) * 0.03));
      out.push(tree(W * 0.5, -1.45, 0x3f8a4a, 0x5bb85d, 1.9), tree(W + 5.0, -1.5, 0x3f8a4a, 0x6cc25a, 1.6));
      // Gánh hàng hoa trên xe đạp.
      const bike = group(
        at(torus(0.26, 0.03, 0x2b2b30, Math.PI * 2, 16), -0.45, 0.29, 0),
        at(torus(0.26, 0.03, 0x2b2b30, Math.PI * 2, 16), 0.45, 0.29, 0),
        at(box(0.9, 0.04, 0.04, 0x3f7a5a, 0.01), 0, 0.5, 0, 0, 0, 0.2),
        at(box(0.5, 0.3, 0.4, 0xd9b36a, 0.04), -0.5, 0.75, 0),
      );
      [0xf06aa8, 0xffc93c, 0xffffff, 0xe8452f, 0xb08fd8].forEach((c, i) => bike.add(at(ball(0.11, c, 1, 1, 1, 7), -0.62 + (i % 3) * 0.13, 0.98 + hash(i) * 0.1, -0.1 + Math.floor(i / 3) * 0.2)));
      out.push(at(bike, W * 0.2, 0, -1.3, 0, 0.2, 0));
      return out;
    },
  },

  halong: {
    sign: "VỊNH HẠ LONG • CHẢ MỰC",
    signBg: "#1f6f8a",
    signFg: "#fff3b0",
    wall: 0xd9e6e2,
    roof: 0x2f7a8a,
    floor: ["#cfdcd8", "#bccbc6"],
    pavement: ["#b98f5e", "#a87f50"],
    awning: ["#fff6e5", "#1f8fb0"],
    gap: "rock",
    lanterns: [0x6ec1e4, 0xffc93c, 0x2fb6a8, 0xffffff],
    water: 0x3f9fb0,
    backdrop: (W) => {
      const out: THREE.Object3D[] = [
        karst(-1.2, -3.2, 1.0, 2.6),
        karst(W * 0.28, -3.8, 0.8, 3.4),
        karst(W * 0.52, -2.6, 0.6, 1.6),
        karst(W * 0.86, -3.6, 1.1, 3.0),
        karst(W + 3.4, -2.9, 0.9, 2.2),
        karst(W + 5.6, -3.9, 0.8, 3.2),
      ];
      // Thuyền buồm nâu.
      const junk = boat(0, 0, 0x7a4a2c, [], 0, 2.4);
      for (const [x, h] of [
        [-0.5, 1.9],
        [0.35, 1.5],
      ]) {
        junk.add(at(cyl(0.035, 0.035, h, 0x5a3a22, 6), x, h / 2 + 0.25, 0));
        for (let i = 0; i < 4; i++) junk.add(at(box(0.04, (h - 0.5) / 4 - 0.03, 0.7 - i * 0.07, 0xc9653a, 0.01), x + 0.04, 0.72 + i * ((h - 0.5) / 4), 0, 0, 0.25, 0));
      }
      out.push(at(junk, W * 0.68, 0, -2.0, 0, 0.25, 0), boat(W * 0.1, -1.9, 0x3d8bd6, [], -0.2, 1.6));
      return out;
    },
  },

  taybac: {
    sign: "CHỢ PHIÊN • GÁC BẾP • XÔI NGŨ SẮC",
    signBg: "#8a2f4a",
    signFg: "#ffe9a8",
    wall: 0xb98f5e,
    roof: 0x5a4a3a,
    floor: ["#d2c2a4", "#c0af8e"],
    pavement: ["#8fb56a", "#84aa60"],
    awning: ["#fff6e5", "#c8352b"],
    gap: "rock",
    lanterns: [0xd9302a, 0xf06aa8, 0xffc93c, 0x2fb6a8, 0x7a4a9a],
    backdrop: (W) => {
      const out: THREE.Object3D[] = [];
      // Núi xa phủ sương.
      [
        [-1.5, 3.6, 0x6f8fa8],
        [W * 0.36, 4.8, 0x5f7f9a],
        [W * 0.8, 3.9, 0x7a98ae],
        [W + 4.6, 4.4, 0x6a8aa4],
      ].forEach(([x, h, c]) => {
        const m = cone(1, h, c, 7);
        m.scale.set(2.6, 1, 1.3);
        out.push(at(m, x, h / 2, -4.2), at(ball(0.9, 0xf4f8fb, 1.6, 0.35, 0.8, 8), x + 0.4, h * 0.55, -3.6));
      });
      // Ruộng bậc thang: những bậc cong xếp chồng.
      const steps = [0x7cc25e, 0xa8cf5a, 0xd9c84a, 0x8fbf52, 0xb9d45e];
      for (const cx of [W * 0.16, W * 0.74]) {
        for (let i = 0; i < 5; i++) out.push(at(cyl(2.4 - i * 0.42, 2.5 - i * 0.42, 0.22, steps[i], 22), cx, 0.11 + i * 0.22, -2.9 - i * 0.12), at(torus(2.4 - i * 0.42, 0.03, 0x6b4526, Math.PI * 2, 26), cx, 0.22 + i * 0.22, -2.9 - i * 0.12, Math.PI / 2));
      }
      out.push(stiltHouse(W + 3.6, -2.4, 0x9a6638, 0x5a4a3a, 2.2));
      // Đào rừng nở hoa.
      out.push(tree(-1.6, -1.4, 0xf6a4c0, 0xf9c4d6, 1.3), tree(W * 0.48, -1.3, 0xf6a4c0, 0xffe0ea, 1.1), tree(W + 5.6, -1.2, 0xf9b4cc, 0xf6a4c0, 1.2));
      return out;
    },
  },
};
