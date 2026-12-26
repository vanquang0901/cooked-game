import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TILE_VOID, type Sim } from "../sim/world";
import type { LevelMood } from "../types";
import { fuse } from "./fuse";
import { PALETTE, at, ball, box, canvasTexture, cone, cyl, group, hash, shadows, torus, ui } from "./kit";
import { buildStation, type StationView } from "./stations";
import { THEMES } from "./themes";

export interface MoodDef {
  sky: number;
  ground: number;
  hemi: number;
  sun: number;
  sunI: number;
  sunPos: [number, number, number];
  bg: number;
  floorA: string;
  floorB: string;
  wall: number;
  pavement: [string, string];
  /** 0 = ban ngày, 1 = đêm: bật đèn lồng và bóng đèn trong bếp. */
  night: number;
}

export const MOODS: Record<LevelMood, MoodDef> = {
  morning: {
    sky: 0xe6f4ff, ground: 0xf3dfc0, hemi: 1.75, sun: 0xfff0d2, sunI: 1.9, sunPos: [7, 11, 6], bg: 0xbfe2f2,
    floorA: "#cfe6dc", floorB: "#b2d5c7", wall: 0xf4cf73, pavement: ["#d9cdb8", "#cdbfa8"], night: 0,
  },
  noon: {
    sky: 0xf4fbff, ground: 0xf7e6c6, hemi: 1.85, sun: 0xffffff, sunI: 2.1, sunPos: [3, 13, 5], bg: 0x9fd8f0,
    floorA: "#d6e4ee", floorB: "#bcd1e1", wall: 0xf6d37c, pavement: ["#ddd2be", "#d0c3ac"], night: 0,
  },
  sunset: {
    sky: 0xffd9bd, ground: 0xe9a070, hemi: 1.5, sun: 0xff9c55, sunI: 2.2, sunPos: [-9, 7, 6], bg: 0xf7b58a,
    floorA: "#e6c8a0", floorB: "#d4ab7c", wall: 0xf2bf68, pavement: ["#d6bfa6", "#c8ae94"], night: 0.25,
  },
  night: {
    sky: 0x8296d8, ground: 0x39406e, hemi: 1.25, sun: 0xa9bcff, sunI: 0.75, sunPos: [-5, 11, 6], bg: 0x1d2244,
    floorA: "#b4c0d9", floorB: "#98a8c8", wall: 0xe0b860, pavement: ["#8f8fa6", "#82829a"], night: 1,
  },
  festival: {
    sky: 0x9a8ae0, ground: 0x4a3a78, hemi: 1.3, sun: 0xc8b6ff, sunI: 0.7, sunPos: [5, 11, 6], bg: 0x241a44,
    floorA: "#d2bfe4", floorB: "#bba5d4", wall: 0xe8b85c, pavement: ["#9a8fb0", "#8c81a3"], night: 1,
  },
};

export interface Seat {
  x: number;
  z: number;
  dir: number;
  tx: number;
  tz: number;
}

export interface World {
  root: THREE.Group;
  stations: StationView[];
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  bulbs: THREE.PointLight[];
  glow: THREE.MeshLambertMaterial[];
  mood: MoodDef;
  seats: Seat[];
  textures: THREE.Texture[];
}

/**
 * Gộp mọi lưới tĩnh: các khối một màu (gần như tất cả) thành hai lưới tô màu theo đỉnh, phần còn lại
 * (biển hiệu, đèn lồng, kính...) gộp theo từng material. Vài trăm khối trang trí còn chừng mươi lệnh vẽ.
 */
export function bakeStatic(root: THREE.Object3D): THREE.Group {
  const out = new THREE.Group();
  shadows(root);
  root.updateMatrixWorld(true);
  for (const mesh of fuse(root)) {
    mesh.removeFromParent();
    mesh.geometry.applyMatrix4(root.matrixWorld);
    out.add(mesh);
  }
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const key = m.material as THREE.Material;
    const list = buckets.get(key);
    if (list) list.push(g);
    else buckets.set(key, [g]);
  });
  for (const [material, list] of buckets) {
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

function lanternMat(color: number, night: number) {
  return new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.12 + night * 0.85 });
}

