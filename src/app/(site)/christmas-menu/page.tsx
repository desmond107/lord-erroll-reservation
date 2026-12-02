import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { loadMenu } from "@/lib/pricing";
import { bookableAddOns } from "@/lib/public";
import { kes } from "@/lib/format";
import { Crest, GoldRule } from "@/components/brand";
import { MenuList } from "@/components/MenuList";

export const metadata: Metadata = { title: "The Christmas Menu", description: "The Christmas menu at The Lord Erroll Gourmet Restaurant, Nairobi: festive courses, price per guest and dietary options. Book your table online." };

export default async function ChristmasMenuPage() {
  const [{ menu, links }, courses, addOns] = await Promise.all([getSettings(), loadMenu(), bookableAddOns()]);
  const live = menu.live && courses.some((c) => c.dishes.length);
  return (
    <div className="bg-ivory px-4 py-12 sm:px-6 sm:py-16">
      <article className="gold-frame mx-auto max-w-2xl bg-paper px-6 py-12 text-center sm:px-14">
        <Crest size={70} className="mx-auto" alt="" />
        <p className="eyebrow mt-6">The Lord Erroll</p>
        <h1 className="display mt-3 text-[2.5rem] text-emerald sm:text-[3.2rem]">{menu.title}</h1>
        <GoldRule className="mt-6" />
        {live ? (
          <>
            {menu.intro && <p className="mt-6 font-serif text-xl text-ink-soft italic">{menu.intro}</p>}
            {menu.pricePerHeadKes > 0 && <p className="mt-4 text-sm font-semibold tracking-[0.2em] uppercase">{kes(menu.pricePerHeadKes)} per guest</p>}
            <div className="mt-10 text-center [&_ul]:mx-auto [&_ul]:max-w-md"><MenuList courses={courses} /></div>
            {addOns.length > 0 && (
              <div className="mt-10 border-t border-line-light pt-8">
                <h2 className="eyebrow">To add</h2>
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
