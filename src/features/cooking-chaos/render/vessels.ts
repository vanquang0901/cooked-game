import * as THREE from "three";
import type { WareKind } from "../types";
import { at, box, cyl, group, mat, torus } from "./kit";

/**
 * Nồi và chảo nhấc được khỏi bếp. Model viết theo tọa độ của trạm bếp (đáy nồi nằm ở `base`),
 * nhờ vậy cùng một hình dùng cho cả cái nồi trên bếp lẫn cái nồi đầu bếp đang bưng đi.
 */
export interface VesselLook {
  /** Cao độ đáy nồi khi nằm trên bếp. */
  base: number;
  /** Cao độ bày đồ đang nấu. */
  y: number;
  /** Tỉ lệ model khi chỉ có một món và khi có nhiều món. */
  one: number;
  many: number;
  /** Bán kính vòng tròn xếp các món. */
  spread: number;
  /** Mặt nước/dầu trong nồi: bán kính, cao độ, màu khi trống và khi có đồ. null = chảo khô. */
  liquid: { r: number; y: number; empty: number; full: number } | null;
  /** Tỉ lệ khi đầu bếp bưng trên tay, để cái nồi không che mất người. */
  held: number;
}

export const VESSELS: Partial<Record<WareKind, VesselLook>> = {
  pan: { base: 0.9175, y: 0.995, one: 0.95, many: 0.95, spread: 0.12, liquid: null, held: 0.82 },
  pot: { base: 0.915, y: 1.18, one: 0.8, many: 0.6, spread: 0.12, liquid: { r: 0.285, y: 1.2, empty: 0x9bd3ee, full: 0xdcae6a }, held: 0.78 },
  claypot: { base: 0.91, y: 1.13, one: 0.72, many: 0.56, spread: 0.11, liquid: { r: 0.275, y: 1.12, empty: 0x5a2f18, full: 0x9a5a2a }, held: 0.8 },
  fryer: { base: 0.91, y: 1.07, one: 0.8, many: 0.66, spread: 0.14, liquid: { r: 0.335, y: 1.065, empty: 0xf2c24a, full: 0xe9a92e }, held: 0.72 },
};

/** Màu mặt nước khi đồ trong nồi đã cháy khét. */
export const LIQUID_BURNT = 0x3a2c24;

/** Thành nồi rỗng ruột (nhìn từ trên thấy được mặt nước bên trong) cùng cái đáy. */
function shell(rTop: number, rBottom: number, h: number, y: number, color: number, seg: number) {
  return group(
    at(cyl(rTop, rBottom, h, mat(color, { side: THREE.DoubleSide }), seg, true), 0, y, 0),
    at(cyl(rBottom, rBottom, 0.014, color, seg), 0, y - h / 2 + 0.007, 0),
  );
}

/** Thân nồi/chảo, chưa có đồ bên trong. null nếu dụng cụ này gắn liền với bếp. */
export function buildVessel(ware: WareKind): THREE.Group | null {
  switch (ware) {
    case "pan":
      return group(
        at(cyl(0.34, 0.27, 0.075, 0x3b3f47, 26), 0, 0.955, 0),
        at(cyl(0.305, 0.305, 0.01, 0x24262b, 24), 0, 0.99, 0),
        at(torus(0.33, 0.016, 0x4a4f59, Math.PI * 2, 28), 0, 0.993, 0, Math.PI / 2),
        at(box(0.085, 0.04, 0.36, 0x23252a, 0.016), 0, 0.975, 0.47),
      );
    case "pot":
      return group(
        shell(0.31, 0.29, 0.34, 1.085, 0x5f86b8, 26),
        at(torus(0.305, 0.022, 0x8fb0d9, Math.PI * 2, 28), 0, 1.255, 0, Math.PI / 2),
        at(box(0.1, 0.05, 0.16, 0x33373f, 0.02), -0.36, 1.17, 0),
        at(box(0.1, 0.05, 0.16, 0x33373f, 0.02), 0.36, 1.17, 0),
      );
    case "claypot":
      return group(
        shell(0.31, 0.22, 0.25, 1.035, 0x8a4f2e, 22),
        at(torus(0.305, 0.024, 0x6e3c22, Math.PI * 2, 26), 0, 1.16, 0, Math.PI / 2),
        at(box(0.1, 0.05, 0.14, 0x6e3c22, 0.02), -0.36, 1.1, 0),
        at(box(0.1, 0.05, 0.14, 0x6e3c22, 0.02), 0.36, 1.1, 0),
      );
    case "fryer":
      return group(
        shell(0.39, 0.2, 0.2, 1.01, 0x2f3238, 26),
        at(torus(0.385, 0.018, 0x4a4f59, Math.PI * 2, 28), 0, 1.11, 0, Math.PI / 2),
        at(box(0.1, 0.04, 0.14, 0x23252a, 0.016), -0.44, 1.09, 0),
        at(box(0.1, 0.04, 0.14, 0x23252a, 0.016), 0.44, 1.09, 0),
      );
    default:
      return null;
  }
}
