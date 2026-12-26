import type * as THREE from "three";
import type { IngId, IngState } from "../types";
import { at, ball, box, capsule, cone, cyl, dome, group, hash, mat, torus } from "./kit";

/**
 * Model nguyên liệu của chín vùng đất mới, dựng bằng khối cơ bản như phần còn lại của game.
 * Mỗi model nằm gọn trong vòng tròn bán kính ~0.25 quanh gốc, đáy ở y = 0.
 */

const CHAR = 0x4a2a16;
const GLASS = mat(0xdff3fb, { opacity: 0.32 });

/** Vài vệt cháy xém của đồ nướng, nằm ngang trên mặt một khối rộng `w`, dài `d`. */
function grillMarks(w: number, d: number, y: number, n = 3) {
  const g = group();
  for (let i = 0; i < n; i++) g.add(at(box(w, 0.01, 0.02, CHAR, 0.004), 0, y, (i - (n - 1) / 2) * (d / n), 0, 0.45, 0));
  return g;
}

// ------------------------------------------------------------------- Miền Tây

function fishWhole() {
  const g = group(
    at(capsule(0.075, 0.26, 0x6f8591), 0, 0.085, 0, 0, 0, Math.PI / 2),
    at(ball(0.07, 0xdfe7e6, 2.5, 0.55, 0.8, 10), 0, 0.055, 0),
    at(cone(0.085, 0.13, 0x566a75, 4), -0.26, 0.085, 0, 0, 0, Math.PI / 2),
    at(box(0.2, 0.05, 0.012, 0x566a75, 0.005), -0.01, 0.165, 0),
    at(ball(0.018, 0xffffff, 1, 1, 1, 6), 0.17, 0.1, 0.055),
    at(ball(0.009, 0x1a1a1a, 1, 1, 1, 5), 0.178, 0.102, 0.068),
    at(ball(0.035, 0x566a75, 1.6, 0.25, 0.8, 6), 0.05, 0.06, 0.08, 0.4, 0.3, 0),
  );
  for (let i = 0; i < 4; i++) g.add(at(ball(0.018, 0x4f626c, 1, 0.5, 1, 6), -0.12 + i * 0.07, 0.15, 0.02));
  return g;
}

function fishSteaks(cooked: boolean) {
  const skin = cooked ? 0x6b3a1c : 0x6f8591;
  const flesh = cooked ? 0xb5692f : 0xf6cdbb;
  const g = group();
  [
    [-0.1, 0.03, 0.3],
    [0.09, 0.06, -0.4],
    [0.0, -0.1, 1.2],
  ].forEach(([x, z, ry]) => {
    const s = group(
      at(cyl(0.085, 0.085, 0.07, skin, 14), 0, 0.035, 0),
      at(cyl(0.07, 0.07, 0.072, flesh, 12), 0, 0.036, 0),
      at(cyl(0.012, 0.012, 0.074, 0xfff3dc, 6), 0, 0.037, 0),
    );
    if (cooked) s.add(at(ball(0.03, 0x7a3f1a, 1.4, 0.2, 1, 6), 0.02, 0.074, 0.01));
    g.add(at(s, x, 0, z, 0, ry, 0));
  });
  if (cooked) g.add(at(ball(0.016, 0xd9302a, 2, 0.7, 0.8, 6), 0.02, 0.085, 0.0, 0, 0.7, 0));
  return g;
}

function shrimps(cooked: boolean) {
  const body = cooked ? 0xff7a45 : 0x9fb4c4;
  const stripe = cooked ? 0xffc9a8 : 0xc9d6df;
  const g = group();
  for (let i = 0; i < 3; i++) {
    const s = group(
      torus(0.075, 0.034, body, Math.PI * 1.25, 14),
      at(torus(0.075, 0.036, stripe, 0.25, 4), 0, 0, 0, 0, 0, 0.9),
      at(torus(0.075, 0.036, stripe, 0.25, 4), 0, 0, 0, 0, 0, 2.2),
      at(cone(0.04, 0.08, cooked ? 0xe8552a : 0x7f95a6, 4), -0.065, -0.07, 0, 0, 0, 2.6),
      at(ball(0.012, 0x1a1a1a, 1, 1, 1, 5), 0.07, 0.03, 0.03),
    );
    g.add(at(s, (i - 1) * 0.13, 0.04, (i % 2) * 0.09 - 0.045, Math.PI / 2, 0, i * 0.9));
  }
  return g;
}

// ------------------------------------------------------------------- Phú Quốc

