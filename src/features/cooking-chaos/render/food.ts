import * as THREE from "three";
import { RECIPES, matchRecipe } from "../data/recipes";
import type { IngId, IngState, Item, Portion, RecipeId, WareItem } from "../types";
import { buildLandDish } from "./dishes-lands";
import { buildLandIng } from "./food-lands";
import { PALETTE, at, ball, box, capsule, cone, cyl, dome, group, hash, torus } from "./kit";
import { bowlBase, plateBase } from "./tableware";
import { LIQUID_BURNT, VESSELS, buildVessel } from "./vessels";

/**
 * Model món ăn và nguyên liệu, dựng hoàn toàn bằng khối cơ bản.
 * Mỗi model nằm gọn trong vòng tròn bán kính ~0.25 quanh gốc, đáy ở y = 0.
 */

const C = {
  rau: 0x5fbf4e,
  rauLight: 0x9ede6a,
  rauDark: 0x3f9a3c,
  tomato: 0xe8452f,
  tomatoLight: 0xff8a6b,
  cucumber: 0x3f8f3c,
  cucumberIn: 0xcdeba0,
  meatRaw: 0xe26a6a,
  meatFat: 0xffe1d6,
  meatCooked: 0x9a5530,
  meatGrill: 0x5c2f18,
  bread: 0xe2a54e,
  breadLight: 0xf7d79a,
  breadIn: 0xfff0cc,
  noodle: 0xfff6e0,
  rice: 0xffffff,
  sack: 0xd9b98a,
  egg: 0xfff1dc,
  eggWhite: 0xffffff,
  yolk: 0xffb422,
  burnt: 0x2b2420,
  burntLight: 0x4a3c35,
  broth: 0xc9863c,
  chili: 0xd9302a,
  sauce: 0xb5651d,
  bowlWood: 0xb97a45,
};

