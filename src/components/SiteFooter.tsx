import Link from "next/link";
import { SITE } from "@/lib/site";
import { getSettings } from "@/lib/settings";
import { Crest } from "./brand";
import { MapEmbed } from "./MapEmbed";

export async function SiteFooter() {
  const { hours, links } = await getSettings();
  const social = [["Instagram", links.instagram], ["Facebook", links.facebook], ["TikTok", links.tiktok]].filter(([, u]) => u) as [string, string][];
  return (
    <footer className="on-dark bg-vignette" id="visit">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr_1.3fr]">
          <div>
            <Crest size={72} alt="" />
            <div className="mt-4 font-serif text-[1.9rem] leading-tight">The Lord Erroll</div>
            <div className="eyebrow mt-1">Gourmet Restaurant</div>
            <address className="mt-6 space-y-2 text-[0.95rem] leading-relaxed text-on-dark/85 not-italic">
              <div>{SITE.address}</div>
              <div><a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a></div>
              <div><a className="link-gold" href={`mailto:${SITE.email}`}>{SITE.email}</a></div>
              <div><a className="link-gold" href={SITE.websiteHref} rel="noopener">{SITE.website}</a></div>
            </address>
            <div className="mt-6 flex flex-wrap gap-2">
              <a href={SITE.whatsappHref} className="btn btn-outline btn-sm" rel="noopener">WhatsApp us</a>
              <a href={SITE.mapsHref} className="btn btn-outline btn-sm" rel="noopener">Directions</a>
            </div>
          </div>
          <div>
            <h2 className="eyebrow">Opening hours</h2>
            <ul className="mt-4 space-y-1.5 text-[0.95rem] text-on-dark/85">{hours.map((h) => <li key={h}>{h}</li>)}</ul>
            <h2 className="eyebrow mt-8">Reservations</h2>
            <ul className="mt-4 space-y-2 text-[0.95rem]">
              <li><Link className="link-gold" href="/book">Book a table</Link></li>
              <li><Link className="link-gold" href="/enquire">Large groups and events</Link></li>
              <li><Link className="link-gold" href="/gift-cards">Gift cards</Link></li>
              <li><Link className="link-gold" href="/find">Find my booking</Link></li>
            </ul>
            {social.length > 0 && (
              <>
                <h2 className="eyebrow mt-8">Follow</h2>
                <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[0.95rem]">{social.map(([n, u]) => <li key={n}><a className="link-gold" href={u} rel="noopener">{n}</a></li>)}</ul>
              </>
            )}
          </div>
          <div>
            <h2 className="eyebrow">Find us</h2>
            <MapEmbed />
          </div>
        </div>
        <div className="hairline mt-14" />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-on-dark-soft">
          <span>© {new Date().getFullYear()} {SITE.name}</span>
          <span className="flex gap-5">
            <Link href="/terms" className="hover:text-gold-light">Booking terms</Link>
            <Link href="/privacy" className="hover:text-gold-light">Privacy</Link>
            <Link href="/admin" className="hover:text-gold-light">Staff</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