function squidWhole() {
  const body = 0xf3dfe8;
  const g = group(
    at(capsule(0.075, 0.2, body), -0.03, 0.08, 0, 0, 0, Math.PI / 2),
    at(cone(0.1, 0.12, 0xe9c7d6, 4), -0.2, 0.08, 0, 0, 0, Math.PI / 2),
    at(ball(0.016, 0x1a1a1a, 1, 1, 1, 5), 0.12, 0.1, 0.055),
    at(ball(0.016, 0x1a1a1a, 1, 1, 1, 5), 0.12, 0.1, -0.055),
  );
  for (let i = 0; i < 5; i++) {
    g.add(at(capsule(0.014, 0.12, 0xe9c7d6), 0.2, 0.03, (i - 2) * 0.035, 0, 0, Math.PI / 2 + (i - 2) * 0.12));
  }
  for (let i = 0; i < 5; i++) g.add(at(ball(0.01, 0xc98aa8, 1, 0.5, 1, 5), -0.12 + i * 0.05, 0.152, (hash(i) - 0.5) * 0.06));
  return g;
}

function squidRings(cooked: boolean) {
  const col = cooked ? 0xf0b66a : 0xfbeef2;
  const g = group();
  [
    [-0.1, 0.05, 0.085],
    [0.08, 0.07, 0.075],
    [0.0, -0.09, 0.09],
    [0.13, -0.06, 0.06],
  ].forEach(([x, z, r], i) => {
    g.add(at(torus(r, 0.026, col, Math.PI * 2, 16), x, 0.03 + i * 0.012, z, Math.PI / 2 + (hash(i) - 0.5) * 0.3, 0, 0));
    if (cooked) g.add(at(box(r * 1.9, 0.012, 0.018, CHAR, 0.004), x, 0.056 + i * 0.012, z, 0, 0.5 + i, 0));
  });
  if (cooked) g.add(at(ball(0.014, 0xd9302a, 1.8, 0.6, 0.8, 6), -0.02, 0.07, 0.0));
  return g;
}

function scallopShell(color: number) {
  const g = group(at(ball(0.11, color, 1, 0.3, 1, 12), 0, 0.03, 0), at(box(0.1, 0.03, 0.05, color, 0.01), 0, 0.02, -0.105));
  for (let i = -2; i <= 2; i++) g.add(at(box(0.012, 0.012, 0.17, 0xe6b9a0, 0.004), i * 0.036, 0.058 - Math.abs(i) * 0.008, 0.005, 0, i * 0.16, 0));
  return g;
}

function scallops(cooked: boolean) {
  const g = group();
  if (!cooked) {
    g.add(at(scallopShell(0xf3d9c0), -0.09, 0, 0.03, 0, 0.3, 0), at(scallopShell(0xf7c9b4), 0.1, 0, -0.03, 0, -0.5, 0));
    g.add(at(scallopShell(0xf3d9c0), 0.0, 0.05, 0.02, 0.15, 1.2, 0));
    return g;
  }
  [
    [-0.11, 0.04],
    [0.1, 0.06],
    [0.0, -0.1],
  ].forEach(([x, z], i) => {
    const s = group(
      at(ball(0.1, 0xf7c9b4, 1, 0.28, 1, 12), 0, 0.02, 0),
      at(cyl(0.05, 0.055, 0.035, 0xfff6e8, 10), 0, 0.055, 0),
      at(ball(0.03, 0xf0a04a, 1, 0.3, 1, 6), 0.03, 0.073, 0.0),
      at(cyl(0.011, 0.011, 0.012, 0x5fbf4e, 5), -0.03, 0.078, 0.02),
      at(cyl(0.011, 0.011, 0.012, 0x9ede6a, 5), 0.0, 0.078, -0.035),
      at(ball(0.012, 0xd9a05a, 1, 0.7, 1, 5), 0.01, 0.082, 0.03),
    );
    g.add(at(s, x, 0, z, 0, i * 1.1, 0));
  });
  return g;
}

// ------------------------------------------------------------------- Đà Lạt

function avocado() {
  return group(
    at(ball(0.13, 0x3f6b3a, 1, 1.05, 1, 12), 0, 0.135, 0),
    at(ball(0.085, 0x3f6b3a, 1, 1.1, 1, 10), 0, 0.26, 0),
    at(cyl(0.012, 0.016, 0.03, 0x6b4526, 5), 0, 0.36, 0),
    at(ball(0.025, 0x5f8f52, 1, 1, 1, 6), 0.06, 0.2, 0.09),
  );
}

function avocadoHalves() {
  const half = (x: number, z: number, ry: number, pit: boolean) => {
    const h = group(
      at(ball(0.11, 0x3f6b3a, 1, 0.5, 1.25, 12), 0, 0.03, 0),
      at(ball(0.095, 0xd3e27a, 1, 0.3, 1.25, 12), 0, 0.055, 0),
      at(ball(0.06, 0xf0f2a0, 1, 0.3, 1.2, 10), 0, 0.066, -0.01),
    );
    h.add(pit ? at(ball(0.045, 0x8a5a33, 1, 0.9, 1, 10), 0, 0.085, 0.03) : at(ball(0.04, 0xb9cf63, 1, 0.3, 1, 8), 0, 0.068, 0.03));
    return at(h, x, 0, z, 0, ry, 0);
  };
  return group(half(-0.1, 0.02, 0.3, true), half(0.11, -0.02, -0.4, false));
}

