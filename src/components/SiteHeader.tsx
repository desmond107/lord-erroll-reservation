import Link from "next/link";
import { Lockup } from "./brand";
import { LightString } from "./Festive";
import { FESTIVE } from "@/lib/site";

const NAV = [
  { href: "/#occasions", label: "Occasions" },
  { href: "/#offers", label: "Offers" },
  { href: "/christmas-menu", label: "Christmas Menu" },
  { href: "/gift-cards", label: "Gift Cards" },
  { href: "/enquire", label: "Events" },
];

export function SiteHeader() {
  return (
    <header className="on-dark sticky top-0 z-40 border-b border-line-dark">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[4.5rem] sm:px-6">
        <Lockup priority size={40} />
        <nav aria-label="Main" className="hidden items-center gap-7 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-[0.72rem] font-semibold tracking-[0.18em] text-on-dark/85 uppercase transition-colors hover:text-gold-light">{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/book" className="btn btn-gold btn-sm">Book a Table</Link>
          <details className="relative z-10 lg:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center border border-line-dark text-gold-light [&::-webkit-details-marker]:hidden" aria-label="Menu">
              <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M0 1h18M0 7h18M0 13h18" stroke="currentColor" strokeWidth="1.5" /></svg>
            </summary>
            <nav aria-label="Mobile" className="on-dark absolute right-0 mt-3 w-60 border border-line-dark py-2 shadow-2xl">
              {[...NAV, { href: "/find", label: "Find my booking" }].map((n) => (
                <Link key={n.href} href={n.href} className="block px-5 py-3 text-[0.78rem] font-semibold tracking-[0.16em] uppercase hover:bg-white/5">{n.label}</Link>
              ))}
            </nav>
          </details>
        </div>
      </div>
      {FESTIVE && <LightString className="absolute inset-x-0 top-full" />}
    </header>
  );
}
