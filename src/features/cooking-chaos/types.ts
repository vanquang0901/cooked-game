/**
 * Kiểu dữ liệu lõi của Cooking Chaos.
 * Mọi thứ ở đây là dữ liệu thuần (không có three.js, không có DOM) để phần mô phỏng
 * chạy được trong test và sau này gửi qua mạng cho chế độ online.
 */

export type IngId =
  | "rau"
  | "tomato"
  | "cucumber"
  | "meat"
  | "bread"
  | "noodle"
  | "rice"
  | "egg"
  // Miền Tây
  | "ca"
  | "tom"
  // Phú Quốc
  | "muc"
  | "so"
  // Đà Lạt
  | "bo"
  | "dau"
  | "sua"
  | "banhtrang"
  // Tây Nguyên
  | "caphe"
  | "ga"
  | "nep"
  // Hội An
  | "hoanhthanh"
  | "mi"
  // Huế
  | "bot"
  | "bun"
  | "hen"
  // Hà Nội
  | "cha"
  | "dauphu"
  // Hạ Long
  | "mucmai"
  | "hau"
  // Tây Bắc
  | "trau"
  | "mackhen"
  | "ngo";

/**
 * raw: còn sống. chopped: đã sơ chế bằng tay (thái, xay, giã tùy nguyên liệu).
 * cooked: đã qua dụng cụ nấu (chiên, hấp, nướng, xay sinh tố, pha phin...).
 */
export type IngState = "raw" | "chopped" | "cooked" | "burnt";

export interface Portion {
  ing: IngId;
  state: IngState;
}

export type Item =
  | { id: number; kind: "ing"; ing: IngId; state: IngState; chop: number }
  | { id: number; kind: "plate"; contents: Portion[] }
  | { id: number; kind: "dirty"; count: number }
  /**
   * Nồi/chảo đã nhấc khỏi bếp, mang theo đồ đang nấu và tiến độ nấu. Rời lửa thì ngừng chín,
   * cũng ngừng cháy; đặt lại lên bếp là nấu tiếp từ chỗ cũ.
   */
  | { id: number; kind: "ware"; ware: WareKind; contents: Portion[]; cook: number; cookState: CookState };

export type WareItem = Extract<Item, { kind: "ware" }>;

export type WareKind =
  | "pan"
  | "pot"
  | "claypot"
  | "grill"
  | "blender"
  | "phin"
  | "fryer"
  | "steamer"
  | "brazier"
  | "smoker";

/** Trạm sơ chế bằng tay: thớt để thái, cối xay để xay, cối đá để giã. */
export type PrepKind = "board" | "grinder" | "mortar";

export type StationKind =
  | "counter"
  | "board"
  | "grinder"
  | "mortar"
  | "stove"
  | "sink"
  | "rack"
  | "window"
  | "return"
  | "trash"
  | "crate"
  /** Băng chuyền: mặt bàn tự đẩy món đồ sang ô kế tiếp theo hướng `dir`. */
  | "belt";

/**
 * idle: trống, hoặc đã có đồ nhưng chưa bật máy / chưa ai đứng làm.
 * flip: (vỉ nướng) chín một mặt, đang chờ lật. side2: đã lật, đang nướng mặt còn lại.
 */
export type CookState = "idle" | "cooking" | "flip" | "side2" | "done" | "burnt";

export interface Station {
  id: number;
  kind: StationKind;
  c: number;
  r: number;
  /** Hướng mặt trước của trạm (ô sàn kề bên): 0 = nam (+z), 1 = đông, 2 = bắc, 3 = tây. */
  face: number;
  /** Hướng chạy của băng chuyền, đánh số như `face`; -1 nếu trạm không phải băng chuyền. */
  dir: number;
  /** Món đang nằm trên mặt bàn (counter, board, return). */
  item: Item | null;
  /** Nguyên liệu của thùng (crate). */
  ing: IngId | null;
  /** Dụng cụ nấu gắn trên bếp (stove). */
  ware: WareKind | null;
  /** Bếp đang trơ trọi vì nồi/chảo của nó đã bị nhấc đi: không nấu được cho tới khi đặt lại. */
  bare: boolean;
  contents: Portion[];
  /** Số giây đã nấu. Chín khi vượt cookTime, cháy khi vượt cookTime + burnTime. */
  cook: number;
  cookState: CookState;
  /** Số đĩa bẩn trong bồn (sink). */
  dirty: number;
  /** Tiến độ rửa đĩa hiện tại, 0..1. */
  wash: number;
  /** Số đĩa sạch trên giá (rack). */
  clean: number;
}

