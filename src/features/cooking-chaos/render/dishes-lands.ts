import type * as THREE from "three";
import type { IngId, IngState, RecipeId } from "../types";
import { PALETTE, at, ball, box, capsule, cone, cyl, dome, group, hash, mat, torus } from "./kit";
import { bowlBase, chili, clayPot, glassBase, leafSheet, lime, metBase, plateBase, sauceBowl, scallions, skewer, soupBowl, straw } from "./tableware";

/**
 * Model món ăn hoàn chỉnh của chín vùng đất mới.
 * Món nào cũng ghép từ chính model nguyên liệu đã nấu (thu nhỏ lại) cộng đồ đựng và vài thứ
 * trang trí, nên nhìn món là đoán được nó gồm những gì.
 */

export interface DishParts {
  /** Model một phần nguyên liệu, lấy từ `food.ts` để hai file không phải import vòng. */
  ing: (ing: IngId, state: IngState) => THREE.Group;
  /** Ổ bánh mì xẻ đôi kẹp nhân. */
  baguette: (fill: () => THREE.Object3D[]) => THREE.Group;
}

/** Thu nhỏ rồi đặt một model vào vị trí. */
function put<T extends THREE.Object3D>(m: T, s: number, x: number, y: number, z: number, ry = 0): T {
  m.scale.setScalar(s);
  return at(m, x, y, z, 0, ry, 0);
}

const dots = (n: number, color: number, r: number, spread: number, y: number, seed = 0) => {
  const g = group();
  for (let i = 0; i < n; i++) {
    const a = hash(i + seed) * Math.PI * 2;
    const d = Math.sqrt(hash(i * 3 + seed + 1)) * spread;
    g.add(at(ball(r, color, 1, 0.7, 1, 5), Math.cos(a) * d, y, Math.sin(a) * d));
  }
  return g;
};

/** Khay gỗ to hơn đĩa: thu cả món lại một chút cho vừa khung icon và vừa tay đầu bếp. */
const onTray = (g: THREE.Group) => {
  g.scale.setScalar(0.76);
  return group(g);
};

const board = () => group(at(box(0.56, 0.03, 0.4, 0xb97a45, 0.012), 0, 0.015, 0), at(box(0.5, 0.004, 0.34, 0xd9a86a, 0.002), 0, 0.031, 0), at(leafSheet(0.44, 0.3), 0, 0.032, 0, 0, 0.12, 0));

const mound = (r: number, color: number, x: number, y: number, z: number) => {
  const g = group(dome(r, color, 0.78, 12));
  for (let i = 0; i < 4; i++) {
    const a = hash(i + r * 50) * Math.PI * 2;
    g.add(at(ball(r * 0.26, color, 1, 0.8, 1, 6), Math.cos(a) * r * 0.6, r * 0.3 + hash(i) * r * 0.3, Math.sin(a) * r * 0.6));
  }
  return at(g, x, y, z);
};

const slices = (n: number, color: number, edge: number, x: number, y: number, z: number, ry = 0) => {
  const g = group();
  for (let i = 0; i < n; i++) {
    g.add(at(group(box(0.1, 0.022, 0.07, color, 0.01), at(box(0.1, 0.024, 0.012, edge, 0.004), 0, 0, 0.03)), 0, i * 0.01, i * 0.06 - (n - 1) * 0.03, 0.12, 0.2 * (i - 1), 0.08));
  }
  return at(g, x, y, z, 0, ry, 0);
};

const shreddedChicken = (x: number, y: number, z: number, n = 7) => {
  const g = group();
  for (let i = 0; i < n; i++) {
    g.add(at(box(0.09, 0.016, 0.022, i % 2 ? 0xf7e2bf : 0xe9c58c, 0.006), (hash(i) - 0.5) * 0.14, hash(i + 4) * 0.03, (hash(i + 8) - 0.5) * 0.14, 0, hash(i + 2) * 3, 0));
  }
  return at(g, x, y, z);
};

/** Lát bơ và trái dâu gài miệng ly. */
const avocadoSlice = (x: number, y: number, z: number) => at(group(ball(0.05, 0x3f6b3a, 1, 0.9, 0.3, 8), at(ball(0.04, 0xd3e27a, 1, 0.9, 0.32, 8), 0, 0, 0.004)), x, y, z, 0, 0.5, 0.3);
const berry = (x: number, y: number, z: number) =>
  at(group(at(cone(0.04, 0.08, 0xe8364f, 8), 0, 0, 0, Math.PI, 0, 0), at(ball(0.04, 0xe8364f, 1, 0.5, 1, 8), 0, 0.038, 0), at(cone(0.022, 0.03, 0x3f9a3c, 5), 0, 0.066, 0)), x, y, z, 0.3, 0, 0.2);

