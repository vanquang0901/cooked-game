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