function plant(x: number, z: number, flower: number) {
  const g = group(at(cyl(0.26, 0.2, 0.36, 0xb5653a, 14), 0, 0.18, 0), at(cyl(0.24, 0.24, 0.02, 0x4a3526, 12), 0, 0.36, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(at(ball(0.2, i % 2 ? 0x4fa34a : 0x6cc25a, 1, 1, 1, 10), Math.cos(a) * 0.17, 0.62 + hash(i) * 0.25, Math.sin(a) * 0.17));
  }
  for (let i = 0; i < 7; i++) {
    const a = hash(i + 20) * Math.PI * 2;
    g.add(at(ball(0.06, flower, 1, 1, 1, 8), Math.cos(a) * 0.3, 0.7 + hash(i + 30) * 0.3, Math.sin(a) * 0.3));
  }
  return at(g, x, 0, z);
}

function table(x: number, z: number, color: number) {
  const g = group(at(box(1.0, 0.06, 0.8, color, 0.025), 0, 0.5, 0));
  for (const [dx, dz] of [
    [-0.4, -0.3],
    [0.4, -0.3],
    [-0.4, 0.3],
    [0.4, 0.3],
  ]) {
    g.add(at(cyl(0.035, 0.045, 0.48, color, 8), dx, 0.24, dz));
  }
  // Lọ tương ớt, hũ đũa: những thứ luôn có trên bàn quán vỉa hè.
  g.add(at(cyl(0.04, 0.045, 0.14, 0xd9302a, 10), 0.32, 0.6, -0.24), at(cone(0.03, 0.06, 0x3a9a44, 8), 0.32, 0.7, -0.24));
  g.add(at(cyl(0.055, 0.05, 0.12, 0x8fd3e8, 10), 0.18, 0.59, -0.26));
  for (let i = 0; i < 4; i++) g.add(at(cyl(0.007, 0.007, 0.2, 0xe6c48f, 5), 0.17 + i * 0.012, 0.68, -0.26 + (i % 2) * 0.015, 0.1 * i, 0, 0.06 * i));
  return at(g, x, 0, z);
}

function stool(x: number, z: number, color: number) {
  return at(
    group(at(cyl(0.16, 0.22, 0.3, color, 12), 0, 0.15, 0), at(cyl(0.05, 0.05, 0.012, 0x000000, 8), 0, 0.303, 0)),
    x,
    0,
    z,
  );
}

function scooter(x: number, z: number) {
  const body = 0x2fa39a;
  const g = group(
    at(torus(0.2, 0.07, 0x2b2b30, Math.PI * 2, 16), -0.55, 0.27, 0, 0, 0, 0),
    at(torus(0.2, 0.07, 0x2b2b30, Math.PI * 2, 16), 0.55, 0.27, 0, 0, 0, 0),
    at(cyl(0.1, 0.1, 0.1, 0xd0d4da, 10), -0.55, 0.27, 0, Math.PI / 2),
    at(cyl(0.1, 0.1, 0.1, 0xd0d4da, 10), 0.55, 0.27, 0, Math.PI / 2),
    at(box(0.75, 0.3, 0.3, body, 0.1), -0.25, 0.52, 0),
    at(box(0.5, 0.1, 0.28, 0x3a2a22, 0.04), -0.28, 0.72, 0),
    at(box(0.4, 0.07, 0.34, 0xfff3dc, 0.03), 0.12, 0.34, 0),
    at(box(0.14, 0.62, 0.34, body, 0.06), 0.42, 0.62, 0, 0, 0, -0.25),
    at(cyl(0.025, 0.025, 0.56, 0x2b2b30, 8), 0.5, 0.97, 0, Math.PI / 2),
    at(ball(0.09, 0xfff3b0, 1, 1, 0.8, 10), 0.58, 0.84, 0),
    at(box(0.3, 0.05, 0.36, 0xfff3dc, 0.02), -0.58, 0.44, 0),
    at(box(0.34, 0.26, 0.3, 0xdba968, 0.03), -0.62, 0.63, 0),
  );
  return at(g, x, 0, z, 0, -0.5, 0);
}

/** Pha màu CSS `a` với `b` theo tỉ lệ t: màu của vùng đất ngả theo khung giờ trong ngày. */
function blend(a: string, b: string, t: number) {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

export function buildWorld(sim: Sim): World {
  const { W, H } = sim;
  const mood = MOODS[sim.level.mood];
  const theme = THEMES[sim.level.land];
  const root = new THREE.Group();
  const textures: THREE.Texture[] = [];
  const glow: THREE.MeshLambertMaterial[] = [];
  const pavement = theme ? theme.pavement.map((c, i) => blend(c, mood.pavement[i], 0.3)) : mood.pavement;
  const floorA = theme ? blend(theme.floor[0], mood.floorA, 0.3) : mood.floorA;
  const floorB = theme ? blend(theme.floor[1], mood.floorB, 0.3) : mood.floorB;
  const wall = theme ? new THREE.Color(theme.wall).multiplyScalar(1 - 0.1 * mood.night).getHex() : mood.wall;
  const waterCss = `#${new THREE.Color(theme?.water ?? 0x5fb3c8).multiplyScalar(1 - 0.25 * mood.night).getHexString()}`;
  const isGap = (c: number, r: number) => sim.grid[r * W + c] === TILE_VOID;
  const gap = sim.level.gap ?? theme?.gap;

  // ----------------------------------------------------------- nền và sàn
  const pave = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = pavement[0];
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = pavement[1];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if ((x + y) % 2 === 0) ctx.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
      }
    }
    ctx.strokeStyle = "rgba(0,0,0,0.08)";
    for (let i = 0; i <= 4; i++) {
      ctx.strokeRect(i * 32, 0, 0.5, 128);
      ctx.strokeRect(0, i * 32, 128, 0.5);
    }
  });
  pave.wrapS = pave.wrapT = THREE.RepeatWrapping;
  pave.repeat.set(30, 30);
  textures.push(pave);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ map: pave }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, -0.01, H / 2);
  ground.receiveShadow = true;
  root.add(ground);

  const tile = 64;
  const floorTex = canvasTexture(W * tile, H * tile, (ctx) => {
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (theme && isGap(c, r)) {
          // Ô trống giữa bếp: mặt nước gợn sóng hoặc nền đá sẫm, nhìn là biết không đi qua được.
          const water = gap === "water";
          ctx.fillStyle = water ? waterCss : "#5f5a55";
          ctx.fillRect(c * tile, r * tile, tile, tile);
          ctx.strokeStyle = water ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.25)";
          ctx.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            const wx = c * tile + 10 + hash(c * 7 + r * 13 + k) * (tile - 34);
            const wy = r * tile + 14 + k * 18;
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.quadraticCurveTo(wx + 7, wy - 5, wx + 14, wy);
            ctx.stroke();
          }
          continue;
        }
        ctx.fillStyle = (c + r) % 2 ? floorA : floorB;
        ctx.fillRect(c * tile, r * tile, tile, tile);
        ctx.strokeStyle = "rgba(60,50,40,0.18)";
        ctx.lineWidth = 2;
        ctx.strokeRect(c * tile + 1, r * tile + 1, tile - 2, tile - 2);
        // Hoa văn gạch bông: một hình thoi nhỏ giữa mỗi viên.
        const cx = c * tile + tile / 2;
        const cy = r * tile + tile / 2;
        ctx.fillStyle = "rgba(255,255,255,0.26)";
        ctx.beginPath();
        ctx.moveTo(cx, cy - 13);
        ctx.lineTo(cx + 13, cy);
        ctx.lineTo(cx, cy + 13);
        ctx.lineTo(cx - 13, cy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(60,50,40,0.1)";
        for (const [dx, dy] of [[5, 5], [tile - 5, 5], [5, tile - 5], [tile - 5, tile - 5]]) {
          ctx.beginPath();
          ctx.arc(c * tile + dx, r * tile + dy, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  });
  textures.push(floorTex);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(W / 2, 0.003, H / 2);
  floor.receiveShadow = true;
  root.add(floor);

  // -------------------------------------------------------- phần tĩnh
  const fixed = new THREE.Group();
  const stations = sim.stations.map((s) => buildStation(s));
  // Trạm trên mâm xoay phải dời chỗ được nên đứng riêng; mỗi ô của mâm có một bệ sơn đỏ vàng để nhận ra.
  const twist = sim.level.twist;
  const ring = twist?.kind === "carousel" ? twist.ring : [];
  const moving = new Set(ring.map(([c, r]) => sim.tileAt(c, r)));
  for (const v of stations) {
    if (!moving.has(v.station.id)) {
      fixed.add(v.fixed);
      continue;
    }
    const s = v.station;
    v.move = { c: s.c, r: s.r, fromX: v.x, fromZ: v.z, fromRot: v.live.rotation.y, t: 1 };
    // Trạm trên mâm xoay di chuyển cả khối: phần thân tĩnh của nó gộp lại thành một, hai lưới.
    root.add(shadows(v.fixed));
    fuse(v.fixed);
  }
  // Mọi ô dùng chung một kiểu bệ: chỗ hai bệ kề nhau chồng lên nhau thì cùng màu, không bị nhấp nháy.
  for (const [c, r] of ring) {
    fixed.add(at(box(1.24, 0.1, 1.24, 0xee5a3a, 0.03), c + 0.5, 0.05, r + 0.5), at(box(1.13, 0.03, 1.13, 0xffc93c, 0.01), c + 0.5, 0.105, r + 0.5));
  }

  const wallDark = new THREE.Color(wall).multiplyScalar(0.8).getHex();
  const roof = theme?.roof ?? 0xd96a4c;
  const roofEdge = theme ? new THREE.Color(roof).multiplyScalar(0.82).getHex() : 0xb5503a;
  fixed.add(
    // Tường sau màu vàng nhà cổ, mái ngói đỏ.
    at(box(W + 0.7, 2.2, 0.3, wall, 0.03), W / 2, 1.1, -0.16),
    at(box(W + 0.72, 0.14, 0.32, wallDark, 0.02), W / 2, 1.02, -0.155),
    at(box(W + 1.1, 0.16, 0.62, roof, 0.05), W / 2, 2.3, -0.3, 0.16),
    at(box(W + 1.1, 0.1, 0.14, roofEdge, 0.04), W / 2, 2.25, 0.0, 0.16),
    // Vách thấp bên trái và gờ đá phía trước.
    at(box(0.3, 1.15, H + 0.3, wall, 0.03), -0.16, 0.575, H / 2 - 0.02),
    at(box(0.38, 0.1, H + 0.38, wallDark, 0.03), -0.16, 1.19, H / 2 - 0.02),
    at(box(W + 0.5, 0.12, 0.2, 0xcabfae, 0.03), W / 2 - 0.1, 0.05, H + 0.1),
    at(box(0.2, 0.12, H + 0.2, 0xcabfae, 0.03), W + 0.1, 0.05, H / 2 + 0.1),
  );

  // Kệ gỗ với hũ gia vị.
  const shelfX = Math.max(2.2, W * 0.2);
  fixed.add(at(box(2.5, 0.06, 0.26, PALETTE.wood, 0.02), shelfX, 1.42, 0.12));
  const jarColors = [0xe8452f, 0xffc93c, 0x5fbf4e, 0xfff3dc, 0x9a5530, 0x6ec1e4, 0xf6b4c0];
  for (let i = 0; i < 7; i++) {
    const h = 0.18 + hash(i) * 0.12;
    fixed.add(at(cyl(0.085, 0.085, h, jarColors[i], 12), shelfX - 1.02 + i * 0.34, 1.45 + h / 2, 0.12));
    fixed.add(at(cyl(0.09, 0.09, 0.035, PALETTE.woodDark, 12), shelfX - 1.02 + i * 0.34, 1.47 + h, 0.12));
  }

  // Biển hiệu quán.
  const signText = theme?.sign ?? "CƠM • PHỞ • BÁNH MÌ";
  // Biển dài thì nới bề ngang trước (tối đa 5.4 ô), hết chỗ mới phải thu nhỏ chữ.
  const signW = Math.min(5.4, Math.max(3.6, signText.length * 0.19));
  const texW = Math.round((signW / 0.75) * 160);
  const signTex = canvasTexture(texW, 160, (ctx) => {
    ctx.fillStyle = theme?.signBg ?? "#c8352b";
    ctx.fillRect(0, 0, texW, 160);
    ctx.strokeStyle = theme?.signFg ?? "#ffd447";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, texW - 20, 140);
    ctx.fillStyle = theme?.signFg ?? "#ffe27a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 78;
    do {
      size -= 4;
      ctx.font = `800 ${size}px ${ui.font}`;
    } while (ctx.measureText(signText).width > texW - 68 && size > 30);
    ctx.fillText(signText, texW / 2, 86);
  });
  textures.push(signTex);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, 0.75), new THREE.MeshLambertMaterial({ map: signTex }));
  sign.position.set(Math.min(W - 0.8 - signW / 2, W * 0.66), 1.5, 0.02);
  root.add(sign);
  fixed.add(at(box(signW + 0.12, 0.87, 0.05, PALETTE.woodDark, 0.02), sign.position.x, 1.5, -0.01));

  // Mái hiên sọc phía quầy giao món.
  const win = sim.stations.find((s) => s.kind === "window");
  const awnZ = Math.max(1.4, Math.min(H - 1.4, (win?.r ?? 1) + 1));
  const awnTex = canvasTexture(256, 64, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? (theme?.awning[0] ?? "#fff6e5") : (theme?.awning[1] ?? "#ee5a3a");
      ctx.fillRect(i * 32, 0, 32, 64);
    }
  });
  awnTex.wrapS = THREE.RepeatWrapping;
  awnTex.repeat.set(1, 1);
  textures.push(awnTex);
  const awning = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.15),
    new THREE.MeshLambertMaterial({ map: awnTex, side: THREE.DoubleSide }),
  );
  // Tấm bạt nằm ngang, dốc xuống về phía vỉa hè (đông).
  awning.rotation.order = "YXZ";
  awning.rotation.y = Math.PI / 2;
  awning.rotation.x = -Math.PI / 2 + 0.3;
  awning.position.set(W + 0.5, 1.92, awnZ);
  awning.castShadow = true;
  root.add(awning);
  fixed.add(
    at(cyl(0.04, 0.05, 1.8, 0xfff3dc, 8), W + 1.0, 0.9, awnZ - 1.35),
    at(cyl(0.04, 0.05, 1.8, 0xfff3dc, 8), W + 1.0, 0.9, awnZ + 1.35),
    at(box(0.1, 2.2, 0.1, PALETTE.woodDark, 0.02), W + 0.05, 1.1, awnZ - 1.4),
    at(box(0.1, 2.2, 0.1, PALETTE.woodDark, 0.02), W + 0.05, 1.1, awnZ + 1.4),
  );

  // Bàn ghế nhựa vỉa hè cho khách.
  const seats: Seat[] = [];
  const tables: [number, number, number][] = [
    [W + 2.5, 1.5, 0x3d8bd6],
    [W + 2.9, Math.min(H - 0.6, 4.2), 0xe23c2e],
  ];
  for (const [tx, tz, color] of tables) {
    fixed.add(table(tx, tz, color));
    const spots: [number, number, number][] = [
      [tx - 0.1, tz - 0.82, 0],
      [tx - 0.9, tz + 0.1, Math.PI / 2],
      [tx + 0.9, tz + 0.05, -Math.PI / 2],
    ];
    spots.forEach(([x, z, dir], i) => {
      fixed.add(stool(x, z, i === 1 ? 0x3d8bd6 : 0xe23c2e));
      seats.push({ x, z, dir, tx, tz });
    });
  }

  // Cây cảnh, xe máy, cột đèn, hàng xóm.
  fixed.add(plant(-0.85, H + 0.35, 0xe84d9a), plant(W + 0.75, H + 0.75, 0xffc93c), plant(W + 4.3, 0.3, 0xe84d9a));
  fixed.add(scooter(W + 3.4, H + 0.9));
  fixed.add(
    at(cyl(0.06, 0.09, 3.2, 0x3a3f4a, 10), W + 4.6, 1.6, 2.6),
    at(box(0.7, 0.07, 0.07, 0x3a3f4a, 0.02), W + 4.3, 3.15, 2.6),
  );
  const lampMat = lanternMat(0xfff0b8, mood.night);
  glow.push(lampMat);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), lampMat);
  lamp.position.set(W + 4.0, 3.05, 2.6);
  root.add(lamp);

  if (theme) {
    // Cảnh riêng của vùng đất: sông nước, biển đảo, rừng thông, phố cổ...
    fixed.add(...theme.backdrop(W));
    if (theme.water !== undefined) {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(90, 30), new THREE.MeshLambertMaterial({ color: theme.water }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(W / 2, 0.004, -16.75);
      water.receiveShadow = true;
      root.add(water);
      fixed.add(at(box(90, 0.03, 0.14, 0xffffff, 0.01), W / 2, 0.005, -1.75));
    }
    // Đá tảng chắn lối ở những ô trống giữa bếp.
    if (gap === "rock") {
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          if (!isGap(c, r)) continue;
          const k = c * 5 + r * 11;
          fixed.add(
            at(ball(0.46, 0x8f9a94, 1, 0.9 + hash(k) * 0.5, 1, 9), c + 0.5, 0.3, r + 0.5, 0, hash(k + 1) * 3, 0),
            at(ball(0.26, 0x7d8a84, 1, 1.1, 1, 8), c + 0.28 + hash(k + 2) * 0.4, 0.2, r + 0.72),
            at(cone(0.14, 0.5 + hash(k + 3) * 0.3, 0xa3aca6, 6), c + 0.3 + hash(k + 4) * 0.4, 0.75, r + 0.4),
          );
        }
      }
    }
  } else {
    // Dãy nhà phố phía sau: thấp và mỏng để không lấn át căn bếp.
    const houses: [number, number, number, number, number][] = [
      [-1.6, 2.3, 3.0, 0xf6b9ae, 0xb86a52],
      [W * 0.33, 1.9, 4.0, 0xa8dcd2, 0x5f8f8a],
      [W * 0.72, 2.5, 3.2, 0xf9e0a0, 0xc97a4e],
      [W + 2.4, 2.0, 3.6, 0xd7c8f0, 0x7d6fa8],
    ];
    for (const [x, h, w, color, top] of houses) {
      fixed.add(at(box(w, h, 0.9, color, 0.05), x, h / 2, -2.6));
      fixed.add(at(box(w + 0.3, 0.16, 1.1, top, 0.05), x, h + 0.06, -2.6, 0.12));
      for (let i = 0; i < 3; i++) {
        const wx = x - w / 3 + (i * w) / 3;
        if (i === 1) fixed.add(at(box(0.5, 0.95, 0.06, 0x7a4a2c, 0.03), wx, 0.48, -2.13));
        fixed.add(at(box(0.46, 0.5, 0.06, 0xfff3dc, 0.02), wx, h * 0.68, -2.13), at(box(0.36, 0.4, 0.07, 0x5aa9c8, 0.02), wx, h * 0.68, -2.125));
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = -2 + i * ((W + 6) / 4) + hash(i) * 1.2;
      fixed.add(at(cyl(0.11, 0.15, 1.2, 0x8a5a33, 8), x, 0.6, -1.5));
      fixed.add(at(ball(0.62, 0x4fa34a, 1, 0.9, 1, 12), x, 1.6, -1.5), at(ball(0.44, 0x6cc25a, 1, 0.9, 1, 10), x + 0.38, 1.36, -1.32));
    }
  }

  root.add(bakeStatic(fixed));
  for (const v of stations) root.add(v.live);

  // ------------------------------------------------------------ đèn lồng
  const lanternColors = theme?.lanterns ?? [0xee5a3a, 0xffc93c, 0x2fb6a8, 0xf06aa8, 0xff9f43, 0x7b6fe0];
  const count = Math.max(6, Math.round(W * 0.75));
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const x = -0.2 + t * (W + 0.4);
    const sag = 0.22 * (1 - (2 * t - 1) ** 2);
    const y = 2.72 - sag;
    const m = lanternMat(lanternColors[i % lanternColors.length], mood.night);
    glow.push(m);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), m);
    body.scale.set(1, 1.18, 1);
    body.position.set(x, y, 0.2);
    root.add(body);
    root.add(at(cyl(0.07, 0.07, 0.05, 0x4a2a18, 8), x, y + 0.17, 0.2), at(cyl(0.06, 0.06, 0.04, 0x4a2a18, 8), x, y - 0.17, 0.2));
    root.add(at(cyl(0.012, 0.012, 0.16, 0xffd447, 5), x, y - 0.27, 0.2));
  }
  root.add(at(cyl(0.012, 0.012, W + 0.6, 0x4a2a18, 5), W / 2, 2.86, 0.2, 0, 0, Math.PI / 2));

  // ------------------------------------------------------------ ánh sáng
  const hemi = new THREE.HemisphereLight(mood.sky, mood.ground, mood.hemi);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(mood.sun, mood.sunI);
  sun.position.set(W / 2 + mood.sunPos[0], mood.sunPos[1], H / 2 + mood.sunPos[2]);
  sun.target.position.set(W / 2 + 1, 0, H / 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const span = Math.max(W, H) * 0.75 + 4;
  const cam = sun.shadow.camera;
  cam.near = 1;
  cam.far = 40;
  cam.left = -span;
  cam.right = span;
  cam.top = span;
  cam.bottom = -span;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  root.add(sun, sun.target);

  const bulbs: THREE.PointLight[] = [];
  if (mood.night > 0) {
    for (const fx of [0.22, 0.78]) {
      const bulb = new THREE.PointLight(0xffc27a, 26 * mood.night, 11, 1.6);
      bulb.position.set(W * fx, 3.0, H * 0.55);
      root.add(bulb);
      bulbs.push(bulb);
    }
    const street = new THREE.PointLight(0xffe2a8, 16 * mood.night, 8, 1.6);
    street.position.set(W + 3.6, 2.8, 2.6);
    root.add(street);
    bulbs.push(street);
  }

  return { root, stations, hemi, sun, bulbs, glow, mood, seats, textures };
}
