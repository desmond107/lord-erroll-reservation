import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { SITE } from "@/lib/site";
import "./globals.css";

// The fonts are served from this site (latin subsets, variable weight), so pages make no
// third-party requests and a build never depends on Google being reachable.
const cormorant = localFont({
  src: [
    { path: "../assets/webfonts/CormorantGaramond-latin.woff2", weight: "400 600", style: "normal" },
    { path: "../assets/webfonts/CormorantGaramond-Italic-latin.woff2", weight: "400 600", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
  fallback: ["Georgia", "serif"],
});
const manrope = localFont({ src: "../assets/webfonts/Manrope-latin.woff2", weight: "400 700", variable: "--font-manrope", display: "swap", fallback: ["system-ui", "sans-serif"] });

const description = "Reserve your table at The Lord Erroll Gourmet Restaurant, 89 Ruaka Road, Nairobi. Christmas lunch and dinner, office parties, weddings, family gatherings and private dining, with deposits by M-Pesa.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3231"),
  title: { default: "Celebrate the Season at The Lord Erroll · Reservations", template: `%s · ${SITE.shortName}` },
  description,
  openGraph: { type: "website", siteName: SITE.name, title: "Celebrate the Season at The Lord Erroll", description, locale: "en_KE", images: [{ url: "/images/og.jpg", width: 1200, height: 630, alt: "The verandah at The Lord Erroll, set for dinner" }] },
  twitter: { card: "summary_large_image", title: "Celebrate the Season at The Lord Erroll", description, images: ["/images/og.jpg"] },
  icons: { icon: "/brand/crest-240.png", apple: "/brand/crest-240.png" },
  formatDetection: { telephone: true },
};

export const viewport: Viewport = { themeColor: "#0a2618", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading the request makes every page render per-request, so Next can stamp the
  // middleware's CSP nonce onto its scripts.
  await headers();
  return (
    <html lang="en-KE" className={`${cormorant.variable} ${manrope.variable}`}>
      <body>
        <a href="#main" className="skip-link">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