export interface ChefInput {
  mx: number;
  mz: number;
  /** Nhấn một lần: lấy / đặt / giao. */
  grab: boolean;
  /** Nhấn một lần: thái / rửa / ném. */
  work: boolean;
  /** Nhấn một lần: lướt. */
  dash: boolean;
  /**
   * Thứ người chơi đang nhắm lúc bấm Lấy/Làm, khi họ nhìn căn bếp qua một màn hình không phải của
   * chính bản mô phỏng này (chơi online). Bỏ trống thì dùng thứ đầu bếp đang đứng trước mặt;
   * `null` là chủ ý không nhắm gì (thả xuống sàn, ném).
   */
  aim?: TargetRef | null;
}

export type TargetRef =
  | { type: "station"; id: number }
  | { type: "floor"; id: number };

export interface Chef {
  id: number;
  skin: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Góc quay quanh trục Y, vector nhìn = (sin dir, cos dir). */
  dir: number;
  held: Item | null;
  dashT: number;
  dashCd: number;
  /** id trạm đang làm việc (thái / rửa), -1 nếu không. */
  workOn: number;
  /** Bộ đếm nhịp để phát hiệu ứng thái/rửa đều tay. */
  workBeat: number;
  target: TargetRef | null;
  promptGrab: string | null;
  promptWork: string | null;
  /** Tăng mỗi lần lấy/đặt để phần hiển thị nảy nhân vật. */
  pulse: number;
}

export interface FloorItem {
  id: number;
  item: Item;
  x: number;
  z: number;
}

export interface Projectile {
  item: Item;
  x: number;
  z: number;
  vx: number;
  vz: number;
  dist: number;
  range: number;
  by: number;
}

export type RecipeId =
  | "goi"
  | "goi_dua"
  | "banhmi_trung"
  | "banhmi_thit"
  | "comtam"
  | "comtam_trung"
  | "pho"
  // Miền Tây
  | "cakho"
  | "tomrim"
  | "canhchua"
  | "laumam"
  // Phú Quốc
  | "tomnuong"
  | "mucnuong"
  | "sonuong"
  | "methaisan"
  // Đà Lạt
  | "sinhtobo"
  | "sinhtodau"
  | "sinhtomix"
  | "banhtrangnuong"
  // Tây Nguyên
  | "capheden"
  | "caphesua"
  | "ganuong"
  | "goiga"
  // Hội An
  | "hoanhthanh"
  | "caolau"
  | "comga"
  | "miquang"
  // Huế
  | "banhbeo"
  | "comhen"
  | "bunbo"
  | "banhnam"
  // Hà Nội
  | "buncha"
  | "bundau"
  | "banhmicha"
  | "bunchadb"
  // Hạ Long
  | "xoichamuc"
  | "banhcuon"
  | "haunuong"
  | "bunhaisan"
  // Tây Bắc
  | "ngonuong"
  | "traugacbep"
  | "thitxien"
  | "xoingusac"
  | "mamvungcao";

export interface Order {
  id: number;
  recipe: RecipeId;
  t: number;
  total: number;
  vip: boolean;
}

export type ChaosId =
  | "rush"
  | "thief"
  | "blackout"
  | "slippery"
  | "bigfire"
  | "vip"
  /** Đầu bếp chóng mặt: phím di chuyển bị đảo ngược. */
  | "dizzy"
  /** Vỡ ống nước ở bồn rửa: nước loang ra sàn cho tới khi có người sửa. */
  | "pipe"
  /** Một thùng nguyên liệu tạm hết hàng. */
  | "shortage";

export interface ChaosState {
  id: ChaosId;
  t: number;
  total: number;
  /** Trạm dính vào sự kiện (bồn rửa vỡ ống, thùng hết hàng); -1 nếu sự kiện không gắn với trạm nào. */
  at: number;
  /** Tiến độ sửa ống nước, 0..1. */
  fix: number;
}

/** flood: ngập nước, lội chậm. ice: đóng băng, trượt dài. slick: sàn ướt mưa, trượt nhẹ hơn băng. */
export type ZoneEffect = "flood" | "ice" | "slick";

/**
 * Biến đổi riêng của căn bếp trong một màn, chạy suốt màn chứ không phải sự kiện ngẫu nhiên.
 * (Băng chuyền thì vẽ thẳng trên bản đồ bằng các ký tự mũi tên.)
 */
export type Twist =
  /** Các trạm nằm trên `ring` cứ `every` giây lại nhảy sang ô kế tiếp của vòng, mang theo mọi thứ đang có trên mình. */
  | { kind: "carousel"; name: string; ring: [number, number][]; every: number }
  /** Từng lúc một mảng sàn `size` ô bị ngập (lội chậm), đóng băng hoặc ướt mưa (trượt), kéo dài `last` giây. */
  | { kind: "zone"; effect: ZoneEffect; size: [number, number]; every: [number, number]; last: number };