/** Hũ thủy tinh nhỏ đựng trái cây đã xay. */
function pureeJar(color: number, light: number) {
  const shell = at(cyl(0.13, 0.11, 0.24, GLASS, 18, true), 0, 0.12, 0);
  return group(
    at(cyl(0.118, 0.1, 0.17, color, 16), 0, 0.09, 0),
    at(cyl(0.118, 0.118, 0.014, light, 16), 0, 0.18, 0),
    at(ball(0.03, light, 1, 0.5, 1, 6), 0.04, 0.19, 0.02),
    shell,
    at(torus(0.13, 0.008, 0xffffff, Math.PI * 2, 20), 0, 0.24, 0, Math.PI / 2),
    at(cyl(0.11, 0.11, 0.008, 0xcfd8dc, 14), 0, 0.004, 0),
  );
}

function strawberries() {
  const g = group();
  [
    [-0.09, 0.05, 0.2],
    [0.09, 0.03, -0.3],
    [0.0, -0.09, 0.1],
  ].forEach(([x, z, tilt], i) => {
    const s = group(
      at(cone(0.075, 0.15, 0xe8364f, 10), 0, 0.075, 0, Math.PI, 0, 0),
      at(ball(0.076, 0xe8364f, 1, 0.5, 1, 10), 0, 0.145, 0),
    );
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      s.add(at(cone(0.025, 0.06, 0x3f9a3c, 4), Math.cos(a) * 0.04, 0.185, Math.sin(a) * 0.04, Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2));
      s.add(at(ball(0.008, 0xffe08a, 1, 1, 1, 4), Math.cos(a + 0.4) * 0.058, 0.1, Math.sin(a + 0.4) * 0.058));
    }
    g.add(at(s, x, 0, z, tilt, i, tilt * 0.6));
  });
  return g;
}

function milkBottle() {
  return group(
    at(cyl(0.1, 0.1, 0.24, 0xfffdf5, 16), 0, 0.12, 0),
    at(cyl(0.05, 0.1, 0.07, 0xfffdf5, 16), 0, 0.275, 0),
    at(cyl(0.05, 0.05, 0.04, 0xfffdf5, 12), 0, 0.33, 0),
    at(cyl(0.057, 0.057, 0.035, 0x3d8bd6, 12), 0, 0.365, 0),
    at(cyl(0.102, 0.102, 0.1, 0x6ec1e4, 16), 0, 0.12, 0),
    at(ball(0.03, 0xffffff, 1.3, 1, 0.3, 8), 0, 0.125, 0.1),
  );
}

function ricePaper(cooked: boolean) {
  const g = group();
  if (!cooked) {
    for (let i = 0; i < 4; i++) {
      g.add(at(cyl(0.21, 0.21, 0.01, i % 2 ? 0xf5e6c0 : 0xefdcae, 22), (hash(i) - 0.5) * 0.03, 0.006 + i * 0.012, (hash(i + 5) - 0.5) * 0.03));
    }
    for (let i = -2; i <= 2; i++) g.add(at(box(0.36 - Math.abs(i) * 0.05, 0.003, 0.008, 0xd9c08a, 0.001), 0, 0.05, i * 0.07));
    return g;
  }
  g.add(at(cyl(0.22, 0.22, 0.014, 0xe8b765, 22), 0, 0.012, 0), at(torus(0.215, 0.012, 0xc9853a, Math.PI * 2, 24), 0, 0.016, 0, Math.PI / 2));
  for (let i = 0; i < 9; i++) {
    const a = hash(i) * Math.PI * 2;
    const r = Math.sqrt(hash(i + 3)) * 0.17;
    g.add(at(ball(0.03, i % 3 ? 0xf3cf85 : 0xb9742e, 1, 0.3, 1, 6), Math.cos(a) * r, 0.022, Math.sin(a) * r));
  }
  return g;
}

// ------------------------------------------------------------------- Tây Nguyên

function coffeeSack() {
  const g = group(
    at(ball(0.17, 0xb08a5a, 1, 1.0, 0.9, 12), 0, 0.15, 0),
    at(cyl(0.12, 0.14, 0.05, 0x9c7748, 14), 0, 0.29, 0),
    at(torus(0.135, 0.014, 0x7a5a36, Math.PI * 2, 18), 0, 0.28, 0, Math.PI / 2),
    at(box(0.13, 0.08, 0.01, 0x5a3a22, 0.004), 0, 0.16, 0.152),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i < 5 ? 0.075 : 0.025;
    g.add(at(ball(0.032, i % 2 ? 0x4a2c1a : 0x5e3a22, 1, 0.7, 0.75, 6), Math.cos(a) * r, 0.325 + (i < 5 ? 0 : 0.02), Math.sin(a) * r, 0, a, 0));
  }
  return g;
}

