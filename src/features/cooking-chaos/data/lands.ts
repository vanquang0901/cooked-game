import type { LandId, PrepKind, RecipeId, WareKind } from "../types";
import { LEVELS } from "./levels";

/**
 * Mười vùng đất của hành trình ẩm thực, đi từ Nam ra Bắc.
 * Mỗi vùng có nguyên liệu, món ăn và một cách chế biến đặc trưng không vùng nào khác dạy.
 */
export interface LandDef {
  id: LandId;
  name: string;
  /** Địa danh ngoài đời. */
  place: string;
  tagline: string;
  /** Dụng cụ hoặc trạm sơ chế đặc trưng (icon `station:<tool>`). */
  tool: WareKind | PrepKind;
  /** Tên cách chế biến đặc trưng. */
  method: string;
  /** Một câu dạy cách dùng dụng cụ đó. */
  how: string;
  /** Món đại diện (icon `dish:<id>`). */
  dish: RecipeId;
  /** Màu chủ đạo của thẻ và huy hiệu. */
  color: string;
  /** Nền trời, đồi xa, bãi gần của bản đồ màn chơi. */
  scene: [string, string, string];
}

export const LANDS: LandDef[] = [
  {
    id: "saigon",
    name: "Phố Ẩm Thực",
    place: "Sài Gòn",
    tagline: "Cơm tấm, phở, bánh mì: quán vỉa hè nơi mọi thứ bắt đầu.",
    tool: "pan",
    method: "Rán chảo, nấu nồi",
    how: "Thái trên thớt, rán trên chảo, nấu trong nồi. Chín rồi thì cầm đĩa tới múc hoặc nhấc cả nồi đi; để quên trên bếp là cháy.",
    dish: "comtam",
    color: "#ee5a3a",
    scene: ["#bfe6f5", "#9fd07f", "#a9d389"],
  },
  {
    id: "mientay",
    name: "Chợ nổi Miền Tây",
    place: "Cần Thơ",
    tagline: "Ghe xuồng tấp nập, cá lóc tôm sông kho tộ thơm lừng.",
    tool: "claypot",
    method: "Kho tộ nồi đất",
    how: "Nồi đất kho chậm nhưng rất lâu mới cháy: cho vào rồi yên tâm đi làm việc khác.",
    dish: "cakho",
    color: "#2f9a7a",
    scene: ["#c9ecdf", "#7fc7b0", "#c9a06a"],
  },
  {
    id: "phuquoc",
    name: "Chợ đêm Phú Quốc",
    place: "Kiên Giang",
    tagline: "Hải sản vừa lên thuyền, nướng than ngay bên bãi biển.",
    tool: "grill",
    method: "Nướng than, lật vỉ",
    how: "Nướng được nửa chừng thì bấm Làm việc để lật. Không lật kịp là cháy một mặt.",
    dish: "methaisan",
    color: "#1f8fd0",
    scene: ["#bfe6f5", "#5fb8e0", "#f0dca8"],
  },
  {
    id: "dalat",
    name: "Chợ đêm Đà Lạt",
    place: "Lâm Đồng",
    tagline: "Sương lạnh, đồi thông, ly sinh tố bơ dâu và bánh tráng nướng.",
    tool: "blender",
    method: "Xay sinh tố",
    how: "Bỏ đủ trái cây vào cối rồi bấm Làm việc để bật máy. Sinh tố không bao giờ cháy.",
    dish: "sinhtomix",
    color: "#c85a9a",
    scene: ["#e6dff5", "#7fb88a", "#9fc58a"],
  },
  {
    id: "taynguyen",
    name: "Buôn Ma Thuột",
    place: "Tây Nguyên",
    tagline: "Thủ phủ cà phê: xay hạt, pha phin, nướng gà bên nhà rông.",
    tool: "phin",
    method: "Xay hạt, pha phin",
    how: "Xay hạt bằng cối xay rồi cho vào phin. Mỗi phin chỉ pha một ly, nhỏ giọt thong thả.",
    dish: "caphesua",
    color: "#8a4f2e",
    scene: ["#f5e2c2", "#c98b55", "#b5653a"],
  },
  {
    id: "hoian",
    name: "Phố Hội",
    place: "Hội An",
    tagline: "Phố cổ đèn lồng, hoành thánh giòn rụm, cao lầu mì Quảng.",
    tool: "fryer",
    method: "Chiên ngập dầu",
    how: "Chảo dầu chín rất nhanh và cháy cũng rất nhanh: đừng rời mắt khỏi nó.",
    dish: "caolau",
    color: "#e0a020",
    scene: ["#fbe9b8", "#f2c24a", "#c9b99a"],
  },
  {
    id: "hue",
    name: "Cố đô Huế",
    place: "Thừa Thiên Huế",
    tagline: "Bánh bèo, bánh nậm, bún bò: món cung đình hấp xửng tỉ mỉ.",
    tool: "steamer",
    method: "Hấp xửng tre",
    how: "Xửng hấp chứa được ba món một lúc, chín chậm và không bao giờ cháy.",
    dish: "banhbeo",
    color: "#7a4aa8",
    scene: ["#e2d9f2", "#a99ac8", "#b9b2a4"],
  },
  {
    id: "hanoi",
    name: "Phố cổ Hà Nội",
    place: "Hà Nội",
    tagline: "Bún chả quạt than, bún đậu mắm tôm giữa ba mươi sáu phố phường.",
    tool: "brazier",
    method: "Quạt chả lò than",
    how: "Lò than chỉ chín khi có người quạt: bấm Làm việc rồi đứng yên tới khi chả thơm.",
    dish: "buncha",
    color: "#2f7a5a",
    scene: ["#dfe9e2", "#8fb09a", "#b0aca4"],
  },
  {
    id: "halong",
    name: "Vịnh Hạ Long",
    place: "Quảng Ninh",
    tagline: "Giữa núi đá và sóng biển, giã mực làm chả, nướng hàu mỡ hành.",
    tool: "mortar",
    method: "Giã cối đá",
    how: "Bấm Làm việc liên tục để giã: mỗi lần bấm là một nhát chày.",
    dish: "xoichamuc",
    color: "#1f8a9a",
    scene: ["#cfeaf0", "#6fb8c8", "#b98f5e"],
  },
  {
    id: "taybac",
    name: "Chợ phiên Tây Bắc",
    place: "Sa Pa",
    tagline: "Trên mây: thịt trâu gác bếp, xôi ngũ sắc, mắc khén thơm nồng.",
    tool: "smoker",
    method: "Hun khói gác bếp",
    how: "Gác bếp hun rất lâu mới xong: treo thịt lên thật sớm rồi lo các món khác.",
    dish: "mamvungcao",
    color: "#b03a5a",
    scene: ["#e6eef5", "#7f9fb8", "#8fb56a"],
  },
];

const LAND_BY_ID = new Map(LANDS.map((l) => [l.id, l]));
export const landOf = (id: LandId) => LAND_BY_ID.get(id) ?? LANDS[0];

const LEVELS_BY_LAND = new Map<LandId, number[]>();
LEVELS.forEach((l, i) => {
  const list = LEVELS_BY_LAND.get(l.land);
  if (list) list.push(i);
  else LEVELS_BY_LAND.set(l.land, [i]);
});

/** Chỉ số (trong LEVELS) của các màn thuộc một vùng đất, theo thứ tự chơi. */
export const landLevels = (id: LandId): number[] => LEVELS_BY_LAND.get(id) ?? [];

/** Màn thứ mấy trong vùng của nó (đếm từ 0). */
export const levelPos = (index: number) => landLevels(LEVELS[index].land).indexOf(index);

/** Màn kế tiếp trong cùng vùng đất, hoặc -1 nếu đây là màn cuối vùng. */
export function nextInLand(index: number) {
  const list = landLevels(LEVELS[index].land);
  return list[list.indexOf(index) + 1] ?? -1;
}