/** Mảng sàn đang bị ngập hoặc đóng băng. `on` = false là mới báo trước, chưa có tác dụng. */
export interface Zone {
  effect: ZoneEffect;
  c0: number;
  r0: number;
  c1: number;
  r1: number;
  t: number;
  on: boolean;
}

export type ThiefState = "none" | "in" | "grab" | "out";

export interface Thief {
  state: ThiefState;
  x: number;
  z: number;
  dir: number;
  path: { x: number; z: number }[];
  loot: Item | null;
  target: number;
  t: number;
  scared: boolean;
}

export type LevelMood = "morning" | "noon" | "sunset" | "night" | "festival";

export type LandId =
  | "saigon"
  | "mientay"
  | "phuquoc"
  | "dalat"
  | "taynguyen"
  | "hoian"
  | "hue"
  | "hanoi"
  | "halong"
  | "taybac";

export interface LevelDef {
  id: string;
  /** Vùng đất chứa màn này. */
  land: LandId;
  name: string;
  tagline: string;
  /** Mẹo ngắn hiện trước khi vào màn. */
  tip: string;
  map: string[];
  time: number;
  recipes: RecipeId[];
  plates: number;
  /** Khoảng giây giữa hai đơn (chơi đơn). Chơi đôi đơn về nhanh hơn. */
  orderEvery: [number, number];
  patience: number;
  maxOrders: number;
  chaos: { pool: ChaosId[]; first: number; every: [number, number] } | null;
  stars: [number, number, number];
  mood: LevelMood;
  /** Ô trống giữa bếp của màn này là nước hay đá, nếu khác với mặc định của vùng đất. */
  gap?: "water" | "rock";
  /** Căn bếp tự biến đổi trong lúc chơi: bàn đổi chỗ, sàn ngập, sàn đóng băng. */
  twist?: Twist;
}

/** Sự kiện một-lần mà mô phỏng phát ra để phần hình và âm phản hồi. */
export type SimEvent =
  | { type: "pickup"; chef: number }
  | { type: "place"; chef: number }
  | { type: "nope"; chef: number; msg?: string }
  | { type: "chop"; station: number; ing: IngId }
  | { type: "chopDone"; station: number; ing: IngId }
  | { type: "wash"; station: number }
  | { type: "washDone"; station: number; rack: number }
  | { type: "addWare"; station: number }
  | { type: "cookDone"; station: number }
  /** Vỉ nướng chín một mặt, cần lật. */
  | { type: "flipWait"; station: number }
  | { type: "flip"; station: number; chef: number }
  /** Bật máy xay. */
  | { type: "wareStart"; station: number }
  /** Nhịp quạt than (bếp phải đứng làm mới chín). */
  | { type: "fan"; station: number }
  | { type: "burn"; station: number }
  | { type: "plateUp"; chef: number }
  | { type: "serve"; x: number; z: number; amount: number; tip: number; combo: number; vip: boolean; recipe: RecipeId }
  | { type: "expire"; recipe: RecipeId; penalty: number }
  | { type: "orderNew"; recipe: RecipeId; vip: boolean }
  | { type: "trash"; station: number }
  | { type: "throw"; chef: number }
  | { type: "catch"; chef: number }
  | { type: "land"; x: number; z: number }
  | { type: "dash"; chef: number }
  | { type: "plateReturn"; station: number }
  | { type: "chaosStart"; id: ChaosId }
  | { type: "chaosEnd"; id: ChaosId }
  /** Mâm xoay sắp đổi chỗ / vừa đổi chỗ. */
  | { type: "spinWarn" }
  | { type: "spin" }
  /** Mảng sàn sắp ngập hoặc đóng băng / bắt đầu có tác dụng / đã rút. */
  | { type: "zoneWarn"; effect: ZoneEffect }
  | { type: "zoneOn"; effect: ZoneEffect }
  | { type: "zoneOff" }
  | { type: "pipeFixed"; station: number; chef: number; bonus: number }
  | { type: "thiefIn" }
  | { type: "thiefGrab"; x: number; z: number }
  | { type: "thiefHit"; x: number; z: number; bonus: number }
  | { type: "thiefEscaped"; withLoot: boolean }
  | { type: "tick"; left: number }
  | { type: "end" };

export interface SimStats {
  served: number;
  failed: number;
  tips: number;
  bestCombo: number;
  thiefScared: number;
  thrown: number;
}