function coffeeGround() {
  return group(
    at(cyl(0.17, 0.12, 0.03, 0xffffff, 18), 0, 0.015, 0),
    at(torus(0.165, 0.01, 0x9a6638, Math.PI * 2, 20), 0, 0.03, 0, Math.PI / 2),
    at(dome(0.13, 0x5a3a22, 0.75, 12), 0, 0.03, 0),
    at(ball(0.04, 0x6e4a2c, 1, 0.6, 1, 6), 0.06, 0.07, 0.03),
    at(ball(0.03, 0x4a2c1a, 1, 0.6, 1, 6), -0.05, 0.085, -0.02),
  );
}

function coffeeCup() {
  const shell = at(cyl(0.12, 0.1, 0.19, GLASS, 18, true), 0, 0.115, 0);
  return group(
    at(cyl(0.16, 0.12, 0.022, 0xffffff, 18), 0, 0.011, 0),
    at(cyl(0.108, 0.092, 0.13, 0x2a1710, 16), 0, 0.085, 0),
    at(cyl(0.108, 0.108, 0.01, 0x6e4a2c, 16), 0, 0.152, 0),
    shell,
    at(torus(0.12, 0.008, 0xffffff, Math.PI * 2, 20), 0, 0.21, 0, Math.PI / 2),
  );
}

function chickenWhole() {
  const skin = 0xf3cfa8;
  return group(
    at(ball(0.15, skin, 1.25, 0.85, 1, 12), 0, 0.13, 0),
    at(ball(0.08, 0xf7dcbc, 1.2, 0.7, 1, 8), 0.02, 0.2, 0),
    at(capsule(0.05, 0.1, skin), 0.16, 0.12, 0.09, 0, 0, 1.0),
    at(capsule(0.05, 0.1, skin), 0.16, 0.12, -0.09, 0, 0, 1.0),
    at(ball(0.03, 0xfff3dc, 1, 1, 1, 6), 0.245, 0.185, 0.09),
    at(ball(0.03, 0xfff3dc, 1, 1, 1, 6), 0.245, 0.185, -0.09),
    at(ball(0.055, skin, 1.5, 0.5, 0.7, 8), -0.06, 0.13, 0.14, 0, 0.3, 0),
    at(ball(0.055, skin, 1.5, 0.5, 0.7, 8), -0.06, 0.13, -0.14, 0, -0.3, 0),
  );
}

function chickenPieces(cooked: boolean) {
  const col = cooked ? 0xc9812f : 0xf3cfa8;
  const g = group();
  [
    [-0.1, 0.04, 0.4],
    [0.09, 0.06, -0.5],
    [0.0, -0.09, 1.4],
  ].forEach(([x, z, ry], i) => {
    const pc = group(
      at(ball(0.085, col, 1.25, 0.6, 0.9, 10), 0, 0.05, 0),
      at(cyl(0.014, 0.014, 0.09, 0xfff3dc, 6), 0.11, 0.045, 0, 0, 0, Math.PI / 2),
      at(ball(0.022, 0xfff3dc, 1, 1, 1, 6), 0.16, 0.045, 0),
    );
    if (cooked) pc.add(at(grillMarks(0.14, 0.12, 0.098, 2), 0, 0, 0));
    else pc.add(at(ball(0.03, 0xf7dcbc, 1.4, 0.3, 1, 6), -0.02, 0.094, 0.01));
    g.add(at(pc, x, i === 2 ? 0.0 : 0, z, 0, ry, 0));
  });
  return g;
}

function stickyRiceRaw() {
  const g = group(
    at(cyl(0.19, 0.13, 0.13, 0xc79a5a, 16), 0, 0.065, 0),
    at(torus(0.187, 0.014, 0x9a6f38, Math.PI * 2, 20), 0, 0.13, 0, Math.PI / 2),
    at(torus(0.16, 0.008, 0xa87a42, Math.PI * 2, 18), 0, 0.075, 0, Math.PI / 2),
    at(dome(0.165, 0xfbf6e6, 0.5, 14), 0, 0.12, 0),
  );
  for (let i = 0; i < 6; i++) {
    const a = hash(i + 2) * Math.PI * 2;
    g.add(at(ball(0.022, 0xffffff, 1.6, 0.7, 0.8, 5), Math.cos(a) * 0.09, 0.185 + hash(i) * 0.02, Math.sin(a) * 0.09, 0, a, 0));
  }
  return g;
}

function stickyRiceCooked() {
  const g = group(at(box(0.44, 0.008, 0.32, 0x4f9a45, 0.003), 0, 0.004, 0, 0, 0.3, 0), at(dome(0.15, 0xfffdf2, 0.8, 14), 0, 0.008, 0));
  for (let i = 0; i < 7; i++) {
    const a = hash(i) * Math.PI * 2;
    g.add(at(ball(0.04, 0xffffff, 1, 0.8, 1, 7), Math.cos(a) * 0.1, 0.04 + hash(i + 4) * 0.06, Math.sin(a) * 0.1));
  }
  return g;
}

// ------------------------------------------------------------------- Hội An

