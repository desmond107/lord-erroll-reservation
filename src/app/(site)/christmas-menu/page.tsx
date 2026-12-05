import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { loadMenu } from "@/lib/pricing";
import { bookableAddOns } from "@/lib/public";
import { kes } from "@/lib/format";
import { Crest } from "@/components/brand";
import { FestiveRule, PineCorner, RibbonBow, Snow } from "@/components/Festive";
import { dietaryLabel, dietaryMark } from "@/lib/site";

export const metadata: Metadata = { title: "The Christmas Menu", description: "The Christmas menu at The Lord Erroll Gourmet Restaurant, Nairobi: festive courses, price per guest and dietary options. Book your table online." };

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export default async function ChristmasMenuPage() {
  const [{ menu, links }, courses, addOns] = await Promise.all([getSettings(), loadMenu(), bookableAddOns()]);
  const live = menu.live && courses.some((c) => c.dishes.length);
  return (
    <div className="xmas-backdrop relative isolate overflow-hidden px-4 py-16 sm:px-6 sm:py-24">
      <Snow seed={11} />
      <article className="xmas-card relative mx-auto max-w-2xl px-6 pt-20 pb-24 text-center sm:px-14 sm:pb-28">
        <PineCorner bauble seed={1} className="xmas-corner xmas-tl" />
        <PineCorner bauble seed={2} className="xmas-corner xmas-tr" />
        <PineCorner seed={3} className="xmas-corner xmas-bl" />
        <PineCorner seed={4} className="xmas-corner xmas-br" />
        <RibbonBow className="xmas-bow" />
        <Crest size={78} className="relative mx-auto" alt="" />
        <p className="eyebrow mt-6">The Lord Erroll</p>
        <h1 className="display xmas-title mt-3 text-[2.6rem] sm:text-[3.4rem]">{menu.title}</h1>
        <FestiveRule className="mt-5" />
        {live ? (
          <>
            {menu.intro && <p className="mt-5 font-serif text-[1.7rem] leading-tight text-gold-ink italic">{menu.intro}</p>}
            {menu.pricePerHeadKes > 0 && <p className="mt-4 text-sm font-semibold tracking-[0.2em] uppercase">{kes(menu.pricePerHeadKes)} per guest</p>}
            <div className="mt-10 space-y-7">
              {courses.filter((c) => c.dishes.length).map((c, i) => (
                <section key={c.id}>
                  {i > 0 && <FestiveRule className="mb-7" />}
                  <h2 className="xmas-course"><span aria-hidden="true">{ROMAN[i] ? `${ROMAN[i]}. ` : ""}</span>{c.name}</h2>
                  {c.dishes.length > 1 && <p className="mt-1 font-serif text-base text-ink-soft italic">A choice of:</p>}
                  <ul className="mx-auto mt-2 max-w-md">
                    {c.dishes.map((d, j) => (
                      <li key={d.id}>
                        {j > 0 && <div className="my-2 font-serif text-lg text-gold-ink italic">Or</div>}
                        <div className="font-serif text-[1.4rem] leading-snug font-semibold italic">
                          {d.name} {d.tags.map((t) => <abbr key={t} title={dietaryLabel(t)} className="tag ml-1 align-middle font-sans not-italic no-underline">{dietaryMark(t)}</abbr>)}
                          {d.supplementKes > 0 && <span className="ml-2 font-sans text-xs font-normal text-ink-soft not-italic">+ {kes(d.supplementKes)}</span>}
                        </div>
                        {d.description && <div className="mt-1 text-sm leading-relaxed text-ink-soft">{d.description}</div>}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <p className="text-xs text-ink-soft">V vegetarian · VG vegan · GF gluten-free · DF dairy-free · N contains nuts · H halal</p>
            </div>
            {addOns.length > 0 && (
              <div className="mt-10 border-t border-line-light pt-8">
                <h2 className="xmas-course">To add</h2>
                <ul className="mx-auto mt-4 max-w-md space-y-2 text-[0.95rem]">{addOns.map((a) => <li key={a.id} className="flex justify-between gap-4 text-left"><span>{a.name}</span><span className="whitespace-nowrap text-ink-soft">{kes(a.priceKes)}{a.unit === "PER_GUEST" ? " pp" : ""}</span></li>)}</ul>
              </div>
            )}
            {menu.note && <p className="mt-8 text-xs leading-relaxed text-ink-soft">{menu.note}</p>}
            <Link href="/book?occasion=christmas" className="btn btn-green mt-10">Book the Christmas menu</Link>
          </>
        ) : (
          <>
            <p className="mt-8 leading-relaxed text-ink-soft">Our Christmas menu is being finalised in the kitchen and will be published here shortly. Tables for the festive season can already be reserved.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/book" className="btn btn-green">Book a table</Link>
              {links.digitalMenuUrl && <a href={links.digitalMenuUrl} className="btn btn-outline" rel="noopener">See our menu</a>}
            </div>
          </>
        )}
      </article>
    </div>
  );
}
