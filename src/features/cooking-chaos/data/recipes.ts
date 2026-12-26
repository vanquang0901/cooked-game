import type { Portion, RecipeId } from "../types";
import { contentsKey, portionKey } from "./ingredients";

export interface RecipeDef {
  id: RecipeId;
  name: string;
  /** Giá bán, đơn vị nghìn đồng ("k"). */
  price: number;
  contents: Portion[];
}

const p = (ing: Portion["ing"], state: Portion["state"]): Portion => ({ ing, state });

export const RECIPES: Record<RecipeId, RecipeDef> = {
  goi: {
    id: "goi",
    name: "Gỏi rau",
    price: 20,
    contents: [p("rau", "chopped"), p("tomato", "chopped")],
  },
  goi_dua: {
    id: "goi_dua",
    name: "Gỏi thập cẩm",
    price: 28,
    contents: [p("rau", "chopped"), p("tomato", "chopped"), p("cucumber", "chopped")],
  },
  banhmi_trung: {
    id: "banhmi_trung",
    name: "Bánh mì ốp la",
    price: 25,
    contents: [p("bread", "raw"), p("egg", "cooked")],
  },
  banhmi_thit: {
    id: "banhmi_thit",
    name: "Bánh mì thịt",
    price: 35,
    contents: [p("bread", "raw"), p("meat", "cooked"), p("cucumber", "chopped")],
  },
  comtam: {
    id: "comtam",
    name: "Cơm tấm sườn",
    price: 40,
    contents: [p("rice", "cooked"), p("meat", "cooked"), p("cucumber", "chopped")],
  },
  comtam_trung: {
    id: "comtam_trung",
    name: "Cơm tấm đặc biệt",
    price: 52,
    contents: [p("rice", "cooked"), p("meat", "cooked"), p("egg", "cooked"), p("cucumber", "chopped")],
  },
  pho: {
    id: "pho",
    name: "Phở bò",
    price: 45,
    contents: [p("noodle", "cooked"), p("meat", "cooked"), p("rau", "chopped")],
  },

  // Miền Tây
  cakho: { id: "cakho", name: "Cá kho tộ", price: 42, contents: [p("rice", "cooked"), p("ca", "cooked")] },
  tomrim: { id: "tomrim", name: "Cơm tôm rim", price: 46, contents: [p("rice", "cooked"), p("tom", "cooked"), p("cucumber", "chopped")] },
  canhchua: { id: "canhchua", name: "Canh chua cá lóc", price: 46, contents: [p("ca", "cooked"), p("tomato", "chopped"), p("rau", "chopped")] },
  laumam: { id: "laumam", name: "Lẩu mắm miền Tây", price: 60, contents: [p("ca", "cooked"), p("tom", "cooked"), p("rau", "chopped")] },

  // Phú Quốc
  tomnuong: { id: "tomnuong", name: "Tôm nướng muối ớt", price: 32, contents: [p("tom", "cooked"), p("cucumber", "chopped")] },
  mucnuong: { id: "mucnuong", name: "Mực nướng sa tế", price: 40, contents: [p("muc", "cooked"), p("rau", "chopped")] },
  sonuong: { id: "sonuong", name: "Sò điệp mỡ hành", price: 32, contents: [p("so", "cooked"), p("rau", "chopped")] },
  methaisan: { id: "methaisan", name: "Mẹt hải sản nướng", price: 72, contents: [p("tom", "cooked"), p("muc", "cooked"), p("so", "cooked")] },

  // Đà Lạt
  sinhtobo: { id: "sinhtobo", name: "Sinh tố bơ", price: 30, contents: [p("bo", "cooked"), p("sua", "raw")] },
  sinhtodau: { id: "sinhtodau", name: "Sinh tố dâu", price: 24, contents: [p("dau", "cooked"), p("sua", "raw")] },
  sinhtomix: { id: "sinhtomix", name: "Sinh tố thập cẩm", price: 44, contents: [p("bo", "cooked"), p("dau", "cooked"), p("sua", "raw")] },
  banhtrangnuong: { id: "banhtrangnuong", name: "Bánh tráng nướng", price: 50, contents: [p("banhtrang", "cooked"), p("egg", "cooked"), p("rau", "chopped")] },

  // Tây Nguyên
  capheden: { id: "capheden", name: "Cà phê đen", price: 22, contents: [p("caphe", "cooked")] },
  caphesua: { id: "caphesua", name: "Cà phê sữa đá", price: 28, contents: [p("caphe", "cooked"), p("sua", "raw")] },
  ganuong: { id: "ganuong", name: "Gà nướng cơm lam", price: 52, contents: [p("ga", "cooked"), p("nep", "cooked")] },
  goiga: { id: "goiga", name: "Gỏi gà lá é", price: 48, contents: [p("ga", "cooked"), p("rau", "chopped"), p("cucumber", "chopped")] },

  // Hội An
  hoanhthanh: { id: "hoanhthanh", name: "Hoành thánh chiên", price: 30, contents: [p("hoanhthanh", "cooked"), p("tomato", "chopped")] },
  caolau: { id: "caolau", name: "Cao lầu", price: 54, contents: [p("mi", "cooked"), p("meat", "cooked"), p("rau", "chopped")] },
  comga: { id: "comga", name: "Cơm gà Hội An", price: 52, contents: [p("rice", "cooked"), p("ga", "cooked"), p("rau", "chopped")] },
  miquang: { id: "miquang", name: "Mì Quảng tôm", price: 46, contents: [p("mi", "cooked"), p("tom", "cooked"), p("rau", "chopped")] },

  // Huế
  banhbeo: { id: "banhbeo", name: "Bánh bèo chén", price: 36, contents: [p("bot", "cooked"), p("tom", "cooked")] },
  comhen: { id: "comhen", name: "Cơm hến", price: 46, contents: [p("rice", "cooked"), p("hen", "cooked"), p("rau", "chopped")] },
  bunbo: { id: "bunbo", name: "Bún bò Huế", price: 52, contents: [p("bun", "cooked"), p("meat", "cooked"), p("rau", "chopped")] },
  banhnam: { id: "banhnam", name: "Bánh nậm", price: 58, contents: [p("bot", "cooked"), p("tom", "cooked"), p("meat", "cooked")] },

  // Hà Nội
  buncha: { id: "buncha", name: "Bún chả", price: 50, contents: [p("bun", "cooked"), p("cha", "cooked"), p("rau", "chopped")] },
  bundau: { id: "bundau", name: "Bún đậu mắm tôm", price: 52, contents: [p("bun", "cooked"), p("dauphu", "cooked"), p("cucumber", "chopped")] },
  banhmicha: { id: "banhmicha", name: "Bánh mì chả nướng", price: 36, contents: [p("bread", "raw"), p("cha", "cooked"), p("cucumber", "chopped")] },
  bunchadb: { id: "bunchadb", name: "Bún chả đặc biệt", price: 74, contents: [p("bun", "cooked"), p("cha", "cooked"), p("meat", "cooked"), p("rau", "chopped")] },

  // Hạ Long
  xoichamuc: { id: "xoichamuc", name: "Xôi chả mực", price: 50, contents: [p("nep", "cooked"), p("mucmai", "cooked")] },
  banhcuon: { id: "banhcuon", name: "Bánh cuốn chả mực", price: 60, contents: [p("bot", "cooked"), p("mucmai", "cooked"), p("rau", "chopped")] },
  haunuong: { id: "haunuong", name: "Hàu nướng mỡ hành", price: 32, contents: [p("hau", "cooked"), p("rau", "chopped")] },
  bunhaisan: { id: "bunhaisan", name: "Bún hải sản", price: 68, contents: [p("bun", "cooked"), p("tom", "cooked"), p("mucmai", "cooked")] },

  // Tây Bắc
  ngonuong: { id: "ngonuong", name: "Ngô nướng", price: 18, contents: [p("ngo", "cooked")] },
  traugacbep: { id: "traugacbep", name: "Trâu gác bếp", price: 50, contents: [p("trau", "cooked"), p("mackhen", "chopped")] },
  thitxien: { id: "thitxien", name: "Thịt xiên chẩm chéo", price: 42, contents: [p("meat", "cooked"), p("mackhen", "chopped")] },
  xoingusac: { id: "xoingusac", name: "Xôi ngũ sắc", price: 34, contents: [p("nep", "cooked"), p("mackhen", "chopped")] },
  mamvungcao: { id: "mamvungcao", name: "Mâm cỗ vùng cao", price: 98, contents: [p("trau", "cooked"), p("nep", "cooked"), p("ngo", "cooked"), p("mackhen", "chopped")] },
};

export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];

const KEY_TO_RECIPE = new Map<string, RecipeId>(
  RECIPE_IDS.map((id) => [contentsKey(RECIPES[id].contents), id]),
);

/** Món hoàn chỉnh khớp chính xác với những gì đang có trên đĩa, hoặc null. */
export function matchRecipe(contents: Portion[]): RecipeId | null {
  if (contents.length === 0) return null;
  return KEY_TO_RECIPE.get(contentsKey(contents)) ?? null;
}

/**
 * Đĩa chỉ nhận thêm nguyên liệu nếu kết quả vẫn là một phần của ít nhất một món
 * trong thực đơn của màn. Nhờ vậy người chơi không thể tạo ra đĩa "vô nghĩa".
 */
export function canPlate(menu: RecipeId[], contents: Portion[], add: Portion[]): boolean {
  const all = [...contents, ...add].map(portionKey);
  if (new Set(all).size !== all.length) return false;
  return menu.some((id) => {
    const keys = RECIPES[id].contents.map(portionKey);
    return all.every((k) => keys.includes(k));
  });
}