function wontons(cooked: boolean) {
  const col = cooked ? 0xe0a040 : 0xf7e3a3;
  const edge = cooked ? 0xb9742e : 0xeed68a;
  const g = group();
  [
    [-0.11, 0.04, 0.2],
    [0.1, 0.06, 1.1],
    [0.0, -0.1, 2.3],
  ].forEach(([x, z, ry]) => {
    const w = group(
      at(box(0.17, cooked ? 0.02 : 0.016, 0.17, edge, 0.006), 0, 0.012, 0, 0, Math.PI / 4, 0),
      at(ball(0.065, col, 1, 0.75, 1, 10), 0, 0.045, 0),
      at(ball(0.03, edge, 1.6, 0.7, 0.6, 6), 0, 0.095, 0, 0, 0.6, 0),
    );
    g.add(at(w, x, 0, z, 0, ry, 0));
  });
  return g;
}

function yellowNoodles(cooked: boolean) {
  const col = cooked ? 0xf7d76a : 0xf2c84b;
  const g = group();
  for (let i = 0; i < 4; i++) {
    g.add(at(torus(0.13 - i * 0.024, 0.024, col, Math.PI * 2, 18), hash(i) * 0.03 - 0.015, 0.025 + i * 0.028, hash(i + 4) * 0.03 - 0.015, Math.PI / 2 + (hash(i + 2) - 0.5) * 0.25, 0, i));
    g.children[g.children.length - 1].scale.set(1, 1, 0.55);
  }
  g.add(at(ball(0.05, col, 1, 0.5, 1, 8), 0, 0.125, 0));
  if (!cooked) g.add(at(box(0.3, 0.012, 0.03, 0xee5a3a, 0.004), 0, 0.075, 0.0, 0, 0.2, 0));
  return g;
}

// ------------------------------------------------------------------- Huế

function batterBowl() {
  return group(
    at(cyl(0.19, 0.11, 0.14, 0xeaf4fb, 18), 0, 0.07, 0),
    at(torus(0.186, 0.014, 0x3d7fd6, Math.PI * 2, 22), 0, 0.14, 0, Math.PI / 2),
    at(torus(0.15, 0.006, 0x3d7fd6, Math.PI * 2, 20), 0, 0.08, 0, Math.PI / 2),
    at(cyl(0.165, 0.165, 0.01, 0xfdfbf3, 18), 0, 0.125, 0),
    at(cyl(0.012, 0.012, 0.26, 0xc98b55, 6), 0.09, 0.2, 0.02, 0, 0, -0.6),
    at(ball(0.04, 0xc98b55, 1, 0.5, 1, 8), 0.02, 0.135, 0.02),
  );
}

function steamedCakes() {
  const g = group();
  [
    [-0.11, 0.05],
    [0.1, 0.06],
    [0.0, -0.1],
  ].forEach(([x, z]) => {
    g.add(
      at(cyl(0.1, 0.065, 0.035, 0xeaf4fb, 14), x, 0.0175, z),
      at(torus(0.098, 0.006, 0x3d7fd6, Math.PI * 2, 16), x, 0.035, z, Math.PI / 2),
      at(cyl(0.085, 0.085, 0.012, 0xfdfbf3, 14), x, 0.036, z),
      at(ball(0.03, 0xffffff, 1, 0.25, 1, 6), x + 0.02, 0.044, z - 0.02),
    );
  });
  return g;
}

function vermicelli(cooked: boolean) {
  const col = cooked ? 0xfdf8ec : 0xf6f1e2;
  const shade = cooked ? 0xe6dcc6 : 0xe4dcc4;
  const g = group();
  // Bún sợi nhỏ, vắt thành từng con: nhiều vòng mảnh xếp chồng, khác hẳn sợi bánh phở to bản.
  [
    [-0.09, 0.04],
    [0.09, 0.05],
    [0.0, -0.09],
  ].forEach(([x, z], k) => {
    for (let i = 0; i < 4; i++) {
      g.add(at(torus(0.085 - i * 0.018, 0.013, i % 2 ? col : shade, Math.PI * 2, 14), x, 0.014 + i * 0.02, z, Math.PI / 2, 0, k + i));
    }
    g.add(at(ball(0.03, col, 1, 0.6, 1, 6), x, 0.09, z));
  });
  if (!cooked) g.add(at(box(0.36, 0.008, 0.3, 0x5fa84a, 0.003), 0, 0.002, -0.02, 0, 0.2, 0));
  return g;
}

