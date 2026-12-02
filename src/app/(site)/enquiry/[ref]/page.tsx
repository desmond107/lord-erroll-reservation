import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { availableMethods } from "@/lib/payments/core";
import { simulateEnabled } from "@/lib/payments/mpesa";
import { ENQUIRY_PIPELINE, ENQUIRY_STATUS_LABEL, SITE } from "@/lib/site";
import { fmtDateLong, fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { Crest, GoldRule } from "@/components/brand";
import { PayPanel } from "@/components/PayPanel";

export const metadata: Metadata = { title: "Your event enquiry", robots: { index: false, follow: false } };

const WHAT: Record<string, string> = {
  NEW: "We have your enquiry. Our events team will be in touch within one working day.",
  CONTACTED: "Our events team is working on your plans and will send a quote shortly.",
  QUOTE_SENT: "Your quote is ready. Pay the deposit below to secure your date.",
  DEPOSIT_PAID: "We have your deposit. Our events team will confirm the final details with you.",
  CONFIRMED: "Your event is confirmed. We look forward to hosting you.",
  COMPLETED: "Thank you for celebrating with us.",
  CANCELLED: "This enquiry has been closed. If that is a surprise, please call us.",
};

export default async function EnquiryStatus({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ t?: string; new?: string }> }) {
  const { ref } = await params;
  const { t = "", new: isNew } = await searchParams;
  const e = await prisma.enquiry.findUnique({ where: { ref: ref.toUpperCase() }, include: { payments: { orderBy: { createdAt: "desc" } } } });
  if (!e || !t || e.token !== t) notFound();
  const stage = ENQUIRY_PIPELINE.indexOf(e.status as (typeof ENQUIRY_PIPELINE)[number]);
  const paid = e.payments.filter((p) => ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status));
  const pending = e.payments.find((p) => p.status === "PENDING" && p.method === "MPESA");
  const lastFailed = !pending && e.payments[0]?.status === "FAILED" ? e.payments[0].failureReason : null;
  const canPay = e.status === "QUOTE_SENT" && !!e.depositKes && paid.length === 0;
  return (
    <div className="bg-ivory min-h-[80vh] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <Crest size={64} className="mx-auto" alt="" />
          <p className="eyebrow mt-5">{isNew ? "Enquiry received" : "Your event enquiry"}</p>
          <h1 className="display mt-3 text-[2.1rem] text-emerald sm:text-[2.7rem]">{isNew ? "Thank you. We will be in touch." : e.eventType}</h1>
          <GoldRule className="mt-5" />
          <p className="mt-5 text-ink-soft">Reference <strong className="font-mono tracking-wider text-ink">{e.ref}</strong>. Keep this page: it always shows where your enquiry stands.</p>
        </div>

        <div className="card mt-8 p-6">
          <h2 className="eyebrow">Status</h2>
          {e.status === "CANCELLED" ? (
            <p className="mt-3 font-serif text-2xl text-bad">Cancelled</p>
          ) : (
            <ol className="mt-4 grid gap-2 sm:grid-cols-6">
              {ENQUIRY_PIPELINE.map((st, i) => (
                <li key={st} aria-current={i === stage ? "step" : undefined} className={`border-t-2 pt-2 text-[0.72rem] font-semibold tracking-wide uppercase ${i < stage ? "border-emerald text-emerald" : i === stage ? "border-gold text-ink" : "border-line-light text-ink-soft/60"}`}>
                  {ENQUIRY_STATUS_LABEL[st]}{i < stage && <span className="sr-only"> (done)</span>}{i === stage && <span className="sr-only"> (current)</span>}
                </li>
              ))}
            </ol>
          )}
          <p className="mt-5 leading-relaxed">{WHAT[e.status]}</p>
        </div>

        {(e.quoteKes || e.quoteNote) && e.status !== "NEW" && e.status !== "CONTACTED" && (
          <div className="on-dark gold-frame mt-6 p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3"><span className="eyebrow">Your quote</span>{e.quoteKes ? <span className="font-serif text-[2.2rem] leading-none text-gold-light">{kes(e.quoteKes)}</span> : null}</div>
            {e.quoteNote && <p className="mt-3 leading-relaxed whitespace-pre-line text-on-dark/90">{e.quoteNote}</p>}
            {e.depositKes ? <p className="mt-4 border-t border-line-dark pt-4 text-[0.95rem]">Deposit to secure the date: <strong>{kes(e.depositKes)}</strong>{paid.length ? " · paid, thank you" : ""}</p> : null}
            {e.quoteSentAt && <p className="mt-2 text-xs text-on-dark-soft">Sent {fmtDateTime(e.quoteSentAt)}</p>}
          </div>
        )}

        {canPay && (
          <div className="mt-6">
            <PayPanel purpose="ENQUIRY" payRef={e.ref} token={e.token} amountKes={e.depositKes!} defaultPhone={e.phone} methods={availableMethods()} pending={pending ? { id: pending.id, phone: pending.phone, simulated: simulateEnabled() && !!pending.providerRef?.startsWith("SIM-") } : null} lastFailure={lastFailed} paidLabel="Deposit received. Thank you." />
          </div>
        )}

        <div className="card mt-6 p-6">
          <h2 className="font-serif text-2xl text-emerald">What you told us</h2>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-[0.95rem]">
            <dt className="text-ink-soft">Contact</dt><dd>{e.contactName}{e.company ? `, ${e.company}` : ""}</dd>
            <dt className="text-ink-soft">Event</dt><dd>{e.eventType}</dd>
            <dt className="text-ink-soft">Preferred date</dt><dd>{fmtDateLong(e.preferredDate)}{e.altDate ? ` (or ${fmtDateLong(e.altDate)})` : ""}</dd>
            <dt className="text-ink-soft">Guests</dt><dd>{e.guests}</dd>
            {e.budget && (<><dt className="text-ink-soft">Budget</dt><dd>{e.budget}</dd></>)}
            {e.menuPref && (<><dt className="text-ink-soft">Menu</dt><dd>{e.menuPref}</dd></>)}
            {e.services.length > 0 && (<><dt className="text-ink-soft">Services</dt><dd>{e.services.join(", ")}</dd></>)}
            {e.notes && (<><dt className="text-ink-soft">Notes</dt><dd className="whitespace-pre-line">{e.notes}</dd></>)}
            {paid.map((p) => (<div key={p.id} className="contents"><dt className="text-ink-soft">Receipt</dt><dd>{p.receiptNo} · {kes(p.amountKes)}{p.refundedKes ? ` · refunded ${kes(p.refundedKes)}` : ""}</dd></div>))}
          </dl>
        </div>
        <p className="mt-8 text-center text-sm text-ink-soft">Questions? Call <a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a> or email <a className="link-gold" href={`mailto:${SITE.email}?subject=${encodeURIComponent(`Event enquiry ${e.ref}`)}`}>{SITE.email}</a>.</p>
      </div>
    </div>
  );
}
