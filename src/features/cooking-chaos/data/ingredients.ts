import type { IngId, IngState, Portion, PrepKind, StationKind, WareKind } from "../types";

export interface IngDef {
  name: string;
  /**
   * Sơ chế bằng tay trước khi dùng: ở trạm nào và mất bao lâu.
   * Với thớt và cối xay, `time` là số giây đứng làm. Với cối giã, `time` là số nhát giã.
   */
  prep: { at: PrepKind; time: number } | null;
  /** Nấu được trong những dụng cụ nào. */
  cookIn: WareKind[];
  /** Trạng thái phải có trước khi cho vào dụng cụ nấu. */
  cookFrom: IngState;
  /** Màu đặc trưng: vụn bay ra khi sơ chế, màu ly sinh tố... */
  tint: number;
}

const board = (time: number) => ({ at: "board" as const, time });

export const INGS: Record<IngId, IngDef> = {
  rau: { name: "Rau", prep: board(1.3), cookIn: [], cookFrom: "raw", tint: 0x5fbf4e },
  tomato: { name: "Cà chua", prep: board(1.3), cookIn: [], cookFrom: "raw", tint: 0xe8452f },
  cucumber: { name: "Dưa leo", prep: board(1.3), cookIn: [], cookFrom: "raw", tint: 0x9ede6a },
  meat: { name: "Thịt", prep: board(1.7), cookIn: ["pan", "pot", "grill", "fryer", "brazier", "smoker"], cookFrom: "chopped", tint: 0xe26a6a },
  bread: { name: "Bánh mì", prep: null, cookIn: [], cookFrom: "raw", tint: 0xe2a54e },
  noodle: { name: "Bánh phở", prep: null, cookIn: ["pot"], cookFrom: "raw", tint: 0xfff6e0 },
  rice: { name: "Gạo", prep: null, cookIn: ["pot", "claypot"], cookFrom: "raw", tint: 0xffffff },
  egg: { name: "Trứng", prep: null, cookIn: ["pan"], cookFrom: "raw", tint: 0xffb422 },

  // Miền Tây
  ca: { name: "Cá lóc", prep: board(1.5), cookIn: ["claypot", "grill", "steamer"], cookFrom: "chopped", tint: 0x8fa3ad },
  tom: { name: "Tôm", prep: null, cookIn: ["claypot", "pot", "grill", "steamer", "fryer"], cookFrom: "raw", tint: 0xff8a5c },
  // Phú Quốc
  muc: { name: "Mực ống", prep: board(1.4), cookIn: ["grill", "fryer"], cookFrom: "chopped", tint: 0xf0d9e6 },
  so: { name: "Sò điệp", prep: null, cookIn: ["grill", "steamer"], cookFrom: "raw", tint: 0xf6e3c8 },
  // Đà Lạt
  bo: { name: "Bơ", prep: board(1.2), cookIn: ["blender"], cookFrom: "chopped", tint: 0xb8d86a },
  dau: { name: "Dâu tây", prep: null, cookIn: ["blender"], cookFrom: "raw", tint: 0xe8415f },
  sua: { name: "Sữa", prep: null, cookIn: [], cookFrom: "raw", tint: 0xfff8ec },
  banhtrang: { name: "Bánh tráng", prep: null, cookIn: ["grill", "brazier"], cookFrom: "raw", tint: 0xf3e2b8 },
  // Tây Nguyên
  caphe: { name: "Cà phê hạt", prep: { at: "grinder", time: 1.5 }, cookIn: ["phin"], cookFrom: "chopped", tint: 0x5a3a22 },
  ga: { name: "Gà", prep: board(1.6), cookIn: ["grill", "pot", "fryer", "steamer", "brazier"], cookFrom: "chopped", tint: 0xf1c9a0 },
  nep: { name: "Gạo nếp", prep: null, cookIn: ["steamer", "grill"], cookFrom: "raw", tint: 0xfffdf2 },
  // Hội An
  hoanhthanh: { name: "Hoành thánh", prep: null, cookIn: ["fryer", "pot"], cookFrom: "raw", tint: 0xf5dfa6 },
  mi: { name: "Mì Quảng", prep: null, cookIn: ["pot"], cookFrom: "raw", tint: 0xf2c84b },
  // Huế
  bot: { name: "Bột gạo", prep: null, cookIn: ["steamer"], cookFrom: "raw", tint: 0xfdfbf3 },
  bun: { name: "Bún", prep: null, cookIn: ["pot"], cookFrom: "raw", tint: 0xfffdf6 },
  hen: { name: "Hến", prep: null, cookIn: ["steamer", "pan"], cookFrom: "raw", tint: 0xc9b79a },
  // Hà Nội
  cha: { name: "Chả viên", prep: null, cookIn: ["brazier", "grill"], cookFrom: "raw", tint: 0xd98a6a },
  dauphu: { name: "Đậu phụ", prep: board(1.2), cookIn: ["fryer"], cookFrom: "chopped", tint: 0xfdf6e3 },
  // Hạ Long
  mucmai: { name: "Mực mai", prep: { at: "mortar", time: 6 }, cookIn: ["fryer"], cookFrom: "chopped", tint: 0xf3e4ee },
  hau: { name: "Hàu", prep: null, cookIn: ["grill", "steamer"], cookFrom: "raw", tint: 0xa9a59c },
  // Tây Bắc
  trau: { name: "Thịt trâu", prep: board(1.7), cookIn: ["smoker"], cookFrom: "chopped", tint: 0xa8433d },
  mackhen: { name: "Mắc khén", prep: { at: "mortar", time: 5 }, cookIn: [], cookFrom: "raw", tint: 0x7a5a3a },
  ngo: { name: "Ngô", prep: null, cookIn: ["grill", "steamer"], cookFrom: "raw", tint: 0xf7c93e },
};

