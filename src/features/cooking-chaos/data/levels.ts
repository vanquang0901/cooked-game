import type { ChaosId, IngId, LevelDef, PrepKind, StationKind, WareKind } from "../types";
import { LAND_LEVELS } from "./land-levels";

/**
 * Chú giải bản đồ:
 *   .  sàn            (khoảng trắng) ngoài bếp, cũng là mặt nước, hồ, vách đá
 *   #  bàn trống      K  bồn rửa        L  giá đĩa sạch    W  quầy giao món
 *   D  khay đĩa bẩn   T  thùng rác      1 2  vị trí xuất phát
 *
 *   sơ chế bằng tay:  B  thớt (thái)    A  cối xay (xay)   M  cối giã (giã)
 *   dụng cụ nấu:      F  chảo           P  nồi             O  nồi đất kho tộ
 *                     G  vỉ nướng than  X  máy xay sinh tố H  phin cà phê
 *                     Y  chảo dầu       S  xửng hấp        Q  lò than quạt tay
 *                     U  gác bếp hun khói
 *
 *   thùng nguyên liệu: r rau, t cà chua, c dưa leo, m thịt, b bánh mì, n bánh phở, g gạo, e trứng,
 *     f cá lóc, s tôm, q mực ống, o sò điệp, a bơ, d dâu, u sữa, p bánh tráng, k cà phê, h gà,
 *     x gạo nếp, w hoành thánh, i mì Quảng, j bột gạo, v bún, z hến, y chả viên, 3 đậu phụ,
 *     4 mực mai, 5 hàu, 6 thịt trâu, 7 mắc khén, 8 ngô
 */
export const CRATE_CHARS: Record<string, IngId> = {
  r: "rau",
  t: "tomato",
  c: "cucumber",
  m: "meat",
  b: "bread",
  n: "noodle",
  g: "rice",
  e: "egg",
  f: "ca",
  s: "tom",
  q: "muc",
  o: "so",
  a: "bo",
  d: "dau",
  u: "sua",
  p: "banhtrang",
  k: "caphe",
  h: "ga",
  x: "nep",
  w: "hoanhthanh",
  i: "mi",
  j: "bot",
  v: "bun",
  z: "hen",
  y: "cha",
  "3": "dauphu",
  "4": "mucmai",
  "5": "hau",
  "6": "trau",
  "7": "mackhen",
  "8": "ngo",
};

export const STATION_CHARS: Record<string, { kind: StationKind; ware?: WareKind }> = {
  "#": { kind: "counter" },
  B: { kind: "board" },
  A: { kind: "grinder" },
  M: { kind: "mortar" },
  F: { kind: "stove", ware: "pan" },
  P: { kind: "stove", ware: "pot" },
  O: { kind: "stove", ware: "claypot" },
  G: { kind: "stove", ware: "grill" },
  X: { kind: "stove", ware: "blender" },
  H: { kind: "stove", ware: "phin" },
  Y: { kind: "stove", ware: "fryer" },
  S: { kind: "stove", ware: "steamer" },
  Q: { kind: "stove", ware: "brazier" },
  U: { kind: "stove", ware: "smoker" },
  K: { kind: "sink" },
  L: { kind: "rack" },
  W: { kind: "window" },
  D: { kind: "return" },
  T: { kind: "trash" },
};

export const CHAOS_INFO: Record<ChaosId, { name: string; desc: string; duration: number; color: string }> = {
  rush: { name: "Giờ cao điểm!", desc: "Khách ùa tới, tiền tip nhân đôi", duration: 20, color: "#ff9f43" },
  thief: { name: "Chôm Chôm ghé thăm!", desc: "Đuổi hoặc ném đồ vào gấu mèo trộm", duration: 30, color: "#8e7cc3" },
  blackout: { name: "Mất điện!", desc: "Cả phố tối om, nấu theo trí nhớ nào", duration: 15, color: "#34495e" },
  slippery: { name: "Sàn trơn!", desc: "Ai đó làm đổ nước mắm rồi", duration: 15, color: "#48b5c4" },
  bigfire: { name: "Lửa lớn!", desc: "Bếp cháy rực, chín nhanh và khét cũng nhanh", duration: 16, color: "#ee5a3a" },
  vip: { name: "Khách VIP!", desc: "Đơn vàng trả gấp ba, nhưng rất nóng ruột", duration: 5, color: "#f1c40f" },
};

