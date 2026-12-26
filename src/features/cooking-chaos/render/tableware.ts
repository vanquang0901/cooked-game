import { PALETTE, at, ball, box, cyl, group, mat, torus } from "./kit";

/**
 * Đồ đựng món ăn: đĩa, tô, mẹt tre, ly, nồi đất... dùng chung cho mọi món.
 * Tất cả nằm gọn trong bán kính ~0.3 quanh gốc, đáy ở y = 0.
 */

export function plateBase(r = 0.27) {
  return group(
    at(cyl(r, r * 0.62, 0.04, PALETTE.plate, 28), 0, 0.02, 0),
    at(torus(r - 0.012, 0.012, PALETTE.plateRim, Math.PI * 2, 32), 0, 0.04, 0, Math.PI / 2),
    at(cyl(r * 0.66, r * 0.66, 0.006, 0xf2f2ea, 24), 0, 0.041, 0),
  );
}

export function bowlBase(r: number, h: number, color: number, rim: number) {
  return group(
    at(cyl(r, r * 0.55, h, color, 26), 0, h / 2, 0),
    at(torus(r - 0.01, 0.016, rim, Math.PI * 2, 30), 0, h, 0, Math.PI / 2),
  );
}

/** Tô nước: tô sứ có mặt nước dùng màu `broth`. Đồ ăn đặt lên từ y = `h`. */
export function soupBowl(broth: number, r = 0.27, h = 0.16, color: number = PALETTE.plate, rim: number = PALETTE.plateRim) {
  const g = bowlBase(r, h, color, rim);
  g.add(at(cyl(r - 0.03, r - 0.03, 0.012, broth, 26), 0, h - 0.02, 0));
  return g;
}

/** Mẹt tre lót lá chuối: món nướng, món cuốn, mâm cỗ. Đồ ăn đặt lên từ y = 0.05. */
export function metBase(r = 0.29, leaf = true) {
  const g = group(
    at(cyl(r, r - 0.03, 0.035, 0xd9b36a, 28), 0, 0.0175, 0),
    at(torus(r - 0.008, 0.016, 0xb07f3f, Math.PI * 2, 32), 0, 0.038, 0, Math.PI / 2),
    at(torus(r - 0.07, 0.006, 0xc79a52, Math.PI * 2, 28), 0, 0.037, 0, Math.PI / 2),
  );
  if (leaf) g.add(at(cyl(r - 0.045, r - 0.045, 0.008, 0x4f9a45, 22), 0, 0.04, 0), at(box(0.012, 0.004, (r - 0.05) * 2, 0x7cc25e, 0.001), 0, 0.045, 0, 0, 0.5, 0));
  return g;
}

/** Miếng lá chuối hình chữ nhật. */
export function leafSheet(w = 0.46, d = 0.34) {
  return group(at(box(w, 0.008, d, 0x4f9a45, 0.003), 0, 0.004, 0), at(box(w, 0.004, 0.014, 0x7cc25e, 0.001), 0, 0.009, 0));
}

const GLASS = mat(0xdff3fb, { opacity: 0.32 });

/**
 * Ly thủy tinh trên đế gỗ. `layers` là các lớp nước từ đáy lên, mỗi lớp [màu, tỉ lệ chiều cao].
 * Trả về cả ly lẫn cao độ miệng ly để cắm thêm đồ trang trí.
 */
export function glassBase(layers: [number, number][], r = 0.11, h = 0.3) {
  const g = group(
    at(cyl(0.19, 0.2, 0.025, 0xb97a45, 22), 0, 0.0125, 0),
    at(cyl(0.165, 0.165, 0.006, 0xd9a86a, 20), 0, 0.027, 0),
  );
  let y = 0.035;
  const total = layers.reduce((n, l) => n + l[1], 0) || 1;
  const fill = h * 0.86;
  for (const [color, part] of layers) {
    const lh = (fill * part) / total;
    g.add(at(cyl(r * 0.93, r * 0.86, lh, color, 20), 0, y + lh / 2, 0));
    y += lh;
  }
  g.add(at(cyl(r, r * 0.9, h, GLASS, 20, true), 0, 0.03 + h / 2, 0), at(torus(r, 0.008, 0xffffff, Math.PI * 2, 24), 0, 0.03 + h, 0, Math.PI / 2));
  return { g, top: y, rim: 0.03 + h };
}

/** Ống hút sọc. */
export function straw(x: number, y: number, z: number, color = 0xee5a3a) {
  return at(group(cyl(0.011, 0.011, 0.3, color, 6), at(cyl(0.0115, 0.0115, 0.04, 0xffffff, 6), 0, 0.08, 0)), x, y, z, 0.2, 0, -0.28);
}

/** Chén nước chấm nhỏ. */
export function sauceBowl(sauce: number, r = 0.06, cup = 0xffffff) {
  return group(
    at(cyl(r, r * 0.62, 0.045, cup, 14), 0, 0.0225, 0),
    at(cyl(r * 0.84, r * 0.84, 0.006, sauce, 12), 0, 0.044, 0),
    at(ball(0.011, 0xd9302a, 1.6, 0.6, 1, 6), r * 0.2, 0.05, r * 0.1),
  );
}

/** Nồi đất nhỏ (cái tộ): cá kho, tôm rim. Đồ ăn đặt lên từ y = 0.1. */
export function clayPot(r = 0.15) {
  return group(
    at(cyl(r, r * 0.75, 0.11, 0x8a4f2e, 20), 0, 0.055, 0),
    at(torus(r - 0.004, 0.016, 0x6e3c22, Math.PI * 2, 24), 0, 0.11, 0, Math.PI / 2),
    at(cyl(r - 0.02, r - 0.02, 0.008, 0x5a2f18, 18), 0, 0.095, 0),
    at(box(0.05, 0.03, 0.06, 0x6e3c22, 0.012), -r - 0.015, 0.085, 0),
    at(box(0.05, 0.03, 0.06, 0x6e3c22, 0.012), r + 0.015, 0.085, 0),
  );
}

/** Lát chanh và trái ớt: hai thứ trang trí có mặt ở gần như mọi mâm. */
export function lime(x: number, y: number, z: number, ry = 0) {
  return at(group(ball(0.04, 0x8fcf4a, 1, 0.55, 0.7, 8), at(ball(0.03, 0xdff0a8, 1, 0.5, 0.6, 8), 0, 0.006, 0.006)), x, y, z, 0, ry, 0);
}

export function chili(x: number, y: number, z: number, ry = 0) {
  return at(group(ball(0.022, 0xd9302a, 2.4, 0.8, 0.8, 8), at(cyl(0.005, 0.007, 0.03, 0x3f9a3c, 5), -0.055, 0.008, 0, 0, 0, 1.2)), x, y, z, 0, ry, 0);
}

/** Vài cọng hành lá thái nhỏ rắc lên trên. */
export function scallions(n: number, spread: number, y: number, seed = 0) {
  const g = group();
  for (let i = 0; i < n; i++) {
    const a = (i * 2.399 + seed) % (Math.PI * 2);
    const rr = spread * Math.sqrt((i * 0.618 + seed * 0.37) % 1);
    g.add(at(cyl(0.012, 0.012, 0.012, i % 3 ? 0x5fbf4e : 0x9ede6a, 6), Math.cos(a) * rr, y, Math.sin(a) * rr));
  }
  return g;
}

/** Que xiên tre nằm ngang theo trục x. */
export function skewer(len = 0.44) {
  return at(cyl(0.007, 0.007, len, 0xd9b36a, 5), 0, 0, 0, 0, 0, Math.PI / 2);
}
