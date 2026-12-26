import * as THREE from "three";
import { PALETTE, at, box, cone, cyl, group, mat } from "./kit";

/** Những khối dùng chung giữa các trạm: thân bàn, thân bếp, bếp lửa. */

export function counterBody(top: number = PALETTE.cream, bodyColor: number = PALETTE.wood) {
  return group(
    at(box(0.94, 0.1, 0.94, PALETTE.woodDark, 0.01), 0, 0.05, 0),
    at(box(1, 0.73, 1, bodyColor, 0.035), 0, 0.465, 0),
    at(box(1.02, 0.09, 1.02, top, 0.035), 0, 0.855, 0),
  );
}

export function drawerFront() {
  return group(
    at(box(0.74, 0.24, 0.03, PALETTE.woodLight, 0.012), 0, 0.58, 0.495),
    at(box(0.22, 0.045, 0.03, PALETTE.woodDark, 0.012), 0, 0.58, 0.515),
    at(box(0.74, 0.26, 0.03, PALETTE.woodLight, 0.012), 0, 0.28, 0.495),
    at(box(0.22, 0.045, 0.03, PALETTE.woodDark, 0.012), 0, 0.28, 0.515),
  );
}

/** Thân bếp gas bằng thép: chảo, nồi, chảo dầu, xửng hấp. */
export function stoveBody() {
  return group(
    at(box(0.94, 0.1, 0.94, PALETTE.iron, 0.01), 0, 0.05, 0),
    at(box(1, 0.73, 1, 0x7d8794, 0.035), 0, 0.465, 0),
    at(box(1.02, 0.09, 1.02, PALETTE.iron, 0.035), 0, 0.855, 0),
    at(box(0.66, 0.34, 0.03, 0x2a2d33, 0.02), 0, 0.36, 0.495),
    at(box(0.5, 0.04, 0.04, PALETTE.steel, 0.015), 0, 0.57, 0.52),
    at(cyl(0.055, 0.055, 0.05, PALETTE.tomato, 12), -0.28, 0.72, 0.5, Math.PI / 2),
    at(cyl(0.055, 0.055, 0.05, PALETTE.tomato, 12), 0.28, 0.72, 0.5, Math.PI / 2),
    at(cyl(0.3, 0.3, 0.012, 0x1d1f23, 24), 0, 0.905, 0),
  );
}

/** Bếp lò đất nung đốt than: nồi đất kho tộ. Miệng lò phía trước để lộ than hồng. */
export function clayStoveBody() {
  return group(
    at(box(0.94, 0.1, 0.94, 0x6e3c22, 0.01), 0, 0.05, 0),
    at(box(1, 0.73, 1, 0xc9744a, 0.06), 0, 0.465, 0),
    at(box(1.02, 0.09, 1.02, 0xa85a36, 0.035), 0, 0.855, 0),
    at(box(0.42, 0.3, 0.03, 0x2a1a14, 0.08), 0, 0.3, 0.495),
    at(box(0.3, 0.08, 0.03, mat(0xff7a1a, { emissive: 0xff5a1f, emissiveIntensity: 0.8 }), 0.03), 0, 0.2, 0.505),
    at(box(1.01, 0.03, 1.01, 0xb5653a, 0.01), 0, 0.62, 0),
    at(cyl(0.3, 0.3, 0.012, 0x2a1a14, 24), 0, 0.905, 0),
  );
}

export interface Fire {
  burner: THREE.Mesh;
  flames: THREE.Object3D[];
}

/**
 * Phần lửa của một bếp: mâm phát sáng (material riêng vì đổi độ sáng theo trạng thái) và các ngọn lửa.
 * `ring` = true: vòng lửa bếp gas. false: đĩa than hồng.
 */
export function makeFire(live: THREE.Group, y: number, r: number, ring: boolean, flames = 6): Fire {
  const burner = new THREE.Mesh(
    ring ? new THREE.TorusGeometry(r, 0.03, 8, 24) : new THREE.CylinderGeometry(r, r, 0.03, 20),
    new THREE.MeshLambertMaterial({ color: ring ? 0x55585e : 0x2a2320, emissive: ring ? 0xff5a1f : 0xff4a12, emissiveIntensity: 0 }),
  );
  at(burner, 0, y, 0, ring ? Math.PI / 2 : 0);
  live.add(burner);
  const out: THREE.Object3D[] = [];
  for (let i = 0; i < flames; i++) {
    const a = (i / flames) * Math.PI * 2 + 0.4;
    const flame = cone(0.045, 0.14, mat(i % 2 ? 0xffc93c : 0xff7a1a, { emissive: 0xff6a00, emissiveIntensity: 0.9 }), 6);
    const rr = ring ? r + 0.05 : r * (0.35 + (i % 3) * 0.25);
    at(flame, Math.cos(a) * rr, y + 0.045, Math.sin(a) * rr);
    flame.visible = false;
    live.add(flame);
    out.push(flame);
  }
  return { burner, flames: out };
}
