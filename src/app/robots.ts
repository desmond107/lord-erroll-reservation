import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.APP_URL || "http://localhost:3231").replace(/\/$/, "");
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/booking/", "/enquiry/", "/gift-cards/card/", "/pay/"] }], sitemap: `${base}/sitemap.xml` };
}
