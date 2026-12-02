import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { Crest, GoldRule } from "@/components/brand";

export const metadata: Metadata = {
  title: "The Lord Erroll · Book, menus and directions",
  description: "Book a table, see the Christmas menu, send a gift card or find us at 89 Ruaka Road, Nairobi.",
  openGraph: { title: "The Lord Erroll Gourmet Restaurant", description: "Book a table, see the Christmas menu, send a gift card or find us.", images: ["/images/og.jpg"] },
};

/** The link-in-bio page for Instagram and WhatsApp. Light, fast and thumb-sized. */
export default async function LinksPage() {
  const { links, menu } = await getSettings();
  const items: { label: string; sub?: string; href: string; ext?: boolean; primary?: boolean }[] = [
    { label: "Book a Table", sub: "Reserve in a few moments", href: "/book", primary: true },
    { label: "Christmas Menu", sub: menu.live ? "Now booking" : "Coming soon", href: "/christmas-menu" },
    { label: "Large Group Enquiry", sub: "Parties, weddings and corporate events", href: "/enquire" },
    { label: "Gift Cards", sub: "Sent by email or WhatsApp", href: "/gift-cards" },
    ...(links.digitalMenuUrl ? [{ label: "Digital Menu", sub: "Food and drinks", href: links.digitalMenuUrl, ext: true }] : []),
    { label: "WhatsApp Us", href: SITE.whatsappHref, ext: true },
    { label: "Call", sub: SITE.phone, href: SITE.phoneHref, ext: true },
    { label: "Directions", sub: SITE.address, href: SITE.mapsHref, ext: true },
  ];
  return (
    <main id="main" className="on-dark bg-vignette min-h-svh px-5 py-12">
      <div className="mx-auto max-w-md text-center">
        <Crest size={96} priority className="mx-auto" />
        <h1 className="mt-5 font-serif text-[2.2rem] leading-tight">The Lord Erroll</h1>
        <p className="eyebrow mt-1">Gourmet Restaurant · Nairobi</p>
        <GoldRule className="mt-6" />
        <nav aria-label="Quick links" className="mt-8 grid gap-3">
          {items.map((i) => {
            const cls = `flex min-h-[4.25rem] flex-col items-center justify-center border px-5 py-3 transition-colors ${i.primary ? "btn-gold border-[#e9cd80]" : "border-line-dark bg-black/20 hover:bg-white/10"}`;
            const inner = (
              <>
                <span className={`text-[0.82rem] font-bold tracking-[0.2em] uppercase ${i.primary ? "" : "text-gold-light"}`}>{i.label}</span>
                {i.sub && <span className={`mt-0.5 text-xs ${i.primary ? "text-[#3a2c0a]" : "text-on-dark-soft"}`}>{i.sub}</span>}
              </>
            );
            return i.ext ? <a key={i.label} href={i.href} className={cls} rel="noopener">{inner}</a> : <Link key={i.label} href={i.href} className={cls}>{inner}</Link>;
          })}
        </nav>
        <p className="mt-10 text-xs leading-relaxed text-on-dark-soft">{SITE.address}<br /><a href={SITE.websiteHref} className="link-gold" rel="noopener">{SITE.website}</a></p>
      </div>
    </main>
  );
}
