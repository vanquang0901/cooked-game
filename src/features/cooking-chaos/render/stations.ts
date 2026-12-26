import * as THREE from "three";
import type { IngId, Station } from "../types";
import { buildCleanPlate, buildIng } from "./food";
import { fuse, fused } from "./fuse";
import { PALETTE, at, ball, box, cyl, dome, group, hash, shadows, torus } from "./kit";
import { counterBody, drawerFront, makeFire, stoveBody } from "./station-parts";
import { buildLandWare, buildPrepStation } from "./stations-lands";
import { VESSELS, buildVessel } from "./vessels";

/**
 * Model các trạm trong bếp. Mỗi trạm tách thành hai phần:
 *  - fixed: thân bàn và đồ trang trí đứng yên, sẽ được gộp lưới để vẽ nhanh;
 *  - live: phần chuyển động hoặc đổi theo trạng thái (lửa, đồ trong nồi, đĩa trên giá...).
 */
/** Cách một dụng cụ nấu bày đồ đang nấu, để phần hiển thị không phải biết từng loại. */
export interface WareLook {
  /** Cao độ đặt đồ đang nấu. */
  y: number;
  /** Tỉ lệ model khi chỉ có một món và khi có nhiều món. */
  one: number;
  many: number;
  /** Bán kính vòng tròn xếp các món. */
  spread: number;
  /** Cao độ thanh tiến độ và chỗ bốc hơi. */
  barY: number;
  steamY: number;
  /** Màu hơi/khói bốc lên khi nấu; null = không bốc hơi (máy xay). */
  steam: number | null;
  /**
   * pot: mặt nước đổi màu khi có đồ. tint: chất lỏng lấy màu của nguyên liệu (sinh tố).
   * fill: ly đầy dần theo tiến độ (cà phê phin).
   */
  liquid: "none" | "pot" | "tint" | "fill";
  liquidEmpty: number;
  liquidFull: number;
  /** Nấu xong thì ẩn model nguyên liệu, chỉ còn chất lỏng (ly cà phê, cối sinh tố). */
  hideDone: boolean;
}

export interface StationView {
  station: Station;
  fixed: THREE.Group;
  live: THREE.Group;
  /** Cao độ mặt đặt đồ. */
  top: number;
  flames: THREE.Object3D[];
  burner: THREE.Mesh | null;
  /** Thân nồi/chảo nhấc được khỏi bếp: ẩn đi khi đầu bếp đã bưng nó đi. */
  vessel: THREE.Object3D | null;
  /** Nơi hiển thị nguyên liệu trong nồi/chảo. */
  wareContents: THREE.Group | null;
  liquid: THREE.Mesh | null;
  rackPlates: THREE.Object3D[];
  sinkPlates: THREE.Object3D[];
  water: THREE.Mesh | null;
  bell: THREE.Object3D | null;
  contentsKey: string;
  look: WareLook | null;
  /** Tâm trạm đang hiển thị và độ nhấc khỏi sàn: chỉ khác vị trí thật khi trạm trên mâm xoay đang nhảy chỗ. */
  x: number;
  z: number;
  lift: number;
  /** Trạm nằm trên mâm xoay: phần `fixed` không gộp vào lưới tĩnh để còn dời chỗ được. */
  move: { c: number; r: number; fromX: number; fromZ: number; fromRot: number; t: number } | null;
  /** Các mũi tên chạy trên mặt băng chuyền. */
  arrows: THREE.Object3D[];
  /** Bộ phận chuyển động khi làm việc: tay quay cối xay, chày, lưỡi máy xay, quạt nan. */
  spin: THREE.Object3D | null;
  /** Bộ phận rung khi máy chạy. */
  shake: THREE.Object3D | null;
  /** Chỗ đặt món đồ, lệch so với tâm trạm (tọa độ của trạm trước khi xoay). */
  itemAt: [number, number];
  /** Tọa độ thế giới của chỗ đặt món đồ, tính sẵn từ `itemAt` và hướng trạm. */
  itemX: number;
  itemZ: number;
  /** Độ nảy còn lại của chày sau một nhát giã (0..1). */
  kick: number;
}

