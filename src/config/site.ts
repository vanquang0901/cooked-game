function resolveSiteUrl() {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin;
  // Vercel tự cung cấp domain production, kể cả lúc build bản preview.
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return "http://localhost:3000";
}

/** Thông tin dùng cho SEO. Chỉ import ở server vì SITE_URL không có trên client. */
export const siteConfig = {
  name: "Cooking Chaos",
  title: "Cooking Chaos – Bếp Náo Loạn, game nấu ăn vỉa hè",
  description:
    "Thái, nấu và giao món Việt trước khi khách nổi cáu. Chơi một mình hoặc hai người chung máy, và coi chừng con gấu mèo chuyên chôm đồ.",
  locale: "vi_VN",
  url: resolveSiteUrl(),
};
