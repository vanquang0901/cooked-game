import { Baloo_2 } from "next/font/google";

/** Font tròn, vui, có đủ dấu tiếng Việt. Chỉ áp dụng trong phạm vi game. */
export const gameFont = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "700", "800"],
  display: "swap",
});
