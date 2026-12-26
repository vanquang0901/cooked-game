import type { IngId, IngState, Portion, WareKind } from "../types";

export interface IngDef {
  name: string;
  /** Có thái được trên thớt không, và mất bao lâu. */
  chopTime: number;
  /** Trạng thái được phép đặt lên đĩa. */
  ready: IngState;
  /** Dụng cụ nấu nhận nguyên liệu này, và trạng thái cần có trước khi nấu. */
  cookIn: WareKind[];
  cookFrom: IngState;
}

export const INGS: Record<IngId, IngDef> = {
  rau: { name: "Rau", chopTime: 1.3, ready: "chopped", cookIn: [], cookFrom: "raw" },
  tomato: { name: "Cà chua", chopTime: 1.3, ready: "chopped", cookIn: [], cookFrom: "raw" },
  cucumber: { name: "Dưa leo", chopTime: 1.3, ready: "chopped", cookIn: [], cookFrom: "raw" },
  meat: { name: "Thịt", chopTime: 1.7, ready: "cooked", cookIn: ["pan", "pot"], cookFrom: "chopped" },
  bread: { name: "Bánh mì", chopTime: 0, ready: "raw", cookIn: [], cookFrom: "raw" },
  noodle: { name: "Bánh phở", chopTime: 0, ready: "cooked", cookIn: ["pot"], cookFrom: "raw" },
  rice: { name: "Gạo", chopTime: 0, ready: "cooked", cookIn: ["pot"], cookFrom: "raw" },
  egg: { name: "Trứng", chopTime: 0, ready: "cooked", cookIn: ["pan"], cookFrom: "raw" },
};

export const ING_IDS = Object.keys(INGS) as IngId[];

export const WARES: Record<WareKind, { name: string; cap: number; cookTime: number; burnTime: number }> = {
  pan: { name: "chảo", cap: 1, cookTime: 6.5, burnTime: 9 },
  pot: { name: "nồi", cap: 3, cookTime: 8.5, burnTime: 10 },
};

export const STATE_NAME: Record<IngState, string> = {
  raw: "sống",
  chopped: "đã thái",
  cooked: "chín",
  burnt: "cháy khét",
};

export function canChop(ing: IngId, state: IngState) {
  return state === "raw" && INGS[ing].chopTime > 0;
}

export function wareAccepts(ware: WareKind, p: Portion) {
  const def = INGS[p.ing];
  return def.cookIn.includes(ware) && def.cookFrom === p.state;
}

export function portionKey(p: Portion) {
  return `${p.ing}:${p.state}`;
}

export function contentsKey(contents: Portion[]) {
  return contents.map(portionKey).sort().join("+");
}

/** Tên hiển thị của một phần nguyên liệu, ví dụ "Thịt chín". */
export function portionLabel(p: Portion) {
  if (p.state === "burnt") return "Đồ cháy khét";
  if (p.ing === "rice" && p.state === "cooked") return "Cơm";
  if (p.ing === "noodle" && p.state === "cooked") return "Phở chín";
  if (p.ing === "egg" && p.state === "cooked") return "Trứng ốp la";
  if (p.ing === "meat" && p.state === "cooked") return "Thịt nướng";
  if (p.state === "raw") return INGS[p.ing].name;
  return `${INGS[p.ing].name} ${STATE_NAME[p.state]}`;
}