const SAIGON: LevelDef[] = [
  {
    id: "sang-som",
    land: "saigon",
    name: "Sáng tinh mơ",
    tagline: "Gỏi rau mở hàng",
    tip: "Lấy rau củ từ thùng, thái trên thớt, xếp lên đĩa sạch rồi mang ra quầy giao.",
    map: [
      "#rtc#BB#LK#",
      "#.........W",
      "#.........D",
      "T...###...#",
      "#.1.....2.#",
      "#.........#",
    ],
    time: 150,
    recipes: ["goi", "goi_dua"],
    plates: 3,
    orderEvery: [13, 17],
    patience: 62,
    maxOrders: 4,
    chaos: null,
    stars: [50, 120, 200],
    mood: "morning",
  },
  {
    id: "trua-nang",
    land: "saigon",
    name: "Trưa nắng",
    tagline: "Bánh mì nóng giòn",
    tip: "Món mới: chảo rán! Trứng cho thẳng vào chảo, thịt phải thái trước. Chín rồi thì cầm đĩa tới múc, hoặc tay không nhấc cả chảo mang ra chỗ đĩa. Để lâu trên bếp là khét.",
    map: [
      "#be#FF#BB#mc#",
      "L...........W",
      "K...........D",
      "#....##.....#",
      "T.1......2..#",
      "#...........#",
    ],
    time: 165,
    recipes: ["banhmi_trung", "banhmi_thit"],
    plates: 3,
    orderEvery: [14, 18],
    patience: 68,
    maxOrders: 4,
    chaos: { pool: ["rush"], first: 45, every: [34, 42] },
    stars: [70, 160, 250],
    mood: "noon",
  },
  {
    id: "xe-chieu",
    land: "saigon",
    name: "Xế chiều",
    tagline: "Cơm tấm khói bay",
    tip: "Món mới: nồi cơm! Nồi cũng nhấc đi được như chảo, và rời bếp thì không khét. Coi chừng Chôm Chôm, con gấu mèo chuyên chôm đồ: chạy tới đuổi hoặc ném đồ trúng nó.",
    map: [
      "#gm#PP#FF#ec#",
      "#...........W",
      "B...........D",
      "B...#LK#....#",
      "#.1.......2.T",
      "#b..........#",
    ],
    time: 180,
    recipes: ["comtam", "comtam_trung", "banhmi_trung"],
    plates: 4,
    orderEvery: [15, 19],
    patience: 76,
    maxOrders: 4,
    chaos: { pool: ["thief", "rush", "bigfire"], first: 40, every: [30, 38] },
    stars: [90, 190, 290],
    mood: "sunset",
  },
  {
    id: "pho-dem",
    land: "saigon",
    name: "Phố đêm",
    tagline: "Phở bò nghi ngút",
    tip: "Phở cần bánh phở và thịt thái nấu trong nồi, thêm rau thái. Bếp bị ngăn đôi, hãy ném nguyên liệu qua cho nhanh!",
    map: [
      "#nm#PP#FBrct#",
      "#.....#.....W",
      "B.....#.....D",
      "B...........T",
      "#..1..#..2..K",
      "#g....#.....L",
    ],
    time: 190,
    recipes: ["pho", "comtam", "goi_dua"],
    plates: 4,
    orderEvery: [15, 19],
    patience: 80,
    maxOrders: 4,
    chaos: { pool: ["blackout", "thief", "bigfire", "vip"], first: 38, every: [28, 36] },
    stars: [100, 210, 320],
    mood: "night",
  },
  {
    id: "dai-tiec",
    land: "saigon",
    name: "Đại tiệc hỗn loạn",
    tagline: "Đêm hội đèn lồng",
    tip: "Tất cả cùng lúc: mọi món, mọi rắc rối. Giữ chuỗi giao món liên tiếp để hốt tip thật đậm!",
    map: [
      "#nmg#PP#FF#ebc#",
      "#.............W",
      "#.............D",
      "B..#rt#.####..#",
      "B.............K",
      "#.1.........2.L",
      "T.............#",
    ],
    time: 210,
    recipes: ["pho", "comtam_trung", "banhmi_thit", "goi"],
    plates: 4,
    orderEvery: [14, 18],
    patience: 82,
    maxOrders: 5,
    chaos: { pool: ["rush", "thief", "blackout", "slippery", "bigfire", "vip"], first: 30, every: [24, 32] },
    stars: [130, 260, 400],
    mood: "festival",
  },
];

export const LEVELS: LevelDef[] = [...SAIGON, ...LAND_LEVELS];

const LEVEL_INDEX = new Map(LEVELS.map((l, i) => [l.id, i]));

/** Các trạm sơ chế và dụng cụ nấu có mặt trong một màn, theo thứ tự xuất hiện trên bản đồ. */
export function levelTools(level: LevelDef): { preps: PrepKind[]; wares: WareKind[] } {
  const preps = new Set<PrepKind>();
  const wares = new Set<WareKind>();
  for (const row of level.map) {
    for (const ch of row) {
      const def = STATION_CHARS[ch];
      if (!def) continue;
      if (def.ware) wares.add(def.ware);
      else if (def.kind === "board" || def.kind === "grinder" || def.kind === "mortar") preps.add(def.kind);
    }
  }
  return { preps: [...preps], wares: [...wares] };
}

/** Chỉ số của một màn trong LEVELS (thứ được gửi qua mạng và lưu trong HUD). */
export const levelIndex = (id: string) => LEVEL_INDEX.get(id) ?? 0;
