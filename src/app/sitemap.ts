import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.APP_URL || "http://localhost:3231").replace(/\/$/, "");
  return [["", 1], ["/book", 0.9], ["/christmas-menu", 0.8], ["/enquire", 0.8], ["/gift-cards", 0.7], ["/links", 0.5], ["/find", 0.3], ["/terms", 0.2], ["/privacy", 0.2]].map(([p, priority]) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: priority as number }));
}