function clams(cooked: boolean) {
  const g = group();
  if (!cooked) {
    for (let i = 0; i < 9; i++) {
      const a = hash(i) * Math.PI * 2;
      const r = Math.sqrt(hash(i + 7)) * 0.14;
      const y = 0.03 + (1 - r / 0.14) * 0.07;
      g.add(at(ball(0.055, i % 3 ? 0x6b5a48 : 0x8a765e, 1.15, 0.6, 0.9, 8), Math.cos(a) * r, y, Math.sin(a) * r, hash(i) - 0.5, a, 0));
      g.add(at(torus(0.035, 0.005, 0xc9b79a, Math.PI, 6), Math.cos(a) * r, y + 0.02, Math.sin(a) * r, Math.PI / 2, a, 0));
    }
    return g;
  }
  for (let i = 0; i < 14; i++) {
    const a = hash(i + 1) * Math.PI * 2;
    const r = Math.sqrt(hash(i + 9)) * 0.13;
    g.add(at(ball(0.032, i % 2 ? 0xd9b98a : 0xc9a06a, 1.3, 0.7, 0.9, 6), Math.cos(a) * r, 0.025 + (1 - r / 0.13) * 0.06, Math.sin(a) * r, 0, a, 0));
  }
  g.add(at(ball(0.05, 0x6b5a48, 1.15, 0.3, 0.9, 8), 0.13, 0.02, 0.06, 0, 0.4, 0.5), at(cyl(0.012, 0.012, 0.012, 0x5fbf4e, 5), 0.0, 0.1, 0.0));
  g.add(at(cyl(0.012, 0.012, 0.012, 0x9ede6a, 5), 0.04, 0.085, 0.03), at(cyl(0.012, 0.012, 0.012, 0x5fbf4e, 5), -0.04, 0.08, -0.03));
  return g;
}

// ------------------------------------------------------------------- Hà Nội

function patties(cooked: boolean) {
  const col = cooked ? 0x8a4a26 : 0xe59a8a;
  const g = group();
  [
    [-0.1, 0.04],
    [0.1, 0.05],
    [0.0, -0.1],
  ].forEach(([x, z], i) => {
    const pt = group(at(ball(0.085, col, 1, 0.4, 1, 12), 0, 0.035, 0));
    if (cooked) pt.add(at(grillMarks(0.13, 0.11, 0.068, 2), 0, 0, 0), at(ball(0.025, 0xb9682f, 1.4, 0.3, 1, 6), 0.02, 0.066, 0.03));
    else pt.add(at(ball(0.02, 0xfff0e8, 1.3, 0.4, 1, 6), 0.02, 0.066, 0.01), at(ball(0.014, 0x5fbf4e, 1, 0.5, 1, 5), -0.03, 0.066, -0.02));
    g.add(at(pt, x, 0, z, 0, i * 0.8, 0));
  });
  return g;
}

function tofuBlock() {
  const g = group(at(box(0.3, 0.14, 0.22, 0xfdf6e3, 0.03), 0, 0.07, 0));
  for (let i = -1; i <= 1; i++) g.add(at(box(0.3, 0.003, 0.006, 0xe9dcc0, 0.001), 0, 0.142, i * 0.06));
  g.add(at(box(0.34, 0.01, 0.26, 0x9fd6ee, 0.004), 0, 0.005, 0));
  return g;
}

function tofuCubes(cooked: boolean) {
  const col = cooked ? 0xe6b450 : 0xfdf6e3;
  const g = group();
  [
    [-0.09, 0.06, 0.2],
    [0.09, 0.07, -0.3],
    [-0.07, -0.09, 0.7],
    [0.1, -0.08, 0.1],
    [0.01, 0.0, 0.5],
  ].forEach(([x, z, ry], i) => {
    const c = group(box(0.115, 0.1, 0.115, col, 0.02));
    if (cooked) c.add(at(box(0.09, 0.006, 0.09, 0xc98a2e, 0.003), 0, 0.051, 0));
    g.add(at(c, x, i === 4 ? 0.15 : 0.05, z, 0, ry, 0));
  });
  return g;
}

// ------------------------------------------------------------------- Hạ Long

function cuttlefish() {
  const g = group(
    at(ball(0.15, 0xd9c2a8, 1.3, 0.5, 0.95, 12), -0.03, 0.08, 0),
    at(torus(0.14, 0.02, 0xefe0cc, Math.PI * 2, 18), -0.03, 0.07, 0, Math.PI / 2),
    at(ball(0.07, 0xc9ae90, 1.1, 0.7, 1.2, 8), 0.16, 0.07, 0),
    at(ball(0.018, 0x1a1a1a, 1, 1, 1, 5), 0.19, 0.1, 0.07),
    at(ball(0.018, 0x1a1a1a, 1, 1, 1, 5), 0.19, 0.1, -0.07),
  );
  g.children[1].scale.set(1.3, 0.95, 1);
  for (let i = 0; i < 5; i++) g.add(at(capsule(0.014, 0.06, 0xc9ae90), 0.25, 0.04, (i - 2) * 0.03, 0, 0, Math.PI / 2 + (i - 2) * 0.15));
  for (let i = 0; i < 6; i++) g.add(at(ball(0.016, 0x9a7a5c, 1.6, 0.4, 1, 5), -0.14 + i * 0.045, 0.155 - Math.abs(i - 2.5) * 0.012, (hash(i) - 0.5) * 0.1, 0, 0.6, 0));
  return g;
}

