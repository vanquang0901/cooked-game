import * as THREE from "three";
import type { PrepKind, WareKind } from "../types";
import { PALETTE, at, ball, box, cone, cyl, group, hash, mat, torus } from "./kit";
import { clayStoveBody, counterBody, drawerFront, makeFire, stoveBody } from "./station-parts";
import type { StationView, WareLook } from "./stations";

/**
 * Model dụng cụ nấu và trạm sơ chế của chín vùng đất mới.
 * Mỗi hàm thêm khối vào `fixed` (đứng yên, sẽ gộp lưới) và `live` (chuyển động), rồi ghi vào `view`
 * những gì phần hiển thị cần biết: đồ đang nấu bày ở đâu, có lửa không, bộ phận nào quay.
 */

const GLASS = mat(0xdff3fb, { opacity: 0.3 });

const LOOK: WareLook = {
  y: 1,
  one: 0.9,
  many: 0.75,
  spread: 0.12,
  barY: 1.75,
  steamY: 1.1,
  steam: 0xffffff,
  liquid: "none",
  liquidEmpty: 0x9bd3ee,
  liquidFull: 0xdcae6a,
  hideDone: false,
};

/** Mặt nước/dầu/sinh tố: material riêng vì đổi màu theo thứ đang nấu. Gốc hình ở đáy để co giãn theo chiều cao. */
function liquidMesh(live: THREE.Group, r: number, h: number, y: number, color: number, rBottom = r) {
  const geo = new THREE.CylinderGeometry(r, rBottom, h, 22);
  geo.translate(0, h / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  m.position.set(0, y, 0);
  live.add(m);
  return m;
}

function contentsAt(live: THREE.Group, y: number) {
  const g = new THREE.Group();
  g.position.set(0, y, 0);
  live.add(g);
  return g;
}

/** Vỉ sắt: các thanh song song theo trục z trong một khung chữ nhật. */
function grate(w: number, d: number, y: number, bars: number) {
  const g = group(
    at(box(w, 0.018, 0.026, PALETTE.steel, 0.006), 0, y, -d / 2),
    at(box(w, 0.018, 0.026, PALETTE.steel, 0.006), 0, y, d / 2),
  );
  for (let i = 0; i < bars; i++) g.add(at(cyl(0.008, 0.008, d, PALETTE.steel, 5), -w / 2 + ((i + 0.5) * w) / bars, y, 0, Math.PI / 2));
  return g;
}

export function buildLandWare(ware: WareKind, fixed: THREE.Group, live: THREE.Group, view: StationView): boolean {
  switch (ware) {
    case "claypot": {
      fixed.add(
        clayStoveBody(),
        at(cyl(0.31, 0.22, 0.25, 0x8a4f2e, 22), 0, 1.035, 0),
        at(torus(0.305, 0.024, 0x6e3c22, Math.PI * 2, 26), 0, 1.16, 0, Math.PI / 2),
        at(box(0.1, 0.05, 0.14, 0x6e3c22, 0.02), -0.36, 1.1, 0),
        at(box(0.1, 0.05, 0.14, 0x6e3c22, 0.02), 0.36, 1.1, 0),
        // Cái nắp nồi dựng nghiêng bên bếp.
        at(group(cyl(0.2, 0.26, 0.05, 0x8a4f2e, 18), at(ball(0.045, 0x6e3c22, 1, 0.8, 1, 8), 0, 0.045, 0)), 0.32, 0.95, -0.34, 0.5, 0, -0.3),
      );
      const fire = makeFire(live, 0.915, 0.22, false, 5);
      view.burner = fire.burner;
      view.flames = fire.flames;
      view.liquid = liquidMesh(live, 0.275, 0.02, 1.12, 0x5a2f18);
      view.wareContents = contentsAt(live, 1.13);
      view.look = { ...LOOK, y: 1.13, one: 0.72, many: 0.56, spread: 0.11, barY: 1.98, steamY: 1.25, liquid: "pot", liquidEmpty: 0x5a2f18, liquidFull: 0x9a5a2a };
      return true;
    }

    case "grill": {
      fixed.add(
        at(box(0.94, 0.06, 0.8, 0x2a2d33, 0.01), 0, 0.03, 0),
        at(box(1.0, 0.17, 0.82, 0x2f3238, 0.03), 0, 0.83, 0),
        at(box(0.92, 0.04, 0.72, 0x4a4f59, 0.01), 0, 0.32, 0),
        at(box(0.4, 0.24, 0.3, 0x7a5a36, 0.07), -0.2, 0.46, 0.02, 0, 0.2, 0),
        at(box(0.3, 0.012, 0.012, 0x5a3a22, 0.004), -0.2, 0.585, 0.02, 0, 0.2, 0),
        at(grate(0.94, 0.74, 0.965, 10), 0, 0, 0),
        at(box(0.06, 0.04, 0.3, 0x23252a, 0.014), -0.53, 0.94, 0),
        at(box(0.06, 0.04, 0.3, 0x23252a, 0.014), 0.53, 0.94, 0),
      );
      for (const [x, z] of [
        [-0.44, -0.34],
        [0.44, -0.34],
        [-0.44, 0.34],
        [0.44, 0.34],
      ]) {
        fixed.add(at(box(0.07, 0.76, 0.07, 0x3a3f4a, 0.015), x, 0.38, z));
      }
      for (let i = 0; i < 12; i++) fixed.add(at(ball(0.05, i % 3 ? 0x1d1b1a : 0x3a3230, 1.2, 0.6, 1, 6), -0.38 + (i % 6) * 0.15, 0.925, -0.2 + Math.floor(i / 6) * 0.38 + hash(i) * 0.08));
      const coals = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.7), new THREE.MeshLambertMaterial({ color: 0x2a2320, emissive: 0xff4a12, emissiveIntensity: 0 }));
      at(coals, 0, 0.915, 0);
      live.add(coals);
      view.burner = coals;
      for (let i = 0; i < 6; i++) {
        const flame = cone(0.04, 0.11, mat(i % 2 ? 0xffc93c : 0xff7a1a, { emissive: 0xff6a00, emissiveIntensity: 0.9 }), 6);
        at(flame, -0.36 + (i % 3) * 0.36 + hash(i) * 0.08, 0.95, i < 3 ? -0.2 : 0.2);
        flame.visible = false;
        live.add(flame);
        view.flames.push(flame);
      }
      view.wareContents = contentsAt(live, 0.975);
      view.look = { ...LOOK, y: 0.975, one: 0.92, many: 0.78, spread: 0.2, barY: 1.72, steamY: 1.08 };
      return true;
    }

    case "blender": {
      fixed.add(
        counterBody(),
        drawerFront(),
        at(cyl(0.2, 0.25, 0.2, 0xee5a3a, 18), 0, 1.0, 0),
        at(cyl(0.05, 0.05, 0.03, 0xfff3dc, 10), 0, 0.99, 0.235, Math.PI / 2),
        at(cyl(0.15, 0.2, 0.04, 0x34373e, 16), 0, 1.12, 0),
        // Giỏ trái cây bên cạnh cho ra dáng quầy sinh tố.
        at(cyl(0.13, 0.1, 0.07, 0xd9b36a, 12), 0.34, 0.935, -0.32),
        at(ball(0.055, 0xf2a03a, 1, 1, 1, 8), 0.31, 1.0, -0.33),
        at(ball(0.05, 0xe8364f, 1, 1.1, 1, 8), 0.38, 0.995, -0.29),
        at(ball(0.045, 0x8fcf4a, 1, 1, 1, 8), 0.35, 1.03, -0.36),
      );
      const jar = group(
        at(cyl(0.2, 0.15, 0.42, GLASS, 18, true), 0, 0.21, 0),
        at(torus(0.2, 0.01, 0xffffff, Math.PI * 2, 22), 0, 0.42, 0, Math.PI / 2),
        at(box(0.045, 0.24, 0.05, 0xfff3dc, 0.02), 0.25, 0.23, 0),
        at(box(0.07, 0.03, 0.05, 0xfff3dc, 0.012), 0.22, 0.34, 0),
        at(box(0.07, 0.03, 0.05, 0xfff3dc, 0.012), 0.2, 0.12, 0),
        at(cyl(0.21, 0.21, 0.035, 0xee5a3a, 18), 0, 0.445, 0),
        at(cyl(0.06, 0.075, 0.05, 0xc8352b, 10), 0, 0.485, 0),
      );
      at(jar, 0, 1.14, 0);
      live.add(jar);
      view.shake = jar;
      const blade = group(at(box(0.2, 0.012, 0.035, PALETTE.steel, 0.004), 0, 0, 0, 0, 0, 0.15), at(box(0.2, 0.012, 0.035, PALETTE.steel, 0.004), 0, 0, 0, 0, Math.PI / 2, -0.15));
      at(blade, 0, 1.165, 0);
      live.add(blade);
      view.spin = blade;
      view.liquid = liquidMesh(live, 0.185, 0.36, 1.15, 0xffffff, 0.145);
      view.liquid.visible = false;
      view.wareContents = contentsAt(live, 1.17);
      view.look = { ...LOOK, y: 1.17, one: 0.62, many: 0.48, spread: 0.075, barY: 2.08, steam: null, liquid: "tint" };
      return true;
    }

    case "phin": {
      fixed.add(
        counterBody(),
        drawerFront(),
        at(box(0.62, 0.03, 0.52, 0x9a6638, 0.012), -0.05, 0.915, 0.02),
        at(cyl(0.2, 0.2, 0.012, 0xffffff, 18), -0.05, 0.936, 0.02),
        at(cyl(0.15, 0.13, 0.26, GLASS, 18, true), -0.05, 1.07, 0.02),
        at(cyl(0.13, 0.13, 0.01, 0xdff3fb, 16), -0.05, 0.945, 0.02),
        at(cyl(0.22, 0.22, 0.014, 0xcfd6dc, 20), -0.05, 1.207, 0.02),
        at(cyl(0.15, 0.14, 0.13, mat(0xb9c2cc, { side: THREE.DoubleSide }), 18, true), -0.05, 1.279, 0.02),
        at(cyl(0.14, 0.14, 0.01, 0x9aa3ad, 16), -0.05, 1.222, 0.02),
        // Ấm nước sôi.
        at(cyl(0.1, 0.12, 0.15, 0x3d8bd6, 14), 0.33, 0.975, -0.3),
        at(cyl(0.06, 0.1, 0.04, 0x3d8bd6, 14), 0.33, 1.07, -0.3),
        at(ball(0.025, 0x23252a, 1, 1, 1, 8), 0.33, 1.105, -0.3),
        at(cyl(0.018, 0.028, 0.14, 0x3d8bd6, 8), 0.22, 1.0, -0.3, 0, 0, 0.9),
        at(torus(0.07, 0.012, 0x23252a, Math.PI, 12), 0.33, 1.06, -0.3),
      );
      const glass = liquidMesh(live, 0.135, 0.24, 0.95, 0x2a1710, 0.12);
      glass.position.set(-0.05, 0.95, 0.02);
      glass.visible = false;
      view.liquid = glass;
      view.wareContents = contentsAt(live, 1.228);
      view.wareContents.position.set(-0.05, 1.228, 0.02);
      view.look = { ...LOOK, y: 1.228, one: 0.6, many: 0.6, spread: 0, barY: 1.98, steamY: 1.36, liquid: "fill", liquidFull: 0x2a1710, hideDone: true };
      return true;
    }

    case "fryer": {
      fixed.add(
        stoveBody(),
        at(cyl(0.39, 0.2, 0.2, 0x2f3238, 26), 0, 1.01, 0),
        at(torus(0.385, 0.018, 0x4a4f59, Math.PI * 2, 28), 0, 1.11, 0, Math.PI / 2),
        at(box(0.1, 0.04, 0.14, 0x23252a, 0.016), -0.44, 1.09, 0),
        at(box(0.1, 0.04, 0.14, 0x23252a, 0.016), 0.44, 1.09, 0),
        // Vỉ gác ráo dầu sau chảo và đôi đũa dài.
        at(torus(0.16, 0.01, PALETTE.steel, Math.PI, 14), 0, 1.11, -0.32, -0.4, 0, 0),
        at(cyl(0.008, 0.008, 0.5, 0xe6c48f, 5), 0.3, 1.14, 0.2, Math.PI / 2, 0.5, 0),
        at(cyl(0.008, 0.008, 0.5, 0xe6c48f, 5), 0.33, 1.14, 0.22, Math.PI / 2, 0.56, 0),
      );
      const fire = makeFire(live, 0.915, 0.2, true);
      view.burner = fire.burner;
      view.flames = fire.flames;
      view.liquid = liquidMesh(live, 0.335, 0.02, 1.065, 0xf2c24a);
      view.wareContents = contentsAt(live, 1.07);
      view.look = { ...LOOK, y: 1.07, one: 0.8, many: 0.66, spread: 0.14, barY: 1.82, steamY: 1.16, liquid: "pot", liquidEmpty: 0xf2c24a, liquidFull: 0xe9a92e };
      return true;
    }

    case "steamer": {
      const bamboo = mat(0xe0bd77, { side: THREE.DoubleSide });
      fixed.add(
        stoveBody(),
        at(cyl(0.33, 0.3, 0.16, 0x9aa3ad, 24), 0, 0.99, 0),
        at(box(0.1, 0.04, 0.14, 0x55585e, 0.016), -0.37, 1.02, 0),
        at(box(0.1, 0.04, 0.14, 0x55585e, 0.016), 0.37, 1.02, 0),
        at(cyl(0.37, 0.37, 0.13, 0xd9b36a, 24), 0, 1.135, 0),
        at(torus(0.37, 0.014, 0xb07f3f, Math.PI * 2, 28), 0, 1.075, 0, Math.PI / 2),
        at(torus(0.37, 0.014, 0xb07f3f, Math.PI * 2, 28), 0, 1.2, 0, Math.PI / 2),
        at(cyl(0.37, 0.37, 0.14, bamboo, 24, true), 0, 1.27, 0),
        at(cyl(0.355, 0.355, 0.012, 0xcaa25a, 22), 0, 1.212, 0),
        at(torus(0.37, 0.016, 0xb07f3f, Math.PI * 2, 28), 0, 1.34, 0, Math.PI / 2),
      );
      for (let i = -3; i <= 3; i++) fixed.add(at(box(0.012, 0.004, 0.66 - Math.abs(i) * 0.06, 0xb5873f, 0.001), i * 0.09, 1.22, 0));
      const fire = makeFire(live, 0.915, 0.2, true);
      view.burner = fire.burner;
      view.flames = fire.flames;
      view.wareContents = contentsAt(live, 1.225);
      view.look = { ...LOOK, y: 1.225, one: 0.8, many: 0.6, spread: 0.16, barY: 2.12, steamY: 1.42 };
      return true;
    }

    case "brazier": {
      fixed.add(
        at(box(0.94, 0.1, 0.94, 0x6e3c22, 0.01), 0, 0.05, 0),
        at(box(1, 0.62, 1, 0xb5553a, 0.03), 0, 0.41, 0),
        at(box(1.02, 0.07, 1.02, 0x8f8a82, 0.03), 0, 0.745, 0),
        at(cyl(0.37, 0.27, 0.2, 0xc9744a, 22), 0, 0.88, 0),
        at(torus(0.365, 0.02, 0xa85a36, Math.PI * 2, 26), 0, 0.98, 0, Math.PI / 2),
        at(box(0.16, 0.1, 0.03, 0x2a1a14, 0.03), 0, 0.84, 0.33),
        at(grate(0.62, 0.5, 1.0, 8), 0, 0, 0),
      );
      for (const y of [0.25, 0.42, 0.59]) fixed.add(at(box(1.005, 0.014, 1.005, 0xe9c9b8, 0.004), 0, y, 0));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        fixed.add(at(ball(0.05, i % 2 ? 0x1d1b1a : 0x3a3230, 1.2, 0.6, 1, 6), Math.cos(a) * 0.17, 0.965, Math.sin(a) * 0.17));
      }
      const fire = makeFire(live, 0.95, 0.3, false, 5);
      view.burner = fire.burner;
      view.flames = fire.flames;
      // Cái quạt nan: phe phẩy khi có người đứng quạt.
      const fan = group(
        at(cyl(0.17, 0.17, 0.012, 0xe6c48f, 6), 0, 0.2, 0, Math.PI / 2, 0, 0),
        at(torus(0.165, 0.012, 0xc79a52, Math.PI * 2, 6), 0, 0.2, 0),
        at(cyl(0.016, 0.02, 0.2, 0x9a6638, 6), 0, 0.02, 0),
      );
      at(fan, 0.36, 0.86, 0.4, -0.5, 0.4, 0.2);
      fan.userData.rest = fan.rotation.x;
      live.add(fan);
      view.spin = fan;
      view.wareContents = contentsAt(live, 1.01);
      view.look = { ...LOOK, y: 1.01, one: 0.85, many: 0.72, spread: 0.16, barY: 1.74, steamY: 1.1 };
      return true;
    }

    case "smoker": {
      const pole = 0x9fb84a;
      fixed.add(
        at(box(0.94, 0.1, 0.94, 0x55585e, 0.01), 0, 0.05, 0),
        at(box(1, 0.5, 1, 0x8a8f96, 0.07), 0, 0.33, 0),
        at(cyl(0.37, 0.37, 0.03, 0x2a2320, 22), 0, 0.59, 0),
        at(cyl(0.05, 0.055, 0.5, 0x7a4a2c, 8), 0, 0.65, 0, Math.PI / 2, 0, 0.5),
        at(cyl(0.05, 0.055, 0.5, 0x6b3f24, 8), 0, 0.66, 0, Math.PI / 2, 0, -0.6),
        at(cyl(0.045, 0.05, 0.46, 0x8a5a33, 8), 0, 0.7, 0, Math.PI / 2, 0, 1.6),
        at(cyl(0.03, 0.03, 0.96, pole, 8), 0, 1.5, -0.44, 0, 0, Math.PI / 2),
        at(cyl(0.03, 0.03, 0.96, pole, 8), 0, 1.5, 0.44, 0, 0, Math.PI / 2),
        // Chùm ớt và bắp ngô khô treo trên gác.
        at(ball(0.035, 0xd9302a, 1, 2.6, 1, 6), -0.4, 1.33, 0.46),
        at(ball(0.035, 0xd9302a, 1, 2.6, 1, 6), -0.33, 1.3, 0.46, 0, 0, 0.3),
        at(ball(0.05, 0xf2c84b, 1, 2.2, 1, 6), 0.38, 1.3, 0.46),
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        fixed.add(at(ball(0.11, i % 2 ? 0x9aa0a8 : 0x7d838b, 1, 0.75, 1, 7), Math.cos(a) * 0.4, 0.6, Math.sin(a) * 0.4));
      }
      for (const [x, z] of [
        [-0.44, -0.44],
        [0.44, -0.44],
        [-0.44, 0.44],
        [0.44, 0.44],
      ]) {
        fixed.add(at(cyl(0.035, 0.04, 1.1, pole, 8), x, 1.05, z), at(torus(0.037, 0.006, 0x7f9638, Math.PI * 2, 8), x, 1.2, z, Math.PI / 2));
      }
      for (let i = 0; i < 7; i++) fixed.add(at(cyl(0.016, 0.016, 0.92, i % 2 ? 0xc9b06a : 0xb89c58, 6), -0.39 + i * 0.13, 1.53, 0, Math.PI / 2));
      const fire = makeFire(live, 0.615, 0.3, false, 4);
      view.burner = fire.burner;
      view.flames = fire.flames;
      view.wareContents = contentsAt(live, 1.55);
      view.look = { ...LOOK, y: 1.55, one: 0.85, many: 0.72, spread: 0.17, barY: 2.3, steamY: 1.65, steam: 0xcfc8be };
      return true;
    }

    default:
      return false;
  }
}

