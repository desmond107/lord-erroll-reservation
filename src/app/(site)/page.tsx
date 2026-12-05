import Image from "next/image";
import Link from "next/link";
import { FESTIVE, OCCASIONS, SITE } from "@/lib/site";
import { HollyMark, PineCorner, RibbonBow, Snow } from "@/components/Festive";
import { getSettings } from "@/lib/settings";
import { galleryPhotos, liveOffers } from "@/lib/public";
import { loadFloor } from "@/lib/availability";
import { fmtDateShort } from "@/lib/dates";
import { kes } from "@/lib/format";
import { Crest, GoldRule, SectionHead } from "@/components/brand";
import { Reveal } from "@/components/motion";
import { Gallery } from "@/components/Gallery";

export default async function Home() {
  const [settings, offers, photos, floor] = await Promise.all([getSettings(), liveOffers(), galleryPhotos(), loadFloor()]);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: SITE.name,
    url: process.env.APP_URL,
    telephone: "+254721920820",
    email: SITE.email,
    address: { "@type": "PostalAddress", streetAddress: "89 Ruaka Road", addressLocality: "Nairobi", addressCountry: "KE" },
    acceptsReservations: "True",
    image: `${process.env.APP_URL || ""}/images/og.jpg`,
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* ── Hero ── */}
      <section className="on-dark relative isolate overflow-hidden" aria-labelledby="hero-title">
        <Image src="/images/hero.jpg" alt="The lantern-lit verandah at The Lord Erroll, tables laid for dinner" fill priority sizes="100vw" quality={70} className="-z-20 object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#06170f]/85 via-[#06170f]/60 to-[#06170f]/90" />
        {FESTIVE && (
          <>
            <div className="fx-glow absolute inset-0 -z-10" aria-hidden="true" />
            <Snow />
            <PineCorner bauble seed={5} className="fx-corner fx-tl w-[clamp(8.5rem,27vw,20rem)]" />
            <PineCorner bauble seed={6} className="fx-corner fx-tr w-[clamp(8.5rem,27vw,20rem)]" />
          </>
        )}
        <div className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-3xl flex-col items-center justify-center px-5 py-20 text-center">
          <Crest size={92} priority className="fade-rise" alt="" />
          <p className="eyebrow fade-rise mt-7" style={{ animationDelay: "120ms" }}>Celebrate with us · Nairobi</p>
          <h1 id="hero-title" className="display fade-rise mt-5 text-[2.7rem] sm:text-[4.2rem]" style={{ animationDelay: "220ms" }}>
            Celebrate the Season at <span className="italic text-gold-light">The Lord Erroll</span>
          </h1>
          <p className="fade-rise mt-6 max-w-xl text-[1.05rem] leading-relaxed text-on-dark/90" style={{ animationDelay: "340ms" }}>
            Long lunches on the verandah, candlelit dinners and a table set just for your party. Reserve yours in a few moments.
          </p>
          <div className="fade-rise mt-9 flex w-full flex-col gap-3 sm:w-auto sm:flex-row" style={{ animationDelay: "460ms" }}>
            <Link href="/book" className="btn btn-gold">Book a Table</Link>
            <Link href="/enquire" className="btn btn-outline">Enquire for a Large Group</Link>
          </div>
          <p className="fade-rise mt-8 text-sm text-on-dark-soft" style={{ animationDelay: "560ms" }}>
            {SITE.address} · <a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a>
          </p>
        </div>
      </section>

      {/* ── Occasions ── */}
      <section id="occasions" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="occasions-title">
        <SectionHead id="occasions-title" eyebrow="Your occasion" title="What are we celebrating?" intro="Choose your occasion and we will take you straight to a table." />
        <ul className="mx-auto mt-14 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OCCASIONS.map((o, i) => (
            <Reveal as="li" key={o.slug} delay={(i % 3) * 90} className={i === 0 ? "sm:col-span-2 lg:col-span-1" : ""}>
              <Link href={o.slug === "corporate" || o.slug === "wedding" ? `/enquire?type=${o.slug}` : `/book?occasion=${o.slug}`} className="zoom-img on-dark group relative isolate flex h-64 items-end overflow-hidden sm:h-72">
                <Image src={o.image} alt="" fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" quality={60} className="-z-20 object-cover" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#06170f] via-[#06170f]/60 to-[#06170f]/10" />
                <div className="p-6">
                  <h3 className="font-serif text-[1.7rem] leading-tight">{o.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-on-dark/85">{o.line}</p>
                  <span className="mt-4 inline-block text-[0.68rem] font-bold tracking-[0.2em] text-gold-light uppercase">{o.slug === "corporate" || o.slug === "wedding" ? "Enquire" : "Book"} <span aria-hidden="true" className="inline-block transition-transform duration-500 group-hover:translate-x-1">→</span></span>
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      </section>

      {/* ── Offers ── */}
      <section id="offers" className="bg-ivory scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="offers-title">
        <SectionHead id="offers-title" eyebrow="Our offers" title="The festive season, served" intro={offers.length ? "This season's offers. Each can be booked online in a few steps." : undefined} />
        {offers.length === 0 ? (
          <p className="mx-auto mt-10 max-w-xl text-center text-ink-soft">Our festive offers will be announced here shortly. In the meantime, every table can be booked online.</p>
        ) : (
          <ul className="mx-auto mt-14 grid max-w-6xl gap-6 md:grid-cols-2 lg:grid-cols-3">
            {offers.map((o, i) => (
              <Reveal as="li" key={o.id} delay={(i % 3) * 90} className="card flex flex-col">
                {o.imageUrl && (
                  <div className="relative h-48 overflow-hidden"><Image src={o.imageUrl} alt="" fill sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" quality={60} className="object-cover" /></div>
                )}
                <div className="flex flex-1 flex-col p-7">
                  {o.priceLabel && <div className="eyebrow">{o.priceLabel}</div>}
                  <h3 className="mt-2 font-serif text-[1.75rem] leading-tight text-emerald">{o.title}</h3>
                  <p className="mt-3 flex-1 text-[0.95rem] leading-relaxed text-ink-soft">{o.summary}</p>
                  {(o.validFrom || o.validTo) && <p className="mt-4 text-xs text-ink-soft">{o.validFrom && o.validTo ? `${fmtDateShort(o.validFrom)} to ${fmtDateShort(o.validTo)}` : o.validTo ? `Until ${fmtDateShort(o.validTo)}` : `From ${fmtDateShort(o.validFrom!)}`}</p>}
                  <Link href={`/book?offer=${o.id}${o.occasion ? `&occasion=${o.occasion}` : ""}`} className="btn btn-green mt-6">Book this offer</Link>
                </div>
              </Reveal>
            ))}
          </ul>
        )}
        {settings.menu.live && (
          <Reveal className="on-dark gold-frame relative isolate mx-auto mt-16 flex max-w-6xl flex-col items-center gap-6 px-6 pt-16 pb-10 md:py-10 text-center md:flex-row md:justify-between md:px-12 md:text-left">
            {FESTIVE && (
              <>
                <PineCorner seed={7} className="fx-corner fx-tl fx-out w-[clamp(4.5rem,10vw,7rem)]" />
                <PineCorner seed={8} className="fx-corner fx-tr fx-out w-[clamp(4.5rem,10vw,7rem)]" />
                <RibbonBow className="fx-bow w-28" />
              </>
            )}
            <div>
              <div className="eyebrow">Now booking</div>
              <h3 className="mt-2 font-serif text-[2rem] leading-tight">{settings.menu.title}</h3>
              <p className="mt-2 text-on-dark/85">{settings.menu.pricePerHeadKes > 0 ? `${kes(settings.menu.pricePerHeadKes)} per guest. ` : ""}Choose your courses when you book.</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/christmas-menu" className="btn btn-outline">See the menu</Link>
              <Link href="/book?occasion=christmas" className="btn btn-gold">Book Christmas</Link>
            </div>
          </Reveal>
        )}
      </section>

      {/* ── Gallery ── */}
      {photos.length > 0 && (
        <section id="gallery" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="gallery-title">
          <SectionHead id="gallery-title" eyebrow="The house" title="Verandah, garden, dining rooms and the Highlander Bar" />
          <Gallery photos={photos.map((p) => ({ id: p.id, url: p.url, alt: p.alt, area: p.area }))} />
        </section>
      )}

      {/* ── Seating areas ── */}
      <section id="seating" className="on-dark bg-vignette scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="seating-title">
        <SectionHead id="seating-title" eyebrow="Where you will sit" title="Four rooms, each with its own character" intro="Tell us where you would like to be when you book. We will do our best to seat you there." />
        <ol className="mx-auto mt-14 grid max-w-6xl gap-px bg-[var(--line-dark)] sm:grid-cols-2 lg:grid-cols-4">
          {floor.map((s, i) => (
            <Reveal as="li" key={s.id} delay={i * 90} className="on-dark flex flex-col">
              {s.photoUrl && <div className="relative h-40"><Image src={s.photoUrl} alt="" fill sizes="(min-width:1024px) 25vw, 50vw" quality={60} className="object-cover" /></div>}
              <div className="flex-1 p-7">
                <div className="font-serif text-[2.4rem] leading-none text-gold/70" aria-hidden="true">{String(i + 1).padStart(2, "0")}</div>
                <h3 className="mt-4 font-serif text-[1.6rem]">{s.name}</h3>
                <p className="mt-3 text-sm leading-relaxed text-on-dark/80">{s.blurb}</p>
              </div>
            </Reveal>
          ))}
        </ol>
        <div className="mt-12 text-center"><Link href="/book" className="btn btn-gold">Choose your table</Link></div>
      </section>

      {/* ── Gift cards ── */}
      <section id="gift-cards" className="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="gift-title">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
          <Reveal>
            <div className="on-dark bg-vignette gold-frame relative mx-auto flex aspect-[1.6/1] w-full max-w-md flex-col justify-between p-7 shadow-2xl">
              {FESTIVE && <RibbonBow className="fx-bow w-24" />}
              <div className="flex items-start justify-between">
                <Crest size={54} alt="" />
                <div className="eyebrow">Gift card</div>
              </div>
              <div>
                <div className="font-serif text-[2rem] leading-none">The Lord Erroll</div>
                <div className="mt-3 flex items-end justify-between">
                  <span className="font-mono text-xs tracking-[0.2em] text-on-dark-soft">LE-XXXX-XXXX-XXXX</span>
                  <span className="font-serif text-2xl text-gold-light">{kes(settings.giftCards.presets[1] ?? 5000)}</span>
                </div>
              </div>
            </div>
          </Reveal>
          <Reveal delay={120} className="text-center lg:text-left">
            <div className="eyebrow">Gift cards</div>
            <h2 id="gift-title" className="display mt-4 text-[2.2rem] sm:text-[2.9rem]">Give them an afternoon they will remember</h2>
            <GoldRule className="mt-6 lg:!justify-start" />
            <p className="mt-6 leading-relaxed text-ink-soft">A Lord Erroll gift card arrives by email or WhatsApp within moments, with a personal note from you. It can be spent across more than one visit.</p>
            <Link href="/gift-cards" className="btn btn-green mt-8">Send a gift card</Link>
          </Reveal>
        </div>
      </section>

      {/* ── Closing call ── */}
      <section className="bg-ivory relative isolate overflow-hidden px-4 py-20 text-center sm:px-6 sm:py-24" aria-labelledby="cta-title">
        {FESTIVE && (
          <>
            <PineCorner seed={9} className="fx-corner fx-bl w-[clamp(6rem,20vw,15rem)]" />
            <PineCorner seed={10} className="fx-corner fx-br w-[clamp(6rem,20vw,15rem)]" />
            <HollyMark className="mx-auto mb-5 h-7 w-16" />
          </>
        )}
        <h2 id="cta-title" className="display mx-auto max-w-2xl text-[2.1rem] sm:text-[2.7rem]">Your table is waiting</h2>
        <p className="mx-auto mt-4 max-w-lg text-ink-soft">Parties of up to {settings.booking.onlineMaxGuests} can book online. For larger groups, weddings and corporate events, our events team will look after you.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/book" className="btn btn-green">Book a Table</Link>
          <Link href="/enquire" className="btn btn-outline">Large Group Enquiry</Link>
        </div>
      </section>
    </>
  );
}