function squidPaste() {
  const g = group(at(dome(0.15, 0xf3e4ee, 0.6, 12), 0, 0, 0));
  for (let i = 0; i < 6; i++) {
    const a = hash(i) * Math.PI * 2;
    g.add(at(ball(0.05, i % 2 ? 0xf9eef4 : 0xe6cfdc, 1, 0.7, 1, 7), Math.cos(a) * 0.08, 0.05 + hash(i + 3) * 0.03, Math.sin(a) * 0.08));
  }
  g.add(at(ball(0.012, 0x3a3a3a, 1, 0.6, 1, 4), 0.03, 0.105, 0.02), at(ball(0.012, 0x3a3a3a, 1, 0.6, 1, 4), -0.04, 0.095, -0.03));
  return g;
}

function squidCakes() {
  const g = group();
  [
    [-0.1, 0.04, 0],
    [0.1, 0.05, 0],
    [0.0, -0.09, 0.03],
  ].forEach(([x, z, y], i) => {
    g.add(
      at(ball(0.09, 0xe3a03c, 1.05, 0.38, 0.95, 12), x, 0.035 + y, z, 0, i, 0),
      at(ball(0.04, 0xc47a26, 1.3, 0.3, 1, 6), x + 0.02, 0.064 + y, z - 0.01),
      at(ball(0.025, 0xf3c46a, 1, 0.3, 1, 6), x - 0.03, 0.066 + y, z + 0.03),
    );
  });
  return g;
}

function oysters(cooked: boolean) {
  const g = group();
  if (!cooked) {
    [
      [-0.09, 0.03, 0.4],
      [0.1, -0.03, -0.6],
      [0.01, 0.04, 1.5],
    ].forEach(([x, z, ry], i) => {
      const o = group(
        at(ball(0.11, 0x8e8a80, 1.3, 0.42, 0.9, 9), 0, 0.045, 0),
        at(ball(0.07, 0xa9a59c, 1.3, 0.3, 0.8, 7), 0.02, 0.075, 0.01),
        at(ball(0.04, 0x77736a, 1.2, 0.3, 0.8, 6), -0.06, 0.07, -0.02),
      );
      g.add(at(o, x, i === 2 ? 0.08 : 0, z, 0, ry, 0.1 * i));
    });
    return g;
  }
  [
    [-0.11, 0.05, 0.3],
    [0.11, 0.04, -0.5],
    [0.0, -0.1, 1.6],
  ].forEach(([x, z, ry]) => {
    const o = group(
      at(ball(0.11, 0x8e8a80, 1.25, 0.3, 0.9, 9), 0, 0.03, 0),
      at(ball(0.09, 0xf0ebe0, 1.25, 0.16, 0.9, 9), 0, 0.05, 0),
      at(ball(0.055, 0xe6d3b0, 1.3, 0.35, 0.9, 8), 0, 0.066, 0),
      at(cyl(0.011, 0.011, 0.012, 0x5fbf4e, 5), 0.03, 0.09, 0.01),
      at(cyl(0.011, 0.011, 0.012, 0x9ede6a, 5), -0.03, 0.088, -0.02),
      at(ball(0.012, 0xb9742e, 1, 0.7, 1, 5), 0.0, 0.092, 0.03),
    );
    g.add(at(o, x, 0, z, 0, ry, 0));
  });
  return g;
}

// ------------------------------------------------------------------- Tây Bắc

function buffaloSlab() {
  return group(
    at(box(0.36, 0.11, 0.25, 0x9c2f2f, 0.05), 0, 0.055, 0),
    at(box(0.3, 0.012, 0.02, 0xe9c7c0, 0.004), 0, 0.111, 0.03, 0, 0.3, 0),
    at(box(0.2, 0.012, 0.016, 0xe9c7c0, 0.004), 0.04, 0.111, -0.06, 0, -0.2, 0),
    at(ball(0.05, 0x7f2222, 1.6, 0.3, 1, 7), -0.08, 0.108, -0.02),
  );
}

function buffaloStrips(cooked: boolean) {
  const col = cooked ? 0x4a2a20 : 0x9c2f2f;
  const g = group();
  for (let i = 0; i < 4; i++) {
    const s = group(box(0.075, 0.06, 0.3, col, 0.022));
    if (cooked) {
      s.add(at(box(0.05, 0.012, 0.26, 0x6e3a2a, 0.004), 0, 0.03, 0), at(box(0.078, 0.02, 0.02, 0xd9b36a, 0.004), 0, 0.02, 0.11));
    } else s.add(at(box(0.077, 0.012, 0.02, 0xe9c7c0, 0.004), 0, 0.026, -0.04));
    g.add(at(s, (i - 1.5) * 0.095, 0.03, (i % 2) * 0.03 - 0.015, 0, (i - 1.5) * 0.1, 0));
  }
  return g;
}

