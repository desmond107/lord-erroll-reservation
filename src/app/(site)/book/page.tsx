import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { loadFloor } from "@/lib/availability";
import { loadMenu } from "@/lib/pricing";
import { bookableAddOns } from "@/lib/public";
import { OCCASIONS } from "@/lib/site";
import { BookingWizard } from "./BookingWizard";

export const metadata: Metadata = {
  title: "Book a Table",
  description: "Reserve your table at The Lord Erroll in a few steps: choose your occasion, date, seating and Christmas menu, then secure it with an M-Pesa deposit.",
};

export default async function BookPage({ searchParams }: { searchParams: Promise<{ occasion?: string; offer?: string }> }) {
  const q = await searchParams;
  const [settings, floor, courses, addOns, offer] = await Promise.all([getSettings(), loadFloor(), loadMenu(), bookableAddOns(), q.offer ? prisma.offer.findFirst({ where: { id: q.offer, active: true }, select: { id: true, title: true, occasion: true } }) : null]);
  const occasion = OCCASIONS.find((o) => o.slug === (q.occasion || offer?.occasion))?.slug ?? null;
  return (
    <div className="bg-ivory min-h-[80vh]">
      <BookingWizard
        initialOccasion={occasion}
        offer={offer ? { id: offer.id, title: offer.title } : null}
        menu={{ ...settings.menu, live: settings.menu.live && courses.some((c) => c.dishes.length > 0) }}
        deposit={settings.deposit}
        booking={{ onlineMaxGuests: settings.booking.onlineMaxGuests, holdMinutes: settings.booking.holdMinutes }}
        policy={settings.policy}
        digitalMenuUrl={settings.links.digitalMenuUrl}
        sections={floor.map((s) => ({ slug: s.slug, name: s.name, blurb: s.blurb }))}
        courses={courses.map((c) => ({ id: c.id, name: c.name, note: c.note, dishes: c.dishes.map((d) => ({ id: d.id, name: d.name, description: d.description, tags: d.tags, supplementKes: d.supplementKes })) }))}
        addOns={addOns.map((a) => ({ id: a.id, name: a.name, description: a.description, kind: a.kind, unit: a.unit, priceKes: a.priceKes }))}
      />
    </div>
  );
}