const FACE_ROT = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

/** Thùng chỉ bày một món thật to (bao, rổ, thau): nguyên liệu → tỉ lệ phóng. */
const BIG_PILE: Partial<Record<IngId, number>> = { caphe: 2, nep: 2, bot: 1.95, banhtrang: 1.75, dauphu: 1.9, mackhen: 2, ga: 1.55 };
/** Thùng xếp ba con nằm song song. */
const LONG_PILE = new Set<IngId>(["ca", "muc", "mucmai", "ngo", "trau"]);
const ICED = new Set<IngId>(["ca", "tom", "muc", "so", "mucmai", "hau", "hen"]);

function cratePile(ing: IngId) {
  const g = group();
  if (ing === "bread") {
    for (let i = 0; i < 5; i++) {
      const b = buildIng("bread", "raw");
      b.scale.setScalar(1.05);
      g.add(at(b, -0.26 + i * 0.13, 0.86 + hash(i) * 0.06, (hash(i + 3) - 0.5) * 0.3, 0, hash(i) * 2, Math.PI / 2 + (hash(i + 7) - 0.5) * 0.5));
    }
    return g;
  }
  if (ing === "egg") {
    g.add(at(box(0.84, 0.06, 0.84, 0xcdb89a, 0.02), 0, 0.84, 0));
    for (let i = 0; i < 9; i++) {
      const e = buildIng("egg", "raw");
      e.scale.setScalar(0.82);
      g.add(at(e, -0.25 + (i % 3) * 0.25, 0.83, -0.25 + Math.floor(i / 3) * 0.25));
    }
    return g;
  }
  if (ing === "rice") {
    const sack = buildIng("rice", "raw");
    sack.scale.setScalar(2.1);
    g.add(at(sack, 0, 0.62, 0));
    g.add(at(cyl(0.05, 0.03, 0.2, PALETTE.woodLight, 8), 0.12, 1.36, 0.02, 0, 0, -0.5));
    return g;
  }
  // Hải sản nằm trên đá bào.
  if (ICED.has(ing)) {
    g.add(at(box(0.86, 0.06, 0.86, 0xdff3fb, 0.02), 0, 0.82, 0));
    for (let i = 0; i < 7; i++) g.add(at(ball(0.07, 0xffffff, 1, 0.6, 1, 6), -0.36 + hash(i) * 0.72, 0.85, -0.36 + hash(i + 11) * 0.72));
  }
  const big = BIG_PILE[ing];
  if (big) {
    const m = buildIng(ing, "raw");
    m.scale.setScalar(big);
    g.add(at(m, 0, 0.81, 0, 0, 0.4, 0));
    return g;
  }
  if (LONG_PILE.has(ing)) {
    for (let i = 0; i < 3; i++) {
      const m = buildIng(ing, "raw");
      m.scale.setScalar(1.25);
      g.add(at(m, (hash(i) - 0.5) * 0.08, 0.85 + i * 0.012, -0.27 + i * 0.27, 0, (hash(i + 2) - 0.5) * 0.3 + (i % 2 ? Math.PI : 0), 0));
    }
    return g;
  }
  const slots: [number, number, number][] = [
    [-0.21, 0.8, -0.2],
    [0.21, 0.8, -0.2],
    [-0.21, 0.8, 0.21],
    [0.21, 0.8, 0.21],
    [0, 0.97, 0],
  ];
  slots.forEach(([x, y, z], i) => {
    const m = buildIng(ing, "raw");
    m.scale.setScalar(ing === "noodle" ? 1.15 : 1.05);
    g.add(at(m, x, y, z, 0, hash(i) * 6, 0));
  });
  return g;
}