const ICE = mat(0xe8f6ff, { opacity: 0.6 });

export function buildLandDish(id: RecipeId, p: DishParts): THREE.Group | null {
  const { ing } = p;
  switch (id) {
    // --------------------------------------------------------------- Miền Tây
    case "cakho": {
      const g = plateBase(0.3);
      g.add(put(ing("rice", "cooked"), 0.85, -0.12, 0.04, -0.03));
      g.add(at(clayPot(0.14), 0.12, 0.04, 0.04), put(ing("ca", "cooked"), 0.5, 0.12, 0.13, 0.04));
      g.add(at(scallions(5, 0.07, 0.19, 2), 0.12, 0, 0.04), chili(0.13, 0.2, 0.05, 0.6));
      return g;
    }
    case "tomrim": {
      const g = plateBase(0.3);
      g.add(put(ing("rice", "cooked"), 0.85, -0.11, 0.04, -0.04));
      g.add(at(ball(0.11, 0xb5651d, 1, 0.1, 0.8, 10), 0.09, 0.047, 0.08), put(ing("tom", "cooked"), 0.72, 0.09, 0.05, 0.08, 0.4));
      g.add(put(ing("cucumber", "chopped"), 0.68, 0.08, 0.045, -0.15, 0.3), at(scallions(5, 0.08, 0.1, 5), 0.09, 0, 0.08));
      return g;
    }
    case "canhchua": {
      const g = soupBowl(0xe9a23b);
      g.add(put(ing("ca", "cooked"), 0.5, -0.07, 0.14, 0.03), put(ing("tomato", "chopped"), 0.5, 0.1, 0.15, 0.06, 0.5));
      g.add(put(ing("rau", "chopped"), 0.5, 0.03, 0.15, -0.11), at(box(0.06, 0.03, 0.05, 0xf7d23e, 0.012), -0.12, 0.16, -0.09, 0, 0.5, 0));
      g.add(at(box(0.05, 0.03, 0.05, 0xf7d23e, 0.012), 0.13, 0.16, -0.06, 0, 0.2, 0), chili(0.0, 0.17, 0.14, 0.4));
      return g;
    }
    case "laumam": {
      const g = group(
        at(cyl(0.2, 0.22, 0.045, 0x34373e, 18), 0, 0.0225, 0),
        at(cyl(0.28, 0.23, 0.13, 0xb9c2cc, 24), 0, 0.11, 0),
        at(torus(0.275, 0.016, 0xdfe5ea, Math.PI * 2, 28), 0, 0.175, 0, Math.PI / 2),
        at(box(0.07, 0.03, 0.1, 0x34373e, 0.012), -0.31, 0.15, 0),
        at(box(0.07, 0.03, 0.1, 0x34373e, 0.012), 0.31, 0.15, 0),
        at(cyl(0.255, 0.255, 0.012, 0x8a5a3a, 24), 0, 0.16, 0),
      );
      g.add(put(ing("ca", "cooked"), 0.5, -0.09, 0.15, 0.05), put(ing("tom", "cooked"), 0.58, 0.1, 0.17, 0.07, 0.5));
      g.add(put(ing("rau", "chopped"), 0.62, 0.02, 0.165, -0.11), chili(-0.02, 0.19, 0.16, 0.3), at(ball(0.03, 0x8e4a9a, 1.4, 0.5, 0.8, 6), -0.15, 0.175, -0.08));
      return g;
    }

    // --------------------------------------------------------------- Phú Quốc
    case "tomnuong": {
      const g = plateBase(0.29);
      g.add(at(leafSheet(0.4, 0.3), 0, 0.042, 0, 0, 0.3, 0));
      g.add(at(skewer(0.46), -0.03, 0.075, 0.03, 0, 0.5, 0), at(skewer(0.46), -0.03, 0.075, 0.1, 0, 0.5, 0), put(ing("tom", "cooked"), 0.8, -0.05, 0.055, 0.05, 0.5));
      g.add(put(ing("cucumber", "chopped"), 0.6, 0.1, 0.05, -0.14, 0.2), at(sauceBowl(0xe8552a, 0.055), 0.17, 0.045, 0.07), lime(-0.17, 0.06, -0.1, 0.4));
      return g;
    }
    case "mucnuong": {
      const g = plateBase(0.29);
      g.add(at(leafSheet(0.4, 0.3), 0, 0.042, 0, 0, -0.2, 0), put(ing("muc", "cooked"), 0.85, -0.05, 0.052, 0.04));
      g.add(put(ing("rau", "chopped"), 0.55, 0.09, 0.05, -0.14), at(sauceBowl(0xb5281e, 0.055), 0.17, 0.045, 0.08), lime(-0.18, 0.06, -0.08, 0.2));
      return g;
    }
    case "sonuong": {
      const g = plateBase(0.29);
      g.add(at(cyl(0.21, 0.21, 0.014, 0xf4f4ee, 20), 0, 0.048, 0), at(dots(14, 0xffffff, 0.02, 0.19, 0.058, 3), 0, 0, 0));
      g.add(put(ing("so", "cooked"), 0.95, 0, 0.055, 0), lime(0.17, 0.07, -0.14, 0.5), at(dots(5, 0xd9a05a, 0.012, 0.12, 0.14, 9), 0, 0, 0));
      return g;
    }
    case "methaisan": {
      const g = metBase(0.31);
      g.add(put(ing("tom", "cooked"), 0.68, -0.13, 0.05, 0.08, 0.4), put(ing("muc", "cooked"), 0.66, 0.13, 0.05, 0.08, -0.3));
      g.add(put(ing("so", "cooked"), 0.66, 0.0, 0.05, -0.14), at(sauceBowl(0xe8552a, 0.05), 0.0, 0.048, 0.02));
      g.add(lime(-0.19, 0.065, -0.1, 0.5), lime(0.19, 0.065, -0.1, -0.5), chili(0.0, 0.065, 0.2, 0.2));
      return g;
    }

    // --------------------------------------------------------------- Đà Lạt
    case "sinhtobo": {
      const { g, top, rim } = glassBase([
        [0xb8d86a, 5],
        [0xdcf0a0, 1],
      ]);
      g.add(at(dome(0.085, 0xe6f4b4, 0.35, 10), 0, top, 0), straw(0.03, rim, -0.02, 0xee5a3a), avocadoSlice(-0.1, rim + 0.01, 0.03));
      return g;
    }
    case "sinhtodau": {
      const { g, top, rim } = glassBase([
        [0xf2607a, 5],
        [0xffb3c0, 1],
      ]);
      g.add(at(dome(0.085, 0xffd0d8, 0.35, 10), 0, top, 0), straw(0.03, rim, -0.02, 0x3d8bd6), berry(-0.1, rim + 0.03, 0.03));
      return g;
    }
    case "sinhtomix": {
      const { g, top, rim } = glassBase(
        [
          [0xb8d86a, 3],
          [0xf2607a, 3],
          [0xfff3dc, 1],
        ],
        0.125,
        0.34,
      );
      g.add(at(dome(0.095, 0xffffff, 0.4, 10), 0, top, 0), straw(0.04, rim, -0.02, 0xffc93c), berry(-0.115, rim + 0.03, 0.03), avocadoSlice(0.1, rim + 0.01, 0.06));
      g.add(at(ball(0.025, 0xe8364f, 1, 1, 1, 6), 0.0, top + 0.045, 0.02));
      return g;
    }
    case "banhtrangnuong": {
      const g = group(at(box(0.56, 0.006, 0.56, 0xfffaf0, 0.002), 0, 0.003, 0, 0, 0.4, 0));
      g.add(at(cyl(0.28, 0.28, 0.016, 0xe8b765, 26), 0, 0.016, 0), at(torus(0.275, 0.014, 0xc9853a, Math.PI * 2, 28), 0, 0.02, 0, Math.PI / 2));
      for (let i = 0; i < 6; i++) {
        const a = hash(i + 1) * Math.PI * 2;
        const r = Math.sqrt(hash(i + 6)) * 0.18;
        g.add(at(ball(0.06, i % 2 ? 0xffd447 : 0xfff3c2, 1.2, 0.16, 1, 8), Math.cos(a) * r, 0.03, Math.sin(a) * r, 0, a, 0));
      }
      g.add(at(scallions(12, 0.22, 0.042, 4), 0, 0, 0), at(dots(8, 0xd9453a, 0.022, 0.2, 0.04, 12), 0, 0, 0), at(dots(6, 0xb9682f, 0.018, 0.2, 0.04, 21), 0, 0, 0));
      for (let i = 0; i < 9; i++) g.add(at(ball(0.014, 0xe8552a, 1, 0.6, 1, 5), -0.2 + i * 0.05, 0.045, Math.sin(i * 1.6) * 0.06 + 0.02));
      return g;
    }

    // --------------------------------------------------------------- Tây Nguyên
    case "capheden": {
      const { g, rim } = glassBase([[0x2a1710, 1]], 0.105, 0.17);
      // Cái phin nhôm úp trên miệng ly.
      g.add(at(cyl(0.15, 0.15, 0.012, 0xcfd6dc, 20), 0, rim + 0.006, 0), at(cyl(0.1, 0.095, 0.085, 0xb9c2cc, 18), 0, rim + 0.054, 0));
      g.add(at(cyl(0.105, 0.105, 0.012, 0xdfe5ea, 18), 0, rim + 0.102, 0), at(ball(0.02, 0x5a606b, 1, 1, 1, 8), 0, rim + 0.122, 0));
      return g;
    }
    case "caphesua": {
      const { g, top, rim } = glassBase(
        [
          [0xfff3dc, 1.2],
          [0x7a4a2a, 4],
        ],
        0.11,
        0.3,
      );
      for (let i = 0; i < 4; i++) {
        const cube = at(box(0.06, 0.06, 0.06, ICE, 0.012), (hash(i) - 0.5) * 0.1, top - 0.01 + hash(i + 3) * 0.02, (hash(i + 6) - 0.5) * 0.1, hash(i), hash(i + 1) * 3, 0);
        g.add(cube);
      }
      g.add(straw(0.035, rim, -0.02, 0x3d8bd6), at(cyl(0.006, 0.006, 0.34, 0xcfd6dc, 5), -0.04, rim - 0.06, 0.03, -0.2, 0, 0.25));
      return g;
    }
    case "ganuong": {
      const g = plateBase(0.3);
      g.add(at(leafSheet(0.42, 0.32), 0, 0.042, 0, 0, 0.25, 0), put(ing("ga", "cooked"), 0.82, -0.08, 0.05, 0.07, 0.3));
      // Hai ống cơm lam, một ống đã chẻ ra lộ cơm nếp bên trong.
      for (const [x, z, ry, open] of [
        [0.07, -0.13, 0.25, 0],
        [0.11, -0.04, 0.1, 1],
      ]) {
        const tube = group(
          at(cyl(0.045, 0.045, 0.26, 0x7fae4a, 12), 0, 0, 0, 0, 0, Math.PI / 2),
          at(cyl(0.036, 0.036, 0.265, 0xfffdf2, 10), 0, 0, 0, 0, 0, Math.PI / 2),
          at(torus(0.045, 0.006, 0x5c8a36, Math.PI * 2, 12), 0.05, 0, 0, 0, Math.PI / 2, 0),
        );
        if (open) tube.add(at(box(0.2, 0.02, 0.06, 0xfffdf2, 0.008), 0, 0.04, 0));
        g.add(at(tube, x, 0.095, z, 0, ry, 0));
      }
      g.add(at(sauceBowl(0x8a9440, 0.052), 0.15, 0.045, 0.13));
      return g;
    }
    case "goiga": {
      const g = bowlBase(0.26, 0.1, 0xb97a45, 0x8a5a33);
      g.add(at(cyl(0.235, 0.235, 0.01, 0x3f9a3c, 22), 0, 0.09, 0), put(ing("rau", "chopped"), 1.15, 0, 0.085, 0));
      g.add(shreddedChicken(0.0, 0.175, 0.03, 9), put(ing("cucumber", "chopped"), 0.62, 0.06, 0.16, -0.12, 0.6));
      g.add(chili(-0.1, 0.19, 0.1, 0.5), lime(0.15, 0.17, 0.08, 0.3), at(dots(5, 0xd9a05a, 0.014, 0.12, 0.2, 2), 0, 0, 0));
      return g;
    }

    // --------------------------------------------------------------- Hội An
    case "hoanhthanh": {
      const g = plateBase(0.29);
      g.add(put(ing("hoanhthanh", "cooked"), 0.98, 0, 0.045, 0));
      for (const [x, z] of [
        [-0.11, 0.04],
        [0.1, 0.06],
        [0.0, -0.1],
      ]) {
        g.add(at(ball(0.045, 0xe8452f, 1, 0.5, 1, 8), x * 0.98, 0.15, z * 0.98), at(ball(0.018, 0xff8a6b, 1, 0.6, 1, 6), x * 0.98 + 0.02, 0.168, z * 0.98));
        g.add(at(cyl(0.011, 0.011, 0.012, 0x5fbf4e, 5), x * 0.98 - 0.02, 0.17, z * 0.98 + 0.01));
      }
      return g;
    }
    case "caolau": {
      const g = soupBowl(0x9a6a3a, 0.27, 0.12, 0xf3ead8, 0x8a5a33);
      g.add(put(ing("mi", "cooked"), 0.85, -0.03, 0.105, 0.02), slices(3, 0xb5694a, 0xc8352b, 0.1, 0.17, 0.03, 0.3));
      g.add(put(ing("rau", "chopped"), 0.5, -0.11, 0.14, -0.09));
      for (let i = 0; i < 5; i++) g.add(at(box(0.045, 0.012, 0.045, 0xe0a040, 0.004), -0.04 + hash(i) * 0.14, 0.2 + i * 0.004, 0.09 + hash(i + 2) * 0.06, 0.2, hash(i) * 3, 0));
      g.add(chili(0.05, 0.19, -0.13, 0.8));
      return g;
    }
    case "comga": {
      const g = plateBase(0.3);
      g.add(mound(0.16, 0xf2d46a, -0.07, 0.04, -0.02), shreddedChicken(-0.07, 0.165, -0.02, 8));
      g.add(put(ing("rau", "chopped"), 0.55, 0.13, 0.045, -0.1), at(sauceBowl(0xd9302a, 0.055), 0.14, 0.045, 0.1));
      for (let i = 0; i < 3; i++) g.add(at(torus(0.03 + i * 0.008, 0.005, 0xfffdf2, Math.PI * 2, 10), -0.05 + i * 0.03, 0.2 + i * 0.004, 0.02, Math.PI / 2 + 0.3, 0, i));
      return g;
    }
    case "miquang": {
      const g = soupBowl(0xe0902a, 0.29, 0.11, PALETTE.plate, 0x3d7fd6);
      g.add(put(ing("mi", "cooked"), 0.9, -0.03, 0.095, 0.03), put(ing("tom", "cooked"), 0.55, 0.11, 0.15, 0.06, 0.4));
      g.add(put(ing("rau", "chopped"), 0.48, -0.11, 0.13, -0.11), at(dots(6, 0xd9a05a, 0.016, 0.1, 0.19, 5), 0, 0, 0.03));
      // Miếng bánh tráng mè cắm nghiêng bên thành tô.
      g.add(at(group(box(0.2, 0.008, 0.15, 0xe6c48f, 0.004), at(dots(8, 0x4a3a22, 0.008, 0.07, 0.006, 3), 0, 0, 0)), 0.08, 0.2, -0.14, -1.0, 0.3, 0));
      g.add(chili(-0.02, 0.19, 0.16, 0.2));
      return g;
    }

    // --------------------------------------------------------------- Huế
    case "banhbeo": {
      const g = group(at(cyl(0.3, 0.28, 0.03, 0x7a4a2c, 26), 0, 0.015, 0), at(torus(0.295, 0.012, 0x5a3a22, Math.PI * 2, 28), 0, 0.03, 0, Math.PI / 2));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.cos(a) * 0.19;
        const z = Math.sin(a) * 0.19;
        g.add(at(cyl(0.085, 0.055, 0.035, 0xeaf4fb, 14), x, 0.0475, z), at(torus(0.083, 0.005, 0x3d7fd6, Math.PI * 2, 14), x, 0.065, z, Math.PI / 2));
        g.add(at(cyl(0.072, 0.072, 0.01, 0xfdfbf3, 12), x, 0.064, z), at(ball(0.03, 0xf08a3a, 1, 0.3, 1, 6), x, 0.072, z));
        g.add(at(cyl(0.01, 0.01, 0.01, 0x5fbf4e, 5), x + 0.03, 0.074, z + 0.01), at(box(0.02, 0.012, 0.02, 0xe0a040, 0.003), x - 0.025, 0.076, z - 0.01));
      }
      g.add(at(sauceBowl(0xb5651d, 0.07), 0, 0.03, 0));
      return g;
    }
    case "comhen": {
      const g = bowlBase(0.26, 0.12, 0xeaf4fb, 0x3d7fd6);
      g.add(at(cyl(0.235, 0.235, 0.01, 0xf6f1e2, 20), 0, 0.105, 0), mound(0.14, 0xffffff, -0.04, 0.1, -0.03));
      g.add(put(ing("hen", "cooked"), 0.62, 0.02, 0.19, 0.04), put(ing("rau", "chopped"), 0.5, -0.13, 0.12, 0.1));
      g.add(at(dots(6, 0xd9a05a, 0.016, 0.07, 0.14, 4), 0.14, 0, -0.02));
      for (let i = 0; i < 4; i++) g.add(at(box(0.04, 0.02, 0.03, 0xe6b450, 0.006), 0.1 + hash(i) * 0.06, 0.14, -0.13 + hash(i + 3) * 0.06, 0.3, hash(i) * 3, 0));
      g.add(at(ball(0.03, 0xb5281e, 1, 0.5, 1, 6), 0.11, 0.135, 0.13));
      return g;
    }
    case "bunbo": {
      const g = soupBowl(0xc8502a, 0.28, 0.17);
      g.add(put(ing("bun", "cooked"), 0.72, -0.05, 0.155, 0.03), slices(3, 0x9a5530, 0x6e3a22, 0.1, 0.18, 0.02, 0.2));
      g.add(at(box(0.07, 0.05, 0.07, 0xe9c9b8, 0.012), -0.02, 0.19, -0.13, 0, 0.5, 0), put(ing("rau", "chopped"), 0.45, -0.14, 0.17, -0.08));
      g.add(chili(0.0, 0.2, 0.16, 0.3), lime(0.15, 0.19, -0.12, 0.6), at(cyl(0.012, 0.016, 0.26, 0xcfe39a, 6), 0.06, 0.2, -0.05, Math.PI / 2, 0, 0.9));
      return g;
    }
    case "banhnam": {
      const g = plateBase(0.3);
      [
        [-0.09, 0.06, 0.5],
        [0.09, 0.08, -0.3],
        [0.0, -0.1, 0.1],
      ].forEach(([x, z, ry], i) => {
        const cake = group(
          at(box(0.24, 0.008, 0.13, 0x4f9a45, 0.003), 0, 0.004, 0),
          at(box(0.18, 0.016, 0.085, 0xfdfbf3, 0.007), 0, 0.016, 0),
          at(box(0.12, 0.008, 0.04, 0xf08a3a, 0.003), 0, 0.028, 0),
          at(ball(0.012, 0x9a5530, 1, 0.7, 1, 5), 0.03, 0.035, 0.005),
          at(ball(0.012, 0x9a5530, 1, 0.7, 1, 5), -0.03, 0.035, -0.005),
        );
        g.add(at(cake, x, 0.043 + i * 0.006, z, 0, ry, 0));
      });
      g.add(at(sauceBowl(0xb5651d, 0.045), 0.18, 0.045, -0.1));
      return g;
    }

    // --------------------------------------------------------------- Hà Nội
    case "buncha":
    case "bunchadb": {
      const big = id === "bunchadb";
      const g = metBase(big ? 0.32 : 0.3);
      // Bát nước chấm ấm ngâm chả, linh hồn của món.
      const bowl = bowlBase(0.15, 0.09, PALETTE.plate, 0x3d7fd6);
      bowl.add(at(cyl(0.132, 0.132, 0.01, 0xd9953a, 18), 0, 0.078, 0), put(ing("cha", "cooked"), 0.5, 0, 0.08, 0));
      bowl.add(at(cyl(0.03, 0.03, 0.006, 0xf08a3a, 8), 0.07, 0.086, -0.06), at(cyl(0.03, 0.03, 0.006, 0xe6f0c0, 8), -0.07, 0.086, -0.06));
      if (big) bowl.add(slices(2, 0x9a5530, CHAR_EDGE, -0.02, 0.1, 0.07, 1.3));
      g.add(at(bowl, -0.12, 0.045, 0.07));
      g.add(put(ing("bun", "cooked"), 0.78, 0.13, 0.05, 0.08), put(ing("rau", "chopped"), 0.72, 0.03, 0.05, -0.15));
      g.add(chili(-0.14, 0.06, -0.14, 0.4));
      if (big) g.add(at(sauceBowl(0xfff3dc, 0.045), 0.19, 0.048, -0.1), at(dots(4, 0xd9302a, 0.01, 0.025, 0.1, 3), 0.19, 0, -0.1));
      return g;
    }
    case "bundau": {
      const g = metBase(0.31);
      for (let i = 0; i < 4; i++) g.add(at(box(0.085, 0.045, 0.07, 0xffffff, 0.014), -0.17 + (i % 2) * 0.095, 0.072, -0.02 + Math.floor(i / 2) * 0.085, 0, 0.1, 0));
      g.add(put(ing("dauphu", "cooked"), 0.62, 0.12, 0.05, 0.02, 0.3), put(ing("cucumber", "chopped"), 0.62, 0.0, 0.05, -0.17, 0.2));
      g.add(at(sauceBowl(0x8a6a8a, 0.065), 0.0, 0.048, 0.17), at(ball(0.028, 0xf0a030, 1, 1, 1, 8), -0.12, 0.075, 0.17), chili(0.13, 0.065, 0.17, 0.5));
      g.add(put(ing("rau", "chopped"), 0.4, 0.17, 0.05, -0.13));
      return g;
    }
    case "banhmicha":
      return p.baguette(() => {
        const out: THREE.Object3D[] = [];
        for (let i = 0; i < 3; i++) {
          out.push(at(group(ball(0.06, 0x8a4a26, 1, 0.45, 1, 10), at(box(0.09, 0.008, 0.016, CHAR_EDGE, 0.003), 0, 0.027, 0, 0, 0.5, 0)), -0.12 + i * 0.12, 0.165, 0.045, 0.3, 0, 0));
        }
        for (let i = 0; i < 4; i++) {
          out.push(at(group(cyl(0.05, 0.05, 0.022, 0x3f8f3c, 12), at(cyl(0.04, 0.04, 0.024, 0xcdeba0, 10), 0, 0.001, 0)), -0.14 + i * 0.09, 0.19, 0.088, 1.0, 0, 0.1));
        }
        out.push(chili(0.02, 0.2, 0.1, 0.2));
        return out;
      });

    // --------------------------------------------------------------- Hạ Long
    case "xoichamuc": {
      const g = plateBase(0.3);
      g.add(put(ing("nep", "cooked"), 0.9, -0.09, 0.042, -0.01, 0.2), put(ing("mucmai", "cooked"), 0.72, 0.11, 0.05, 0.05, 0.4));
      g.add(at(sauceBowl(0xd9302a, 0.05), 0.13, 0.045, -0.15));
      return g;
    }
    case "banhcuon": {
      const g = plateBase(0.3);
      for (let i = 0; i < 4; i++) {
        const roll = at(capsule(0.036, 0.2, 0xfbf8ef), 0, 0, 0, 0, 0, Math.PI / 2);
        roll.scale.set(1, 1, 0.75);
        g.add(at(group(roll), -0.07, 0.07 + (i % 2) * 0.012, -0.11 + i * 0.065, 0, 0.1, 0));
      }
      g.add(at(dots(9, 0xb9682f, 0.013, 0.1, 0.115, 6), -0.07, 0, 0), at(scallions(4, 0.09, 0.115, 2), -0.07, 0, 0));
      g.add(put(ing("mucmai", "cooked"), 0.55, 0.14, 0.05, 0.08, 0.3), put(ing("rau", "chopped"), 0.42, 0.14, 0.05, -0.13));
      g.add(at(sauceBowl(0xb5651d, 0.045), 0.03, 0.045, 0.19));
      return g;
    }
    case "haunuong": {
      const g = plateBase(0.29);
      g.add(at(cyl(0.21, 0.21, 0.014, 0xf4f4ee, 20), 0, 0.048, 0), at(dots(14, 0xffffff, 0.02, 0.19, 0.058, 8), 0, 0, 0));
      g.add(put(ing("hau", "cooked"), 0.98, 0, 0.055, 0), lime(0.18, 0.07, 0.12, 0.5), at(scallions(6, 0.12, 0.16, 7), 0, 0, 0));
      return g;
    }
    case "bunhaisan": {
      const g = soupBowl(0xe8a04a, 0.28, 0.17);
      g.add(put(ing("bun", "cooked"), 0.72, -0.05, 0.155, 0.02), put(ing("tom", "cooked"), 0.5, 0.11, 0.18, 0.07, 0.4));
      g.add(put(ing("mucmai", "cooked"), 0.42, 0.06, 0.19, -0.12), at(ball(0.04, 0xe8452f, 1.2, 0.5, 0.8, 8), -0.15, 0.175, -0.07, 0, 0.4, 0));
      g.add(at(ball(0.04, 0xe8452f, 1.2, 0.5, 0.8, 8), -0.1, 0.175, -0.14, 0, 1.2, 0), at(scallions(7, 0.16, 0.2, 3), 0, 0, 0), chili(-0.03, 0.2, 0.17, 0.3));
      return g;
    }

    // --------------------------------------------------------------- Tây Bắc
    case "ngonuong": {
      const g = board();
      g.add(put(ing("ngo", "cooked"), 0.95, 0.05, 0.04, 0.07, 0.15), put(ing("ngo", "cooked"), 0.95, 0.03, 0.04, -0.09, -0.1));
      return onTray(g);
    }
    case "traugacbep": {
      const g = board();
      g.add(put(ing("trau", "cooked"), 0.85, -0.07, 0.04, 0.0, 0.3));
      for (let i = 0; i < 6; i++) g.add(at(box(0.16, 0.012, 0.016, i % 2 ? 0x6e3a2a : 0x3a201a, 0.004), -0.07 + (hash(i) - 0.5) * 0.12, 0.1 + i * 0.006, (hash(i + 4) - 0.5) * 0.16, 0, hash(i + 2) * 3, 0.1));
      g.add(put(ing("mackhen", "chopped"), 0.55, 0.17, 0.04, 0.08), chili(0.16, 0.055, -0.11, 0.5), lime(0.1, 0.055, -0.13, 0.2));
      return onTray(g);
    }
    case "thitxien": {
      const g = board();
      for (let k = 0; k < 3; k++) {
        const sk = group(skewer(0.44));
        for (let i = 0; i < 4; i++) {
          sk.add(at(group(box(0.065, 0.055, 0.065, i % 2 ? 0x9a5530 : 0x8a4a26, 0.016), at(box(0.066, 0.008, 0.014, CHAR_EDGE, 0.003), 0, 0.028, 0)), -0.15 + i * 0.075, 0, 0, hash(i + k), 0, 0));
        }
        g.add(at(sk, -0.05, 0.075, -0.1 + k * 0.09, 0, 0.12 * (k - 1), 0));
      }
      g.add(put(ing("mackhen", "chopped"), 0.5, 0.19, 0.04, 0.1));
      return onTray(g);
    }
    case "xoingusac": {
      const g = metBase(0.3);
      const colors = [0xfffdf2, 0x7a4a9a, 0xf2c84b, 0xd9453a, 0x5fa84a];
      colors.forEach((c, i) => {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        g.add(mound(0.09, c, Math.cos(a) * 0.16, 0.048, Math.sin(a) * 0.16));
      });
      g.add(put(ing("mackhen", "chopped"), 0.46, 0, 0.048, 0));
      return g;
    }
    case "mamvungcao": {
      const g = metBase(0.33);
      g.add(put(ing("trau", "cooked"), 0.58, -0.15, 0.05, 0.1, 0.5), put(ing("ngo", "cooked"), 0.62, 0.03, 0.05, -0.18, 0.1));
      g.add(mound(0.075, 0xfffdf2, 0.12, 0.048, 0.06), mound(0.075, 0x7a4a9a, 0.2, 0.048, -0.03), mound(0.075, 0xf2c84b, 0.11, 0.048, 0.17));
      g.add(put(ing("mackhen", "chopped"), 0.44, -0.03, 0.048, 0.02), chili(-0.17, 0.065, -0.1, 0.6));
      // Ống tre đựng rượu ngô.
      g.add(at(cyl(0.04, 0.04, 0.13, 0x7fae4a, 10), -0.2, 0.11, -0.03), at(torus(0.04, 0.005, 0x5c8a36, Math.PI * 2, 10), -0.2, 0.13, -0.03, Math.PI / 2));
      return g;
    }
    default:
      return null;
  }
}

const CHAR_EDGE = 0x4a2a16;
