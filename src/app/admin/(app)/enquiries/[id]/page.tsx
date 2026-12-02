import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { enquiryUrl } from "@/lib/messages";
import { fmtDateLong, fmtDateTime } from "@/lib/dates";
import { prettyPhone } from "@/lib/phone";
import { ENQUIRY_PIPELINE, ENQUIRY_STATUS_LABEL } from "@/lib/site";
import { PageTitle, Card } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { PaymentBlock } from "@/components/admin/PaymentBlock";
import { manualPayment } from "../../bookings/actions";
import { saveEnquiryNotes, sendQuote, setEnquiryStatus } from "../actions";

export default async function EnquiryDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const user = await requireAdmin("enquiries");
  const { id } = await params;
  const e = await prisma.enquiry.findUnique({ where: { id }, include: { payments: { orderBy: { createdAt: "desc" }, include: { refunds: true } } } });
  if (!e) notFound();
  const log = await prisma.notificationLog.findMany({ where: { ref: e.ref }, orderBy: { createdAt: "desc" }, take: 20 });
  const stage = ENQUIRY_PIPELINE.indexOf(e.status as (typeof ENQUIRY_PIPELINE)[number]);
  const paid = e.payments.some((p) => p.status === "PAID");
  return (
    <div className="max-w-5xl">
      <PageTitle title={`${e.contactName}${e.company ? ` · ${e.company}` : ""}`} sub={<span className="flex items-center gap-2"><span className="font-mono tracking-wider">{e.ref}</span><StatusBadge status={e.status} label={ENQUIRY_STATUS_LABEL[e.status]} /></span>} actions={<><a className="btn btn-outline btn-sm" href={enquiryUrl(e)} target="_blank" rel="noopener">Guest&apos;s status page</a><Link className="btn btn-outline btn-sm" href="/admin/enquiries">Back</Link></>} />
      {done && <div role="status" className="notice notice-ok mb-6">{done}</div>}
      <ol className="mb-6 grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Pipeline">
        {ENQUIRY_PIPELINE.map((s, i) => <li key={s} aria-current={i === stage ? "step" : undefined} className={`border-t-2 pt-2 text-[0.68rem] font-bold tracking-wide uppercase ${e.status === "CANCELLED" ? "border-line-light text-ink-soft/50" : i < stage ? "border-emerald text-emerald" : i === stage ? "border-gold" : "border-line-light text-ink-soft/60"}`}>{ENQUIRY_STATUS_LABEL[s]}</li>)}
      </ol>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          <Card title="The event">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-[0.95rem]">
              <dt className="text-ink-soft">Event</dt><dd>{e.eventType}</dd>
              <dt className="text-ink-soft">Preferred date</dt><dd><strong>{fmtDateLong(e.preferredDate)}</strong>{e.altDate ? ` · alternative ${fmtDateLong(e.altDate)}` : ""}</dd>
              <dt className="text-ink-soft">Guests</dt><dd>{e.guests}</dd>
              <dt className="text-ink-soft">Budget</dt><dd>{e.budget || "Not given"}</dd>
              <dt className="text-ink-soft">Menu</dt><dd>{e.menuPref || "Not given"}</dd>
              <dt className="text-ink-soft">Services</dt><dd>{e.services.join(", ") || "None selected"}</dd>
              <dt className="text-ink-soft">Contact</dt><dd>{e.phone ? <><a className="link-gold" href={`tel:+${e.phone}`}>{prettyPhone(e.phone)}</a> · <a className="link-gold" href={`https://wa.me/${e.phone}`} target="_blank" rel="noopener">WhatsApp</a> · </> : null}{e.email && <a className="link-gold" href={`mailto:${e.email}?subject=${encodeURIComponent(`Your event at The Lord Erroll (${e.ref})`)}`}>{e.email}</a>}</dd>
              {e.notes && (<><dt className="text-ink-soft">Notes</dt><dd className="whitespace-pre-line">{e.notes}</dd></>)}
              <dt className="text-ink-soft">Received</dt><dd>{fmtDateTime(e.createdAt)}</dd>
            </dl>
          </Card>
          <Card title="Quote and deposit">
            {paid ? <p className="text-sm text-ok">The deposit has been paid. The quote is locked.</p> : (
              <ActionForm action={sendQuote} submit={e.quoteSentAt ? "Update and resend quote" : "Send quote to guest"} confirm="Send this quote to the guest by email and text?">
                <input type="hidden" name="id" value={e.id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field block"><span className="label">Quote total (KES)</span><input name="quoteKes" inputMode="numeric" required defaultValue={e.quoteKes ?? ""} className="input" /></label>
                  <label className="field block"><span className="label">Deposit to confirm (KES)</span><input name="depositKes" inputMode="numeric" required defaultValue={e.depositKes ?? ""} className="input" /></label>
                </div>
                <label className="field mt-3 block"><span className="label">What the quote covers (shown to the guest)</span><textarea name="quoteNote" maxLength={2000} defaultValue={e.quoteNote} className="input" placeholder="Three-course Christmas menu for 40, private use of the West Wing, festive drinks package, AV. Valid for 7 days." /></label>
                <p className="hint">The guest receives a link to their status page, where they can pay the deposit by M-Pesa or card. Enter 0 for the deposit to send a quote with no online payment.</p>
              </ActionForm>
            )}
            {e.quoteSentAt && <p className="hint">Last sent {fmtDateTime(e.quoteSentAt)}.</p>}
          </Card>
          <Card title="Payments">
            {e.payments.length === 0 ? <p className="text-sm text-ink-soft">No payments yet.</p> : <div className="space-y-3">{e.payments.map((p) => <PaymentBlock key={p.id} p={p} canRefund={can(user, "payments.refund")} back={`/admin/enquiries/${e.id}`} />)}</div>}
            {!paid && can(user, "payments.refund") && (
              <details className="mt-4 border-t border-line-light pt-3">
                <summary className="link-gold cursor-pointer text-sm">Record a deposit paid by bank transfer or cash</summary>
                <ActionForm action={manualPayment} submit="Record payment" buttonClass="btn btn-green btn-sm" className="mt-3">
                  <input type="hidden" name="purpose" value="ENQUIRY" /><input type="hidden" name="targetId" value={e.id} />
                  <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
                    <label className="field block"><span className="label">Amount (KES)</span><input name="amountKes" inputMode="numeric" required defaultValue={e.depositKes ?? ""} className="input" /></label>
                    <label className="field block"><span className="label">Reference</span><input name="note" maxLength={120} className="input" placeholder="Bank transfer ref" /></label>
                  </div>
                </ActionForm>
              </details>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Move along the pipeline">
            <ActionForm action={setEnquiryStatus} submit="Update status">
              <input type="hidden" name="id" value={e.id} />
              <label className="field block"><span className="label">Status</span><select name="status" defaultValue={e.status} className="input">{Object.entries(ENQUIRY_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked className="h-4 w-4 accent-[var(--emerald)]" />Tell the guest when confirmed, completed or cancelled</label>
            </ActionForm>
          </Card>
          <Card title="Staff notes">
            <ActionForm action={saveEnquiryNotes} submit="Save notes">
              <input type="hidden" name="id" value={e.id} />
              <textarea name="staffNotes" aria-label="Staff notes" defaultValue={e.staffNotes} maxLength={3000} className="input !min-h-40" placeholder="Call log, decisions, who is handling it." />
            </ActionForm>
          </Card>
          <Card title="Messages sent">
            {log.length === 0 ? <p className="text-sm text-ink-soft">None yet.</p> : <ul className="space-y-1.5 text-sm">{log.map((l) => <li key={l.id} className="flex justify-between gap-3"><span>{l.kind.replace(/_/g, " ")} · {l.channel.toLowerCase()} ({l.status === "SKIPPED" ? "not sent" : l.status.toLowerCase()})</span><span className="whitespace-nowrap text-ink-soft">{fmtDateTime(l.createdAt)}</span></li>)}</ul>}
          </Card>
        </div>
      </div>
    </div>
  );
}
