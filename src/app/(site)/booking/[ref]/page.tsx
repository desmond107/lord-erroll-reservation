import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bookingForGuest, refundPosition } from "@/lib/bookings";
import { availableMethods } from "@/lib/payments/core";
import { simulateEnabled } from "@/lib/payments/mpesa";
import { getSettings } from "@/lib/settings";
import { BOOKING_STATUS_LABEL, BOOKING_STEPS, SITE, occasionName } from "@/lib/site";
import { fmtDateLong, fmtTime } from "@/lib/dates";
import { kes, plural } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import type { AddOnLine, MenuSnapshot } from "@/lib/pricing";
import { LogoFull, GoldRule, StatusBadge } from "@/components/brand";
import { Stepper } from "@/components/Stepper";
import { PayPanel } from "@/components/PayPanel";
import { CancelBooking } from "./CancelBooking";

export const metadata: Metadata = { title: "Your booking", robots: { index: false, follow: false } };

export default async function BookingPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ t?: string }> }) {
  const { ref } = await params;
  const { t = "" } = await searchParams;
  const b = await bookingForGuest(ref, t);
  if (!b) notFound();
  const settings = await getSettings();
  const menu = b.menu as unknown as MenuSnapshot;
  const addOns = b.addOns as unknown as AddOnLine[];
  const paid = b.payments.filter((p) => ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status));
  const paidKes = paid.reduce((n, p) => n + p.amountKes - p.refundedKes, 0);
  const holdLive = b.status === "PENDING_PAYMENT" && !!b.holdExpiresAt && b.holdExpiresAt > new Date();
  const released = b.status === "EXPIRED" || (b.status === "PENDING_PAYMENT" && !holdLive);
  const confirmed = ["CONFIRMED", "SEATED", "COMPLETED"].includes(b.status);
  const pending = b.payments.find((p) => p.status === "PENDING" && p.method === "MPESA");
  const lastFailed = !pending && b.payments[0]?.status === "FAILED" ? b.payments[0].failureReason : null;
  const pos = refundPosition(b, settings.policy.freeCancelHours);
  const q = `?t=${encodeURIComponent(b.token)}`;
  const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${occasionName(b.occasion)} at The Lord Erroll`)}&dates=${stamp(b.startsAt)}/${stamp(new Date(b.startsAt.getTime() + 2.5 * 3600 * 1000))}&location=${encodeURIComponent(`${SITE.name}, ${SITE.address}`)}&details=${encodeURIComponent(`Table for ${b.guests}. Booking reference ${b.ref}.`)}`;

  const summary = (
    <div className="card p-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-[0.95rem]">
        <dt className="text-ink-soft">Reference</dt><dd className="font-mono font-semibold tracking-wider">{b.ref}</dd>
        <dt className="text-ink-soft">When</dt><dd><strong>{fmtDateLong(b.date)}</strong> at <strong>{fmtTime(b.time)}</strong></dd>
        <dt className="text-ink-soft">Party</dt><dd>{plural(b.guests, "guest")} · {occasionName(b.occasion)}</dd>
        <dt className="text-ink-soft">Seating</dt><dd>{b.section?.name ?? "To be arranged by our host"}{b.sectionPref !== "none" || !b.section ? "" : " (chosen for you)"}</dd>
        <dt className="text-ink-soft">Name</dt><dd>{b.name}<br /><span className="text-ink-soft">{prettyPhone(b.phone)} · {b.email}</span></dd>
        <dt className="text-ink-soft">Menu</dt>
        <dd>
          {b.menuMode === "A_LA_CARTE" ? "À la carte, ordered at the table" : `${menu.title} · ${kes(menu.pricePerHeadKes)} per guest`}
          {menu.guests?.some((g) => g.choices.length || g.dietary.length || g.allergies) && (
            <ul className="mt-2 space-y-1 text-sm text-ink-soft">
              {menu.guests.map((g) => (g.choices.length || g.dietary.length || g.allergies ? <li key={g.label}><strong className="text-ink">{g.label}:</strong> {[...g.choices.map((c) => c.dish), ...g.dietary, g.allergies ? `Allergies: ${g.allergies}` : ""].filter(Boolean).join(" · ")}</li> : null))}
            </ul>
          )}
        </dd>
        {addOns.length > 0 && (<><dt className="text-ink-soft">Extras</dt><dd>{addOns.map((a) => <div key={a.id}>{a.name} × {a.qty} · {kes(a.totalKes)}</div>)}</dd></>)}
        {b.requests && (<><dt className="text-ink-soft">Requests</dt><dd>{b.requests}</dd></>)}
      </dl>
      <div className="hairline my-5" />
      <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-[0.95rem]">
        {b.totalKes > 0 && (<><dt>Estimated total</dt><dd className="text-right">{kes(b.totalKes)}</dd></>)}
        <dt>Deposit <span className="text-sm text-ink-soft">({b.depositRule})</span></dt><dd className="text-right">{kes(b.depositKes)}</dd>
        {paid.map((p) => (
          <div key={p.id} className="col-span-2 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
            <span>Receipt {p.receiptNo} · {p.method === "MPESA" ? `M-Pesa ${p.providerTxnId ?? ""}` : p.method === "PAYSTACK" ? "Paystack" : "Paid at the restaurant"}{p.refundedKes > 0 ? ` · refunded ${kes(p.refundedKes)}` : ""}</span>
            <StatusBadge status={p.status} label={p.status === "PAID" ? "Paid" : p.status === "REFUNDED" ? "Refunded" : "Part refunded"} />
          </div>
        ))}
        {confirmed && b.totalKes > 0 && (<><dt className="font-semibold">Balance due at the restaurant</dt><dd className="text-right font-semibold">{kes(Math.max(0, b.totalKes - paidKes))}</dd></>)}
      </dl>
    </div>
  );

  return (
    <div className="bg-ivory min-h-[80vh]">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        {(holdLive || confirmed) && <Stepper steps={BOOKING_STEPS} current={confirmed ? 6 : 5} done={confirmed} />}

        {confirmed && (
          <div className="mt-8 text-center">
            <LogoFull width={150} priority className="mx-auto" />
            <p className="eyebrow mt-6">{b.status === "CONFIRMED" ? "Booking confirmed" : BOOKING_STATUS_LABEL[b.status]}</p>
            <h1 className="display mt-3 text-[2.2rem] text-emerald sm:text-[2.8rem]">{b.status === "COMPLETED" ? "Thank you for joining us" : "We look forward to welcoming you"}</h1>
            <GoldRule className="mt-5" />
            <p className="mt-5 text-ink-soft">Your reference is <strong className="font-mono tracking-wider text-ink">{b.ref}</strong>. We have sent a confirmation to {b.email} and to your phone.</p>
            {b.status === "CONFIRMED" && (
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
                <a className="btn btn-green" href={`/api/bookings/${b.ref}/ics${q}`}>Add to calendar</a>
                <a className="btn btn-outline" href={gcal} target="_blank" rel="noopener">Google Calendar<span className="sr-only"> (opens in a new tab)</span></a>
                <a className="btn btn-outline" href={`/api/bookings/${b.ref}/pdf${q}`} target="_blank" rel="noopener">Download PDF<span className="sr-only"> (opens in a new tab)</span></a>
              </div>
            )}
          </div>
        )}

        {holdLive && (
          <div className="mt-8">
            <h1 className="display text-[2rem] text-emerald sm:text-[2.5rem]">Pay your deposit to confirm</h1>
            <p className="mt-3 text-ink-soft">We are holding your table, {b.name.split(" ")[0]}. Your booking is confirmed the moment your payment goes through.</p>
            <div className="mt-6">
              <PayPanel purpose="BOOKING" payRef={b.ref} token={b.token} amountKes={b.depositKes} defaultPhone={b.phone} methods={availableMethods()} holdExpiresAt={b.holdExpiresAt!.toISOString()} pending={pending ? { id: pending.id, phone: pending.phone, simulated: simulateEnabled() && !!pending.providerRef?.startsWith("SIM-") } : null} lastFailure={lastFailed} paidLabel="Payment received. Your table is confirmed." />
            </div>
          </div>
        )}

        {released && (
          <div className="mt-4 text-center">
            <h1 className="display text-[2rem] text-emerald sm:text-[2.5rem]">{paid.length ? "We have your payment" : "This table hold has ended"}</h1>
            <p className="mx-auto mt-4 max-w-xl text-ink-soft">{paid.length ? `Your payment arrived after the hold on the table had ended. Our team has been alerted and will call you on ${prettyPhone(b.phone)} to confirm your table or refund you in full.` : "We did not receive the deposit in time, so the table has been released. Nothing has been charged. You are welcome to book again."}</p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row"><Link href="/book" className="btn btn-green">Book again</Link><a href={SITE.phoneHref} className="btn btn-outline">Call {SITE.phone}</a></div>
          </div>
        )}

        {(b.status === "CANCELLED" || b.status === "NO_SHOW") && (
          <div className="mt-4 text-center">
            <h1 className="display text-[2rem] text-emerald sm:text-[2.5rem]">{b.status === "CANCELLED" ? "This booking has been cancelled" : "We missed you"}</h1>
            <p className="mx-auto mt-4 max-w-xl text-ink-soft">{b.status === "CANCELLED" ? (paid.some((p) => p.refundedKes > 0) ? "Your refund has been issued to your original payment method." : paid.length ? (paid.some((p) => p.forfeitedAt) ? "Under our cancellation policy the deposit was not refundable." : "If a refund is due under our policy, it will be returned to your original payment method within 7 working days.") : "No payment was taken.") : "This reservation was marked as a no-show. If that is a mistake, please call us."}</p>
            <div className="mt-6"><Link href="/book" className="btn btn-green">Book a table</Link></div>
          </div>
        )}

        <div className="mt-8">{summary}</div>

        {(b.status === "CONFIRMED" || holdLive) && (
          <div className="mt-8 grid gap-6">
            <div className="card p-6">
              <h2 className="font-serif text-2xl text-emerald">Need to change something?</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">To change your date, time or party size, call or WhatsApp us and we will move your booking and your deposit with it.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a className="btn btn-outline btn-sm" href={SITE.phoneHref}>Call us</a>
                <a className="btn btn-outline btn-sm" href={`${SITE.whatsappHref}?text=${encodeURIComponent(`Hello, I would like to change my booking ${b.ref}.`)}`} rel="noopener">WhatsApp us</a>
              </div>
              <CancelBooking bookingRef={b.ref} token={b.token} hasDeposit={paid.length > 0} refundable={pos.refundable} freeCancelHours={settings.policy.freeCancelHours} />
            </div>
            <details className="card">
              <summary className="cursor-pointer px-6 py-4 font-serif text-xl text-emerald">Cancellation and refund policy</summary>
              <ul className="list-disc space-y-2 border-t border-line-light px-6 py-5 pl-11 text-sm leading-relaxed text-ink-soft">{settings.policy.text.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
            </details>
          </div>
        )}

        <p className="mt-10 text-center text-sm text-ink-soft">{SITE.name} · {SITE.address} · <a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a></p>
      </div>
    </div>
  );
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
