import type { Metadata } from "next";
import { ROUTES } from "@/config/routes";
import { siteConfig } from "@/config/site";
import CookingChaos from "@/features/cooking-chaos/CookingChaos";

export const metadata: Metadata = {
  alternates: { canonical: ROUTES.home },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "VideoGame",
  name: siteConfig.name,
  description: siteConfig.description,
  url: siteConfig.url,
  inLanguage: "vi",
};

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <h1 className="sr-only">{siteConfig.title}</h1>
      <p className="sr-only">{siteConfig.description}</p>
      <CookingChaos />
    </main>
  );
}