function crateBody() {
  const g = group(
    at(box(0.98, 0.8, 0.98, 0xdba968, 0.03), 0, 0.4, 0),
    at(box(0.86, 0.02, 0.86, 0x6b4526, 0.005), 0, 0.805, 0),
  );
  for (const y of [0.2, 0.47, 0.72]) {
    g.add(at(box(1.0, 0.035, 1.0, 0xb07f47, 0.01), 0, y, 0));
  }
  for (const [x, z] of [
    [-0.47, -0.47],
    [0.47, -0.47],
    [-0.47, 0.47],
    [0.47, 0.47],
  ]) {
    g.add(at(box(0.09, 0.86, 0.09, 0xa87542, 0.02), x, 0.43, z));
  }
  return g;
}

export function buildStation(s: Station): StationView {
  const fixed = new THREE.Group();
  const live = new THREE.Group();
  const view: StationView = {
    station: s,
    fixed,
    live,
    top: 0.9,
    flames: [],
    burner: null,
    vessel: null,
    wareContents: null,
    liquid: null,
    rackPlates: [],
    sinkPlates: [],
    water: null,
    bell: null,
    contentsKey: "",
    look: null,
    spin: null,
    shake: null,
    itemAt: [0, 0],
    itemX: s.c + 0.5,
    itemZ: s.r + 0.5,
    kick: 0,
    x: s.c + 0.5,
    z: s.r + 0.5,
    lift: 0,
    move: null,
    arrows: [],
  };

  switch (s.kind) {
    case "counter":
      fixed.add(counterBody(), drawerFront());
      break;

    case "belt": {
      // Băng chuyền chạy theo trục +z của chính nó: thân thép, mặt cao su sẫm, hai thanh chắn và con lăn hai đầu.
      fixed.add(
        at(box(0.94, 0.1, 0.94, PALETTE.iron, 0.01), 0, 0.05, 0),
        at(box(1, 0.73, 1, 0x65707d, 0.035), 0, 0.465, 0),
        at(box(0.84, 0.07, 1.0, 0x2c3037, 0.012), 0, 0.875, 0),
        at(box(0.1, 0.14, 1.0, PALETTE.steel, 0.02), -0.46, 0.89, 0),
        at(box(0.1, 0.14, 1.0, PALETTE.steel, 0.02), 0.46, 0.89, 0),
        at(box(0.102, 0.03, 1.002, 0xffc93c, 0.008), -0.46, 0.965, 0),
        at(box(0.102, 0.03, 1.002, 0xffc93c, 0.008), 0.46, 0.965, 0),
        at(box(0.3, 0.2, 0.03, 0x2a2d33, 0.02), 0, 0.42, 0.495),
        at(cyl(0.05, 0.05, 0.05, 0x5bd16a, 12), -0.3, 0.68, 0.5, Math.PI / 2),
      );
      for (let i = 0; i < 3; i++) {
        const arrow = group(
          at(box(0.26, 0.012, 0.07, 0xffd447, 0.004), -0.085, 0, -0.06, 0, -0.75, 0),
          at(box(0.26, 0.012, 0.07, 0xffd447, 0.004), 0.085, 0, -0.06, 0, 0.75, 0),
        );
        fuse(arrow);
        arrow.position.y = 0.914;
        arrow.userData.phase = i / 3;
        live.add(arrow);
        view.arrows.push(arrow);
      }
      view.top = 0.915;
      break;
    }

    case "board":
      fixed.add(
        counterBody(),
        drawerFront(),
        at(box(0.68, 0.05, 0.5, 0xedc891, 0.02), -0.07, 0.925, 0),
        at(box(0.6, 0.006, 0.42, 0xf6dcae, 0.002), -0.07, 0.951, 0),
        at(box(0.05, 0.012, 0.27, PALETTE.steel, 0.004), 0.38, 0.908, -0.04),
        at(box(0.05, 0.034, 0.14, PALETTE.tomato, 0.012), 0.38, 0.918, 0.17),
      );
      view.top = 0.955;
      break;

    case "grinder":
    case "mortar":
      buildPrepStation(s.kind, fixed, live, view);
      break;

    case "stove": {
      if (buildLandWare(s.ware!, fixed, live, view)) break;
      fixed.add(stoveBody());
      const fire = makeFire(live, 0.915, 0.2, true);
      view.burner = fire.burner;
      view.flames = fire.flames;
      const contents = new THREE.Group();
      const look: WareLook = {
        y: 0.995,
        one: 0.95,
        many: 0.95,
        spread: 0.12,
        barY: 1.72,
        steamY: 1.05,
        steam: 0xffffff,
        liquid: "none",
        liquidEmpty: 0x9bd3ee,
        liquidFull: 0xdcae6a,
        hideDone: false,
      };
      // Chảo và nồi nhấc được khỏi bếp nên nằm ở phần `live`, không gộp vào lưới tĩnh.
      view.vessel = fused(`vessel:${s.ware}`, () => shadows(buildVessel(s.ware!)!));
      live.add(view.vessel);
      if (s.ware === "pan") {
        view.look = look;
      } else {
        const water = VESSELS.pot!.liquid!;
        const liquid = new THREE.Mesh(
          new THREE.CylinderGeometry(water.r, water.r, 0.02, 24),
          new THREE.MeshLambertMaterial({ color: water.empty }),
        );
        at(liquid, 0, water.y, 0);
        live.add(liquid);
        view.liquid = liquid;
        view.look = { ...look, y: 1.18, one: 0.8, many: 0.6, barY: 2.05, steamY: 1.3, liquid: "pot" };
      }
      contents.position.set(0, view.look.y, 0);
      live.add(contents);
      view.wareContents = contents;
      break;
    }

    case "sink": {
      fixed.add(
        at(box(0.94, 0.1, 0.94, PALETTE.woodDark, 0.01), 0, 0.05, 0),
        at(box(1, 0.7, 1, PALETTE.wood, 0.035), 0, 0.45, 0),
        at(box(0.8, 0.04, 0.66, 0x8d99a6, 0.01), 0, 0.72, 0.02),
        at(box(0.13, 0.12, 1.02, PALETTE.steel, 0.03), -0.445, 0.84, 0),
        at(box(0.13, 0.12, 1.02, PALETTE.steel, 0.03), 0.445, 0.84, 0),
        at(box(0.8, 0.12, 0.16, PALETTE.steel, 0.03), 0, 0.84, 0.43),
        at(box(0.8, 0.12, 0.24, PALETTE.steel, 0.03), 0, 0.84, -0.39),
        at(cyl(0.035, 0.04, 0.3, 0xdfe5ea, 12), 0, 1.04, -0.4),
        at(box(0.055, 0.05, 0.26, 0xdfe5ea, 0.02), 0, 1.19, -0.29),
        at(ball(0.04, PALETTE.tomato, 1, 1, 1, 8), -0.14, 0.93, -0.4),
        at(ball(0.04, PALETTE.sky, 1, 1, 1, 8), 0.14, 0.93, -0.4),
      );
      const water = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.02, 0.62),
        new THREE.MeshLambertMaterial({ color: 0x7fd3f2, transparent: true, opacity: 0.82 }),
      );
      at(water, 0, 0.845, 0.02);
      live.add(water);
      view.water = water;
      for (let i = 0; i < 3; i++) {
        const p = group(cyl(0.2, 0.13, 0.035, PALETTE.plate, 20), at(ball(0.05, 0x9a6b3c, 1.3, 0.2, 1, 8), 0.03, 0.02, 0.02));
        at(p, -0.16 + i * 0.16, 0.83 + i * 0.015, 0.02 + (i % 2) * 0.06, 0.5, i, 0.25);
        fuse(p);
        p.visible = false;
        live.add(p);
        view.sinkPlates.push(p);
      }
      break;
    }

    case "rack": {
      // Chồng đĩa nằm trên khăn xanh: nhìn từ trên xuống là thấy ngay còn mấy cái.
      fixed.add(
        counterBody(),
        drawerFront(),
        at(box(0.8, 0.03, 0.8, 0x7fcdf5, 0.02), 0, 0.912, 0),
        at(box(0.62, 0.032, 0.62, 0xeaf7ff, 0.02), 0, 0.914, 0),
      );
      for (const [x, z] of [
        [-0.36, -0.36],
        [0.36, -0.36],
        [-0.36, 0.36],
        [0.36, 0.36],
      ]) {
        fixed.add(at(cyl(0.022, 0.022, 0.3, PALETTE.woodDark, 6), x, 1.05, z), at(ball(0.035, PALETTE.woodLight, 1, 1, 1, 8), x, 1.21, z));
      }
      for (let i = 0; i < 6; i++) {
        const p = at(fused("rack-plate", buildCleanPlate), 0, 0.93 + i * 0.045, 0);
        live.add(p);
        view.rackPlates.push(p);
      }
      view.top = 0.95;
      break;
    }

    case "window": {
      fixed.add(counterBody(0x6fcf73), drawerFront());
      for (let i = 0; i < 5; i++) {
        fixed.add(at(box(0.8, 0.012, 0.12, i % 2 ? 0xffffff : PALETTE.tomato, 0.003), 0, 0.905, -0.3 + i * 0.15));
      }
      const bell = group(
        at(cyl(0.11, 0.12, 0.03, 0x8a6a1f, 14), 0, 0.015, 0),
        at(dome(0.095, 0xffd447, 1, 14), 0, 0.03, 0),
        at(ball(0.025, 0xfff2b0, 1, 1, 1, 8), 0, 0.13, 0),
      );
      at(bell, 0.3, 0.9, 0.33);
      live.add(bell);
      view.bell = bell;
      view.top = 0.92;
      break;
    }

    case "return":
      fixed.add(
        counterBody(0xd9e6ee),
        drawerFront(),
        at(cyl(0.4, 0.33, 0.13, 0x3fa9e6, 26), 0, 0.965, 0),
        at(torus(0.395, 0.022, 0x7fcdf5, Math.PI * 2, 28), 0, 1.03, 0, Math.PI / 2),
        at(cyl(0.36, 0.36, 0.01, 0x2f86bd, 24), 0, 1.0, 0),
      );
      view.top = 1.005;
      break;

    case "trash":
      fixed.add(
        at(cyl(0.38, 0.3, 0.78, 0x4c9b63, 22), 0, 0.39, 0),
        at(torus(0.385, 0.03, 0x3a7d4e, Math.PI * 2, 26), 0, 0.78, 0, Math.PI / 2),
        at(cyl(0.345, 0.345, 0.01, 0x1f2a22, 22), 0, 0.775, 0),
        at(torus(0.345, 0.012, 0xffffff, Math.PI * 2, 26), 0, 0.5, 0, Math.PI / 2),
        at(box(0.2, 0.16, 0.02, 0xffffff, 0.008), 0, 0.45, 0.335),
      );
      view.top = 0.8;
      break;

    case "crate":
      fixed.add(crateBody(), cratePile(s.ing!));
      break;
  }

  seatStation(view, s.c + 0.5, s.r + 0.5, stationRot(s));
  return view;
}

/** Góc quay của model một trạm: quay mặt ra lối đi, riêng băng chuyền thì quay theo hướng chạy. */
export function stationRot(s: Station) {
  return FACE_ROT[s.kind === "belt" ? s.dir : s.face] ?? 0;
}

/** Đặt model một trạm vào chỗ (x, z), nhấc lên `lift`, quay góc `rot`, và tính lại chỗ để đồ trên mặt trạm. */
export function seatStation(view: StationView, x: number, z: number, rot: number, lift = 0) {
  for (const g of [view.fixed, view.live]) {
    g.position.set(x, lift, z);
    g.rotation.y = rot;
  }
  const [ix, iz] = view.itemAt;
  view.x = x;
  view.z = z;
  view.lift = lift;
  view.itemX = x + ix * Math.cos(rot) + iz * Math.sin(rot);
  view.itemZ = z - ix * Math.sin(rot) + iz * Math.cos(rot);
}