export function buildPrepStation(kind: PrepKind, fixed: THREE.Group, live: THREE.Group, view: StationView): boolean {
  switch (kind) {
    case "grinder": {
      // Cối xay cà phê quay tay nằm bên trái, khay gỗ bên phải để đặt bao hạt.
      fixed.add(
        counterBody(),
        drawerFront(),
        at(box(0.36, 0.24, 0.36, 0x7a4a2c, 0.03), -0.25, 1.02, -0.08),
        at(box(0.22, 0.1, 0.02, 0x9a6638, 0.008), -0.25, 0.99, 0.105),
        at(ball(0.022, 0xffd447, 1, 1, 1, 8), -0.25, 0.99, 0.125),
        at(cyl(0.18, 0.08, 0.15, 0xb9c2cc, 18), -0.25, 1.215, -0.08),
        at(torus(0.18, 0.012, 0xdfe5ea, Math.PI * 2, 20), -0.25, 1.29, -0.08, Math.PI / 2),
        at(cyl(0.16, 0.16, 0.01, 0x4a2c1a, 16), -0.25, 1.27, -0.08),
        at(box(0.46, 0.03, 0.56, 0xedc891, 0.012), 0.25, 0.915, 0.02),
        at(box(0.4, 0.006, 0.5, 0xf6dcae, 0.002), 0.25, 0.931, 0.02),
      );
      for (let i = 0; i < 6; i++) fixed.add(at(ball(0.028, i % 2 ? 0x4a2c1a : 0x5e3a22, 1, 0.7, 0.75, 6), -0.25 + (hash(i) - 0.5) * 0.2, 1.285, -0.08 + (hash(i + 4) - 0.5) * 0.2, 0, i, 0));
      const crank = group(
        at(cyl(0.022, 0.022, 0.1, PALETTE.steel, 8), 0, 0.05, 0),
        at(box(0.24, 0.022, 0.035, PALETTE.steel, 0.008), 0.11, 0.1, 0),
        at(cyl(0.014, 0.014, 0.08, PALETTE.steel, 6), 0.22, 0.14, 0),
        at(ball(0.035, PALETTE.tomato, 1, 1, 1, 8), 0.22, 0.19, 0),
      );
      at(crank, -0.25, 1.27, -0.08);
      live.add(crank);
      view.spin = crank;
      view.top = 0.935;
      view.itemAt = [0.25, 0.02];
      return true;
    }

    case "mortar": {
      // Cối đá to giữa bàn: đồ cần giã nằm ngay trong lòng cối.
      fixed.add(
        counterBody(),
        drawerFront(),
        at(cyl(0.36, 0.25, 0.25, 0x8f8a82, 20), 0, 1.025, 0),
        at(torus(0.35, 0.03, 0xa9a59c, Math.PI * 2, 24), 0, 1.15, 0, Math.PI / 2),
        at(cyl(0.3, 0.3, 0.012, 0x6f6b64, 20), 0, 1.06, 0),
        at(torus(0.3, 0.012, 0x7d7870, Math.PI * 2, 20), 0, 0.93, 0, Math.PI / 2),
      );
      const pestle = group(
        at(cyl(0.04, 0.055, 0.5, 0xb97a45, 10), 0, 0.3, 0),
        at(ball(0.075, 0x8f6a45, 1, 0.9, 1, 10), 0, 0.05, 0),
        at(ball(0.045, 0xc98b55, 1, 1, 1, 8), 0, 0.56, 0),
      );
      at(pestle, 0.2, 1.3, -0.16, 0.25, 0, -0.45);
      pestle.userData.restY = 1.3;
      live.add(pestle);
      view.spin = pestle;
      view.top = 1.07;
      return true;
    }

    default:
      return false;
  }
}
