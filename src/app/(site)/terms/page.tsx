import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { kes } from "@/lib/format";

export const metadata: Metadata = { title: "Booking terms and cancellation policy", description: "Deposits, cancellations, refunds and gift card terms for reservations at The Lord Erroll Gourmet Restaurant." };

export default async function Terms() {
  const s = await getSettings();
  return (
    <article className="prose-le mx-auto max-w-2xl px-5 py-14 sm:py-20">
      <p className="eyebrow">The small print, kept short</p>
      <h1 className="display mt-3 mb-8 text-[2.5rem] text-emerald">Booking terms</h1>
      <h2>Reservations and deposits</h2>
      <p>Tables for up to {s.booking.onlineMaxGuests} guests can be reserved online. When a deposit is required, we hold your table for {s.booking.holdMinutes} minutes while you pay. Your booking is confirmed only once the payment has been received; if it is not, the table is released and nothing is charged.</p>
      <p>The deposit is deducted from your bill on the day. Prices shown when you book are estimates for the menu and extras you chose; drinks and anything ordered at the table are settled at the restaurant.</p>
      <h2>Cancellations and refunds</h2>
      <ul>{s.policy.text.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
      <p>To cancel, use the link in your confirmation or call us on <a href={SITE.phoneHref}>{SITE.phone}</a>. To change the date, time or number of guests, please contact us and we will do our best to move your booking, with your deposit carried over.</p>
      <h2>Seating, menus and dietary needs</h2>
      <p>Seating preferences are honoured wherever we can, but cannot be guaranteed. Dishes may change with the market. Please tell us about allergies when you book; our kitchen handles nuts, gluten, dairy and shellfish, so we cannot promise that any dish is completely free of traces.</p>
      <h2>Large groups and events</h2>
      <p>Quotes for events are valid for the period stated on them. An event date is secured once the deposit on the quote has been paid; the balance and final numbers are agreed with our events team.</p>
      <h2>Gift cards</h2>
      <p>Gift cards can be bought from {kes(s.giftCards.minKes)} to {kes(s.giftCards.maxKes)}{s.giftCards.validMonths > 0 ? ` and are valid for ${s.giftCards.validMonths} months from purchase` : ""}. They can be used across more than one visit, are redeemable at the restaurant only, and cannot be exchanged for cash. Treat the code like cash: whoever presents it can spend it.</p>
      <h2>Contact</h2>
      <p>{SITE.name}, {SITE.address}. <a href={SITE.phoneHref}>{SITE.phone}</a> · <a href={`mailto:${SITE.email}`}>{SITE.email}</a></p>
    </article>
  );
}
