import type { Payment, Refund } from "@prisma/client";
import { fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import { PAYMENT_STATUS_LABEL } from "@/lib/site";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { clearAttention, forfeitAction, refundAction } from "@/app/admin/(app)/bookings/actions";

/** One payment with its receipt, history and (for managers) refund and forfeit controls. */
export function PaymentBlock({ p, canRefund, back }: { p: Payment & { refunds: Refund[] }; canRefund: boolean; back: string }) {
  const left = p.amountKes - p.refundedKes;
  const live = ["PAID", "PARTIALLY_REFUNDED"].includes(p.status);
  return (
    <div className={`border p-4 ${p.attention ? "border-warn bg-[#fff9ec]" : "border-line-light"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold">{kes(p.amountKes)} <span className="font-normal text-ink-soft">· {p.method === "MPESA" ? "M-Pesa" : p.method === "PAYSTACK" ? "Paystack" : "Recorded by staff"}</span></div>
        <div className="flex gap-2">{p.forfeitedAt && <StatusBadge status="CANCELLED" label="Forfeited" />}<StatusBadge status={p.status} label={PAYMENT_STATUS_LABEL[p.status]} /></div>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-ink-soft">
        {p.receiptNo && (<><dt>Receipt</dt><dd className="font-mono text-ink">{p.receiptNo}</dd></>)}
        {p.providerTxnId && (<><dt>Transaction</dt><dd className="font-mono text-ink">{p.providerTxnId}</dd></>)}
        {p.phone && (<><dt>Phone</dt><dd>{prettyPhone(p.phone)}</dd></>)}
        {p.payerName && p.method === "MANUAL" && (<><dt>Note</dt><dd>{p.payerName}</dd></>)}
        <dt>Started</dt><dd>{fmtDateTime(p.createdAt)}{p.paidAt ? ` · paid ${fmtDateTime(p.paidAt)}` : ""}</dd>
        {p.failureReason && (<><dt>Reason</dt><dd className="text-bad">{p.failureReason}</dd></>)}
        {p.forfeitedAt && (<><dt>Forfeited</dt><dd>{fmtDateTime(p.forfeitedAt)} · {p.forfeitNote}</dd></>)}
      </dl>
      {p.refunds.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-line-light pt-2 text-sm">{p.refunds.map((r) => <li key={r.id}>Refunded <strong>{kes(r.amountKes)}</strong> · {r.reason} · {r.channel} · {r.byLabel} · {fmtDateTime(r.createdAt)}</li>)}</ul>
      )}
      {p.attention && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-warn/40 pt-3 text-sm font-semibold text-warn">
          <span>Needs attention: {p.attention}</span>
          {canRefund && <ActionForm action={clearAttention} submit="Mark as dealt with" buttonClass="btn btn-outline btn-sm" className="[&>button]:mt-0"><input type="hidden" name="paymentId" value={p.id} /></ActionForm>}
        </div>
      )}
      {canRefund && live && left > 0 && !p.forfeitedAt && (
        <details className="mt-3 border-t border-line-light pt-3">
          <summary className="link-gold cursor-pointer text-sm">Refund or forfeit this payment</summary>
          <div className="mt-3 grid gap-5 lg:grid-cols-2">
            <ActionForm action={refundAction} submit="Issue refund" buttonClass="btn btn-green btn-sm" confirm="Issue this refund? The guest will be notified.">
              <input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="back" value={back} />
              <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
                <label className="field block"><span className="label">Amount (KES)</span><input name="amountKes" inputMode="numeric" defaultValue={left} required className="input" /></label>
                <label className="field block"><span className="label">Reason</span><input name="reason" required minLength={3} maxLength={300} className="input" placeholder="Cancelled more than 48 hours ahead" /></label>
              </div>
              <p className="hint">{p.method === "PAYSTACK" ? "Sent back automatically through Paystack." : p.method === "MPESA" ? "This records the refund and tells the guest. Send the money from the M-Pesa till or business portal." : "This records the refund and tells the guest."} Up to {kes(left)}; enter less for a partial refund.</p>
            </ActionForm>
            <ActionForm action={forfeitAction} submit="Mark as forfeited" buttonClass="btn btn-outline btn-sm" confirm="Mark this deposit as forfeited? It will not be refunded.">
              <input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="back" value={back} />
              <label className="field block"><span className="label">Note</span><input name="note" maxLength={300} className="input" placeholder="Late cancellation / no-show, per policy" /></label>
              <p className="hint">Use when the policy says the deposit is kept.</p>
            </ActionForm>
          </div>
        </details>
      )}
    </div>
  );
}