function spiceSprig() {
  const g = group(
    at(cyl(0.17, 0.12, 0.03, 0xc79a5a, 16), 0, 0.015, 0),
    at(torus(0.165, 0.01, 0x9a6f38, Math.PI * 2, 18), 0, 0.03, 0, Math.PI / 2),
  );
  for (let i = 0; i < 11; i++) {
    const a = hash(i) * Math.PI * 2;
    const r = Math.sqrt(hash(i + 5)) * 0.1;
    g.add(at(ball(0.028, i % 3 ? 0x7a5a3a : 0x5c6b34, 1, 1, 1, 6), Math.cos(a) * r, 0.05 + (1 - r / 0.1) * 0.04, Math.sin(a) * r));
  }
  g.add(at(ball(0.024, 0xd9302a, 3, 0.8, 0.8, 6), 0.06, 0.07, 0.09, 0, 0.6, 0), at(ball(0.024, 0xd9302a, 3, 0.8, 0.8, 6), -0.08, 0.06, 0.07, 0, -0.4, 0));
  return g;
}

function spicePaste() {
  return group(
    at(cyl(0.15, 0.095, 0.085, 0xffffff, 16), 0, 0.0425, 0),
    at(torus(0.147, 0.012, 0x3d7fd6, Math.PI * 2, 20), 0, 0.085, 0, Math.PI / 2),
    at(cyl(0.128, 0.128, 0.01, 0x6f7a34, 14), 0, 0.078, 0),
    at(ball(0.04, 0x8a9440, 1, 0.4, 1, 6), 0.02, 0.085, 0.01),
    at(ball(0.014, 0xd9302a, 1.6, 0.6, 1, 5), -0.05, 0.088, 0.03),
    at(ball(0.014, 0xd9302a, 1.6, 0.6, 1, 5), 0.05, 0.088, -0.05, 0, 1, 0),
    at(ball(0.012, 0x4a3a22, 1, 0.6, 1, 5), 0.0, 0.09, 0.07),
  );
}

function corn(cooked: boolean) {
  const kernel = cooked ? 0xe0a52e : 0xf7c93e;
  const g = group(at(capsule(0.075, 0.24, kernel), 0.02, 0.08, 0, 0, 0, Math.PI / 2));
  for (let i = 0; i < 6; i++) {
    for (let k = 0; k < 3; k++) {
      g.add(at(ball(0.022, cooked && (i + k) % 3 === 0 ? CHAR : 0xffe08a, 1, 1, 1, 5), -0.1 + i * 0.05, 0.13 + (k === 1 ? 0.018 : 0), (k - 1) * 0.05));
    }
  }
  if (cooked) {
    g.add(at(cyl(0.012, 0.012, 0.22, 0xd9b36a, 6), -0.27, 0.08, 0, 0, 0, Math.PI / 2));
  } else {
    g.add(at(cone(0.085, 0.2, 0x5fa84a, 6), -0.19, 0.08, 0.02, 0, 0, Math.PI / 2 + 0.15), at(cone(0.07, 0.24, 0x7cc25e, 6), -0.17, 0.065, -0.04, 0.3, 0, Math.PI / 2 - 0.1));
    g.add(at(cyl(0.006, 0.006, 0.09, 0xd9b36a, 4), 0.23, 0.1, 0.0, 0, 0, 1.2), at(cyl(0.006, 0.006, 0.08, 0xc98b55, 4), 0.225, 0.07, 0.02, 0.3, 0, 1.4));
  }
  return g;
}

/** Model của nguyên liệu vùng đất mới, hoặc null nếu `ing` thuộc bộ nguyên liệu gốc. */
export function buildLandIng(ing: IngId, state: IngState): THREE.Group | null {
  const raw = state === "raw";
  const cooked = state === "cooked";
  switch (ing) {
    case "ca":
      return raw ? fishWhole() : fishSteaks(cooked);
    case "tom":
      return shrimps(cooked);
    case "muc":
      return raw ? squidWhole() : squidRings(cooked);
    case "so":
      return scallops(cooked);
    case "bo":
      return raw ? avocado() : cooked ? pureeJar(0xb8d86a, 0xdcf0a0) : avocadoHalves();
    case "dau":
      return cooked ? pureeJar(0xf2607a, 0xffa9b8) : strawberries();
    case "sua":
      return milkBottle();
    case "banhtrang":
      return ricePaper(cooked);
    case "caphe":
      return raw ? coffeeSack() : cooked ? coffeeCup() : coffeeGround();
    case "ga":
      return raw ? chickenWhole() : chickenPieces(cooked);
    case "nep":
      return cooked ? stickyRiceCooked() : stickyRiceRaw();
    case "hoanhthanh":
      return wontons(cooked);
    case "mi":
      return yellowNoodles(cooked);
    case "bot":
      return cooked ? steamedCakes() : batterBowl();
    case "bun":
      return vermicelli(cooked);
    case "hen":
      return clams(cooked);
    case "cha":
      return patties(cooked);
    case "dauphu":
      return raw ? tofuBlock() : tofuCubes(cooked);
    case "mucmai":
      return raw ? cuttlefish() : cooked ? squidCakes() : squidPaste();
    case "hau":
      return oysters(cooked);
    case "trau":
      return raw ? buffaloSlab() : buffaloStrips(cooked);
    case "mackhen":
      return raw ? spiceSprig() : spicePaste();
    case "ngo":
      return corn(cooked);
    default:
      return null;
  }
}
