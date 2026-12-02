import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { availableMethods } from "@/lib/payments/core";
import { simulateEnabled } from "@/lib/payments/mpesa";
import { SITE } from "@/lib/site";
import { fmtDateLong, fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { GoldRule } from "@/components/brand";
import { GiftCardFace } from "@/components/GiftCardFace";
import { PayPanel } from "@/components/PayPanel";

export const metadata: Metadata = { title: "Gift card", robots: { index: false, follow: false } };

export default async function GiftCardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const g = await prisma.giftCard.findUnique({ where: { token }, include: { payments: { orderBy: { createdAt: "desc" } }, redemptions: { orderBy: { createdAt: "desc" } } } });
  if (!g) notFound();
  const pending = g.payments.find((p) => p.status === "PENDING" && p.method === "MPESA");
  const lastFailed = !pending && g.payments[0]?.status === "FAILED" ? g.payments[0].failureReason : null;
  const unpaid = g.status === "PENDING_PAYMENT";
  return (
    <div className="bg-ivory min-h-[80vh] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <div className="text-center">
          <p className="eyebrow">{unpaid ? "Almost there" : "A gift from The Lord Erroll"}</p>
          <h1 className="display mt-3 text-[2.1rem] text-emerald sm:text-[2.7rem]">{unpaid ? "Pay to send your gift card" : `For ${g.recipientName}`}</h1>
          <GoldRule className="mt-5" />
        </div>
        <GiftCardFace amountKes={g.amountKes} code={unpaid ? undefined : g.code} to={g.recipientName} from={g.purchaserName} className="mx-auto mt-8" />
        {unpaid ? (
          <div className="mt-8">
            <p className="mb-5 text-center text-ink-soft">As soon as your payment goes through we will send the card to {g.recipientName} by {g.deliverVia === "EMAIL" ? "email" : "WhatsApp"}, and a copy to you.</p>
            <PayPanel purpose="GIFT_CARD" payRef="GIFT" token={g.token} amountKes={g.amountKes} defaultPhone={g.purchaserPhone} methods={availableMethods()} pending={pending ? { id: pending.id, phone: pending.phone, simulated: simulateEnabled() && !!pending.providerRef?.startsWith("SIM-") } : null} lastFailure={lastFailed} paidLabel="Payment received. Your gift card is on its way." />
          </div>
        ) : (
          <>
            {g.message && <blockquote className="mx-auto mt-8 max-w-md text-center font-serif text-[1.5rem] leading-snug text-emerald italic">“{g.message}”<footer className="mt-2 font-sans text-sm text-ink-soft not-italic">{g.purchaserName}</footer></blockquote>}
            <div className="card mt-8 p-6">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-[0.95rem]">
                <dt className="text-ink-soft">Code</dt><dd className="font-mono font-semibold tracking-wider">{g.code}</dd>
                <dt className="text-ink-soft">Balance</dt><dd><strong>{kes(g.balanceKes)}</strong> of {kes(g.amountKes)}{g.status === "REDEEMED" ? " · fully used" : g.status === "VOID" ? " · cancelled" : ""}</dd>
                {g.expiresAt && (<><dt className="text-ink-soft">Valid until</dt><dd>{fmtDateLong(g.expiresAt.toISOString().slice(0, 10))}</dd></>)}
              </dl>
              {g.redemptions.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-line-light pt-4 text-sm text-ink-soft">{g.redemptions.map((r) => <li key={r.id}>{fmtDateTime(r.createdAt)} · {kes(r.amountKes)} used</li>)}</ul>
              )}
              <p className="mt-5 text-sm leading-relaxed text-ink-soft">To use it, show this page or quote the code when you settle your bill at {SITE.name}, {SITE.address}.</p>
            </div>
            <div className="no-print mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/book" className="btn btn-green">Book a table</Link>
              <a className="btn btn-outline" href={`https://wa.me/?text=${encodeURIComponent(`A gift for you from The Lord Erroll: ${process.env.APP_URL || ""}/gift-cards/card/${g.token}`)}`} rel="noopener">Share on WhatsApp</a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