export const ING_IDS = Object.keys(INGS) as IngId[];

export interface PrepDef {
  name: string;
  /** Động từ viết thường, dùng trong hướng dẫn: "thái", "xay", "giã". */
  verb: string;
  /** Nhãn phím Làm việc khi đứng trước trạm. */
  label: string;
  /** true: mỗi lần bấm là một nhát (cối giã). false: bấm một lần rồi đầu bếp tự làm tới khi xong. */
  tap: boolean;
}

export const PREPS: Record<PrepKind, PrepDef> = {
  board: { name: "thớt", verb: "thái", label: "Thái", tap: false },
  grinder: { name: "cối xay", verb: "xay", label: "Xay", tap: false },
  mortar: { name: "cối giã", verb: "giã", label: "Giã", tap: true },
};

export const isPrepKind = (kind: StationKind): kind is PrepKind => kind === "board" || kind === "grinder" || kind === "mortar";

export interface WareDef {
  name: string;
  /** Động từ viết thường, dùng trong hướng dẫn: "chiên", "hấp"... */
  verb: string;
  /** Số nguyên liệu khác nhau nấu cùng lúc. */
  cap: number;
  cookTime: number;
  /** Số giây từ lúc chín tới lúc cháy. 0 = để bao lâu cũng không cháy. */
  burnTime: number;
  /**
   * auto: bỏ vào là tự nấu. press: bỏ đồ vào xong phải bấm Làm để bật máy.
   * work: chỉ chín khi có đầu bếp đứng làm (quạt than).
   */
  drive: "auto" | "press" | "work";
  /** Nhãn phím Làm việc với kiểu press và work. */
  workLabel?: string;
  /** Có giá trị: nướng nửa chừng phải lật, quá ngần này giây chưa lật là cháy. */
  flip?: number;
  /** Nồi/chảo nhấc được khỏi bếp: tay không bấm Lấy là cầm cả nồi đi, mang tới chỗ đĩa rồi đổ ra. */
  portable?: boolean;
  /** Chạy bằng điện: mất điện là đứng máy. */
  electric?: boolean;
}

export const WARES: Record<WareKind, WareDef> = {
  pan: { name: "chảo", verb: "rán", cap: 1, cookTime: 6.5, burnTime: 9, drive: "auto", portable: true },
  pot: { name: "nồi", verb: "nấu", cap: 3, cookTime: 8.5, burnTime: 10, drive: "auto", portable: true },
  claypot: { name: "nồi đất", verb: "kho", cap: 2, cookTime: 10, burnTime: 18, drive: "auto", portable: true },
  grill: { name: "vỉ nướng", verb: "nướng", cap: 2, cookTime: 7, burnTime: 6, drive: "auto", flip: 5 },
  blender: { name: "máy xay", verb: "xay", cap: 2, cookTime: 4, burnTime: 0, drive: "press", workLabel: "Bật máy xay", electric: true },
  phin: { name: "phin", verb: "pha phin", cap: 1, cookTime: 7.5, burnTime: 0, drive: "auto" },
  fryer: { name: "chảo dầu", verb: "chiên", cap: 2, cookTime: 5, burnTime: 5.5, drive: "auto", portable: true },
  steamer: { name: "xửng hấp", verb: "hấp", cap: 3, cookTime: 10, burnTime: 0, drive: "auto" },
  brazier: { name: "lò than", verb: "quạt than", cap: 2, cookTime: 4, burnTime: 0, drive: "work", workLabel: "Quạt than" },
  smoker: { name: "gác bếp", verb: "hun khói", cap: 2, cookTime: 15, burnTime: 0, drive: "auto" },
};

export const WARE_IDS = Object.keys(WARES) as WareKind[];

export const STATE_NAME: Record<IngState, string> = {
  raw: "sống",
  chopped: "đã sơ chế",
  cooked: "chín",
  burnt: "cháy khét",
};

/** Nguyên liệu này sơ chế được ở trạm này không (thái trên thớt, xay ở cối xay, giã ở cối giã). */
export function canPrep(ing: IngId, state: IngState, at: StationKind) {
  return state === "raw" && INGS[ing].prep?.at === at;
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
  if (p.state === "chopped") return `${INGS[p.ing].name} ${INGS[p.ing].prep ? PREPS[INGS[p.ing].prep!.at].verb : "sơ chế"}`;
  return `${INGS[p.ing].name} ${STATE_NAME[p.state]}`;
}