function lettuce() {
  const g = group(at(ball(0.17, C.rau, 1, 0.86, 1), 0, 0.15, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.add(at(ball(0.1, i % 2 ? C.rauLight : C.rauDark, 1, 0.75, 0.6), Math.cos(a) * 0.11, 0.17 + hash(i) * 0.03, Math.sin(a) * 0.11, 0, -a, 0.5));
  }
  g.add(at(ball(0.1, C.rauLight, 1, 0.7, 1), 0, 0.26, 0));
  return g;
}

function shreds(colors: number[], n: number, spread = 0.13, base = 0) {
  const g = group();
  for (let i = 0; i < n; i++) {
    const a = hash(i + base) * Math.PI * 2;
    const r = Math.sqrt(hash(i * 3 + 1 + base)) * spread;
    g.add(
      at(
        ball(0.055, colors[i % colors.length], 1.5, 0.45, 0.8, 10),
        Math.cos(a) * r,
        0.035 + (1 - r / spread) * 0.07 + hash(i * 7 + base) * 0.02,
        Math.sin(a) * r,
        hash(i * 5) - 0.5,
        a * 2,
        hash(i * 9) - 0.5,
      ),
    );
  }
  return g;
}

function tomatoWhole() {
  const g = group(at(ball(0.16, C.tomato, 1, 0.88, 1), 0, 0.14, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.add(at(cone(0.03, 0.09, C.rauDark, 6), Math.cos(a) * 0.045, 0.275, Math.sin(a) * 0.045, Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1));
  }
  g.add(at(cyl(0.012, 0.016, 0.06, C.rauDark, 6), 0, 0.3, 0));
  return g;
}

function tomatoSlices(n = 3) {
  const g = group();
  for (let i = 0; i < n; i++) {
    const s = group(cyl(0.115, 0.115, 0.04, C.tomato, 16), at(cyl(0.08, 0.08, 0.042, C.tomatoLight, 12), 0, 0.001, 0));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      s.add(at(ball(0.018, 0xffe0a8, 1, 0.5, 1, 6), Math.cos(a) * 0.045, 0.022, Math.sin(a) * 0.045));
    }
    g.add(at(s, (i - (n - 1) / 2) * 0.1, 0.035 + i * 0.022, (i % 2) * 0.03 - 0.015, 0, 0, -0.28));
  }
  return g;
}

function cucumberWhole() {
  const g = group(at(capsule(0.07, 0.3, C.cucumber), 0, 0.07, 0, 0, 0, Math.PI / 2));
  for (let i = 0; i < 4; i++) g.add(at(ball(0.02, 0x64ad55, 1, 0.5, 3, 6), -0.12 + i * 0.08, 0.135, 0));
  return g;
}

function cucumberSlices(n = 5) {
  const g = group();
  for (let i = 0; i < n; i++) {
    const s = group(cyl(0.075, 0.075, 0.028, C.cucumber, 14), at(cyl(0.06, 0.06, 0.03, C.cucumberIn, 12), 0, 0.001, 0));
    g.add(at(s, (i - (n - 1) / 2) * 0.065, 0.03 + i * 0.012, Math.sin(i * 1.7) * 0.03, 0, 0, -0.35));
  }
  return g;
}

function meatSlab() {
  return group(
    at(box(0.34, 0.1, 0.24, C.meatRaw, 0.045), 0, 0.05, 0),
    at(box(0.3, 0.104, 0.05, C.meatFat, 0.02), 0, 0.05, -0.1),
    at(ball(0.035, C.meatFat, 2.2, 0.4, 0.8, 8), 0.03, 0.1, 0.03, 0, 0.5, 0),
  );
}

function meatStrips(cooked: boolean) {
  const g = group();
  for (let i = 0; i < 3; i++) {
    const s = group(box(0.095, 0.07, 0.25, cooked ? C.meatCooked : C.meatRaw, 0.03));
    if (cooked) {
      for (let k = -1; k <= 1; k++) s.add(at(box(0.1, 0.012, 0.03, C.meatGrill, 0.004), 0, 0.034, k * 0.07, 0, 0.5, 0));
    } else {
      s.add(at(box(0.097, 0.072, 0.04, C.meatFat, 0.015), 0, 0, -0.105));
    }
    g.add(at(s, (i - 1) * 0.11, 0.035, (i % 2) * 0.02, 0, (i - 1) * 0.12, 0));
  }
  return g;
}

function baguette(len = 0.32) {
  const g = group(at(capsule(0.085, len, C.bread), 0, 0.085, 0, 0, 0, Math.PI / 2));
  for (let i = -1; i <= 1; i++) {
    g.add(at(ball(0.03, C.breadLight, 2.4, 0.45, 0.9, 8), i * (len / 3), 0.16, 0, 0, 0.6, 0));
  }
  return g;
}

function noodleNest(cooked: boolean) {
  const col = cooked ? 0xfffdf2 : C.noodle;
  const g = group();
  for (let i = 0; i < 4; i++) {
    g.add(at(torus(0.12 - i * 0.022, 0.032, col, Math.PI * 2, 18), hash(i) * 0.03 - 0.015, 0.035 + i * 0.04, hash(i + 4) * 0.03 - 0.015, Math.PI / 2 + (hash(i + 2) - 0.5) * 0.3, 0, i));
  }
  g.add(at(ball(0.05, col, 1, 0.7, 1, 10), 0, 0.17, 0));
  return g;
}

function riceSack() {
  const g = group(
    at(ball(0.17, C.sack, 1, 1.05, 0.9), 0, 0.16, 0),
    at(cyl(0.11, 0.13, 0.05, 0xc7a473, 14), 0, 0.31, 0),
    at(dome(0.1, C.rice, 0.5, 12), 0, 0.33, 0),
    at(torus(0.13, 0.014, 0xa07848), 0, 0.3, 0, Math.PI / 2),
  );
  g.add(at(box(0.12, 0.09, 0.01, 0xee5a3a, 0.004), 0, 0.17, 0.153));
  return g;
}

function riceDome() {
  const g = group(at(dome(0.15, C.rice, 0.75), 0, 0, 0));
  for (let i = 0; i < 6; i++) {
    const a = hash(i) * Math.PI * 2;
    g.add(at(ball(0.035, C.rice, 1, 0.8, 1, 8), Math.cos(a) * 0.09, 0.05 + hash(i + 3) * 0.05, Math.sin(a) * 0.09));
  }
  return g;
}

function eggWhole() {
  return group(at(ball(0.115, C.egg, 1, 1.28, 1), 0, 0.147, 0), at(ball(0.02, 0xffffff, 1, 1, 1, 6), 0.045, 0.2, 0.075));
}

function friedEgg() {
  return group(
    at(ball(0.13, C.eggWhite, 1.05, 0.18, 0.95), 0, 0.022, 0),
    at(ball(0.08, C.eggWhite, 1, 0.22, 1), 0.1, 0.02, 0.05),
    at(ball(0.07, C.eggWhite, 1, 0.22, 1), -0.09, 0.02, -0.07),
    at(dome(0.062, C.yolk, 0.7, 12), 0.01, 0.035, 0.01),
    at(ball(0.014, 0xfff3c2, 1, 1, 1, 6), 0.03, 0.075, 0.03),
  );
}

function burntLump() {
  return group(
    at(ball(0.13, C.burnt, 1.1, 0.7, 1, 8), 0, 0.085, 0),
    at(ball(0.08, C.burntLight, 1, 0.8, 1, 7), 0.09, 0.07, 0.05),
    at(ball(0.07, C.burnt, 1, 0.8, 1, 7), -0.08, 0.06, -0.06),
    at(ball(0.05, C.burntLight, 1, 0.8, 1, 6), -0.02, 0.15, 0.03),
  );
}

export function buildIng(ing: IngId, state: IngState): THREE.Group {
  if (state === "burnt") return burntLump();
  switch (ing) {
    case "rau":
      return state === "raw" ? lettuce() : shreds([C.rau, C.rauLight, C.rauDark], 11);
    case "tomato":
      return state === "raw" ? tomatoWhole() : tomatoSlices();
    case "cucumber":
      return state === "raw" ? cucumberWhole() : cucumberSlices();
    case "meat":
      return state === "raw" ? meatSlab() : meatStrips(state === "cooked");
    case "bread":
      return baguette();
    case "noodle":
      return noodleNest(state === "cooked");
    case "rice":
      return state === "cooked" ? riceDome() : riceSack();
    case "egg":
      return state === "cooked" ? friedEgg() : eggWhole();
    default:
      // Nguyên liệu của chín vùng đất mới nằm ở food-lands.ts.
      return buildLandIng(ing, state) ?? burntLump();
  }
}

// ------------------------------------------------------------------- đĩa

function dishGoi(withCucumber: boolean) {
  const g = bowlBase(0.25, 0.11, C.bowlWood, 0x8a5a33);
  g.add(at(cyl(0.225, 0.225, 0.01, C.rauDark, 22), 0, 0.1, 0));
  g.add(at(shreds([C.rau, C.rauLight, C.rauDark], 14, 0.17, 20), 0, 0.085, 0));
  const top = tomatoSlices(3);
  top.scale.setScalar(0.72);
  g.add(at(top, -0.03, 0.175, 0.07, 0.2, 0.4, 0));
  if (withCucumber) {
    const cu = cucumberSlices(4);
    cu.scale.setScalar(0.8);
    g.add(at(cu, 0.04, 0.175, -0.08, -0.15, -0.5, 0));
  }
  return g;
}

function openBaguette(fill: () => THREE.Object3D[]) {
  const g = plateBase();
  const len = 0.34;
  const bottom = at(capsule(0.085, len, C.bread), 0, 0.1, 0, 0, 0, Math.PI / 2);
  bottom.scale.set(1, 1, 0.55);
  const crumb = at(box(len + 0.08, 0.03, 0.15, C.breadIn, 0.012), 0, 0.125, 0.01);
  const top = at(capsule(0.085, len, C.bread), 0, 0.205, -0.045, -0.45, 0, Math.PI / 2);
  top.scale.set(1, 1, 0.6);
  const loaf = group(bottom, crumb, ...fill(), top);
  for (let i = -1; i <= 1; i++) {
    loaf.add(at(ball(0.028, C.breadLight, 2.3, 0.45, 0.9, 8), i * 0.11, 0.268, -0.085, -0.45, 0.6, 0));
  }
  g.add(at(loaf, 0, 0, 0, 0, 0.35, 0));
  return g;
}

function dishBanhMiTrung() {
  return openBaguette(() => {
    const e1 = friedEgg();
    e1.scale.setScalar(0.85);
    const e2 = friedEgg();
    e2.scale.setScalar(0.7);
    return [at(e1, -0.07, 0.14, 0.05, 0.25, 0, 0), at(e2, 0.12, 0.14, 0.05, 0.25, 1, 0)];
  });
}

function dishBanhMiThit() {
  return openBaguette(() => {
    const out: THREE.Object3D[] = [];
    for (let i = 0; i < 3; i++) {
      const m = group(box(0.1, 0.05, 0.16, C.meatCooked, 0.02), at(box(0.104, 0.01, 0.025, C.meatGrill, 0.003), 0, 0.027, 0.03));
      out.push(at(m, -0.12 + i * 0.12, 0.155, 0.045, 0.3, 0.2 * (i - 1), 0));
    }
    for (let i = 0; i < 4; i++) {
      const s = group(cyl(0.05, 0.05, 0.022, C.cucumber, 12), at(cyl(0.04, 0.04, 0.024, C.cucumberIn, 10), 0, 0.001, 0));
      out.push(at(s, -0.14 + i * 0.09, 0.185, 0.085, 1.0, 0, 0.1));
    }
    out.push(at(ball(0.022, C.chili, 2.2, 0.8, 0.8, 8), 0.02, 0.2, 0.1));
    out.push(at(ball(0.03, C.rauLight, 1.6, 0.5, 1, 8), -0.17, 0.18, 0.06));
    return out;
  });
}

function dishComTam(withEgg: boolean) {
  const g = plateBase(0.29);
  const rice = riceDome();
  rice.scale.setScalar(0.95);
  g.add(at(rice, -0.09, 0.04, -0.04));
  // Sườn nướng: miếng thịt dày có xương và vân nướng.
  const chop = group(
    box(0.24, 0.055, 0.16, C.meatCooked, 0.028),
    at(cyl(0.018, 0.018, 0.1, 0xfff3dc, 8), 0.14, 0, -0.03, 0, 0, Math.PI / 2),
    at(ball(0.026, 0xfff3dc, 1, 1, 1, 8), 0.19, 0, -0.03),
  );
  for (let i = -1; i <= 1; i++) chop.add(at(box(0.016, 0.012, 0.16, C.meatGrill, 0.004), i * 0.07, 0.03, 0, 0, 0.5, 0));
  g.add(at(chop, 0.1, 0.075, 0.06, 0, -0.5, 0.12));
  const cu = cucumberSlices(4);
  cu.scale.setScalar(0.72);
  g.add(at(cu, 0.07, 0.045, -0.15, 0, 0.3, 0));
  // Chén nước mắm nhỏ xíu, linh hồn của đĩa cơm tấm.
  g.add(at(cyl(0.055, 0.035, 0.04, 0xffffff, 14), -0.14, 0.06, 0.15));
  g.add(at(cyl(0.045, 0.045, 0.006, C.sauce, 12), -0.14, 0.079, 0.15));
  g.add(at(ball(0.012, C.chili, 1.6, 0.6, 1, 6), -0.135, 0.085, 0.15));
  if (withEgg) {
    const egg = friedEgg();
    egg.scale.setScalar(0.82);
    g.add(at(egg, -0.09, 0.15, -0.04, 0.1, 0.4, 0.05));
  }
  return g;
}

function dishPho() {
  const g = bowlBase(0.27, 0.17, PALETTE.plate, PALETTE.plateRim);
  g.add(at(torus(0.2, 0.01, PALETTE.plateRim, Math.PI * 2, 26), 0, 0.09, 0, Math.PI / 2));
  g.add(at(cyl(0.245, 0.245, 0.012, C.broth, 26), 0, 0.15, 0));
  for (let i = 0; i < 4; i++) {
    g.add(at(torus(0.09 - i * 0.012, 0.022, 0xfffdf2, Math.PI * 2, 16), -0.05 + hash(i) * 0.04, 0.16 + i * 0.006, 0.03 + hash(i + 2) * 0.04, Math.PI / 2, 0, i));
  }
  for (let i = 0; i < 3; i++) {
    g.add(at(box(0.11, 0.022, 0.075, i === 1 ? 0xb5694a : C.meatCooked, 0.01), 0.09, 0.175 + i * 0.008, -0.1 + i * 0.07, 0.1, 0.3 + i * 0.3, 0.1));
  }
  g.add(at(shreds([C.rau, C.rauLight, C.rauDark], 7, 0.07, 40), -0.07, 0.165, -0.1));
  g.add(at(ball(0.02, C.chili, 2, 0.7, 0.8, 8), 0.02, 0.185, 0.14, 0, 0.6, 0));
  g.add(at(ball(0.035, 0xb8e04a, 1, 0.5, 0.6, 8), -0.16, 0.17, 0.05, 0, 0.5, 0));
  // Đôi đũa gác ngang miệng tô.
  g.add(at(cyl(0.008, 0.008, 0.6, 0x8a5a33, 6), 0.02, 0.195, 0.02, Math.PI / 2, 0, 1.15));
  g.add(at(cyl(0.008, 0.008, 0.6, 0x8a5a33, 6), 0.05, 0.195, 0.0, Math.PI / 2, 0, 1.22));
  return g;
}

export function buildDish(id: RecipeId): THREE.Group {
  switch (id) {
    case "goi":
      return dishGoi(false);
    case "goi_dua":
      return dishGoi(true);
    case "banhmi_trung":
      return dishBanhMiTrung();
    case "banhmi_thit":
      return dishBanhMiThit();
    case "comtam":
      return dishComTam(false);
    case "comtam_trung":
      return dishComTam(true);
    case "pho":
      return dishPho();
    default:
      // Món của chín vùng đất mới nằm ở dishes-lands.ts; thiếu model thì bày tạm các phần lên đĩa.
      return buildLandDish(id, { ing: buildIng, baguette: openBaguette }) ?? loosePlate(RECIPES[id].contents);
  }
}

const SLOTS: [number, number][][] = [
  [],
  [[0, 0]],
  [
    [-0.1, 0.01],
    [0.1, -0.01],
  ],
  [
    [-0.1, 0.07],
    [0.1, 0.07],
    [0, -0.1],
  ],
  [
    [-0.1, 0.1],
    [0.1, 0.1],
    [-0.1, -0.1],
    [0.1, -0.1],
  ],
];

export function buildPlate(contents: Portion[]): THREE.Group {
  const recipe = matchRecipe(contents);
  return recipe ? buildDish(recipe) : loosePlate(contents);
}

/** Đĩa bày rời từng phần: dùng khi đồ trên đĩa chưa thành món nào. */
function loosePlate(contents: Portion[]): THREE.Group {
  const g = plateBase();
  const slots = SLOTS[Math.min(contents.length, 4)];
  contents.slice(0, 4).forEach((p, i) => {
    const m = buildIng(p.ing, p.state);
    m.scale.setScalar(contents.length > 1 ? 0.62 : 0.8);
    g.add(at(m, slots[i][0], 0.045, slots[i][1], 0, i * 0.9, 0));
  });
  return g;
}

function dirtyPlate() {
  const g = plateBase();
  g.add(at(ball(0.06, 0x9a6b3c, 1.4, 0.12, 1, 8), 0.05, 0.045, 0.03));
  g.add(at(ball(0.04, 0x7a8f3a, 1.2, 0.12, 1, 8), -0.08, 0.045, -0.05));
  g.add(at(ball(0.03, 0xc2452f, 1, 0.14, 1.5, 8), -0.02, 0.045, 0.1));
  return g;
}

export function buildDirtyStack(count: number): THREE.Group {
  const g = group();
  for (let i = 0; i < Math.min(count, 6); i++) {
    g.add(at(dirtyPlate(), (hash(i) - 0.5) * 0.04, i * 0.05, (hash(i + 9) - 0.5) * 0.04, 0, hash(i + 3) * 6, (hash(i + 5) - 0.5) * 0.08));
  }
  return g;
}

export function buildCleanPlate() {
  return plateBase();
}

/** Khóa mô tả hình dạng hiện tại của món đồ. Khóa đổi thì phải dựng lại model. */
export function itemKey(item: Item): string {
  switch (item.kind) {
    case "ing":
      return `i:${item.ing}:${item.state}`;
    case "plate":
      return `p:${item.contents.map((p) => `${p.ing}.${p.state}`).join(",")}`;
    case "dirty":
      return `d:${Math.min(item.count, 6)}`;
    case "ware":
      return `w:${item.ware}:${item.contents.map((p) => `${p.ing}.${p.state}`).join(",")}`;
  }
}

/** Nồi/chảo đã nhấc khỏi bếp, kèm đồ đang nằm bên trong. Gốc hình ở đáy nồi. */
function buildWare(item: WareItem): THREE.Group {
  const look = VESSELS[item.ware];
  const body = buildVessel(item.ware);
  if (!look || !body) return group();
  const n = item.contents.length;
  if (look.liquid) {
    const color = item.cookState === "burnt" ? LIQUID_BURNT : n > 0 ? look.liquid.full : look.liquid.empty;
    body.add(at(cyl(look.liquid.r, look.liquid.r, 0.02, color, 24), 0, look.liquid.y + 0.01, 0));
  }
  item.contents.forEach((p, i) => {
    const m = buildIng(p.ing, p.state);
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.6;
    const r = n > 1 ? look.spread : 0;
    m.scale.setScalar(n > 1 ? look.many : look.one);
    body.add(at(m, Math.cos(a) * r, look.y, Math.sin(a) * r, 0, i * 1.3, 0));
  });
  body.position.y = -look.base;
  return group(body);
}

export function buildItem(item: Item): THREE.Group {
  switch (item.kind) {
    case "ing":
      return buildIng(item.ing, item.state);
    case "plate":
      return buildPlate(item.contents);
    case "dirty":
      return buildDirtyStack(item.count);
    case "ware":
      return buildWare(item);
  }
}
