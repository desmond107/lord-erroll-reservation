import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { refundPosition } from "@/lib/bookings";
import { fmtDateLong, fmtDateTime, fmtTime } from "@/lib/dates";
import { kes, plural } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import { BOOKING_STATUS_LABEL, OCCASIONS, occasionName } from "@/lib/site";
import type { AddOnLine, MenuSnapshot } from "@/lib/pricing";
import { PageTitle, Card } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { PaymentBlock } from "@/components/admin/PaymentBlock";
import { SlotSelect } from "@/components/admin/SlotSelect";
import { cancelAction, editDetails, extendHold, manualPayment, rescheduleAction, resendConfirmation, setStatus } from "../actions";

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const user = await requireAdmin("bookings.view");
  const { id } = await params;
  const { done } = await searchParams;
  const b = await prisma.booking.findUnique({ where: { id }, include: { section: { include: { tables: { where: { active: true }, orderBy: { sortOrder: "asc" } } } }, table: true, offer: true, payments: { orderBy: { createdAt: "desc" }, include: { refunds: true } } } });
  if (!b) notFound();
  const [services, sections, settings, log, audits] = await Promise.all([
    prisma.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.section.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    getSettings(),
    prisma.notificationLog.findMany({ where: { ref: b.ref }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.auditLog.findMany({ where: { entity: "Booking", entityId: id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const manage = can(user, "bookings.manage");
  const money = can(user, "payments.refund");
  const m = b.menu as unknown as MenuSnapshot;
  const addOns = b.addOns as unknown as AddOnLine[];
  const paid = b.payments.filter((p) => ["PAID", "PARTIALLY_REFUNDED"].includes(p.status)).reduce((n, p) => n + p.amountKes - p.refundedKes, 0);
  const editable = ["PENDING_PAYMENT", "CONFIRMED"].includes(b.status);
  const pos = refundPosition(b, settings.policy.freeCancelHours);
  const Hidden = () => <input type="hidden" name="id" value={b.id} />;
  const statusBtn = (to: string, label: string, cls = "btn btn-outline btn-sm", confirm?: string) => (
    <ActionForm key={to} action={setStatus} submit={label} buttonClass={cls} confirm={confirm} className="[&>button]:mt-0"><Hidden /><input type="hidden" name="to" value={to} /></ActionForm>
  );
  return (
    <div className="max-w-5xl">
      <PageTitle
        title={b.name}
        sub={<span className="flex flex-wrap items-center gap-2"><span className="font-mono tracking-wider">{b.ref}</span><StatusBadge status={b.status} label={BOOKING_STATUS_LABEL[b.status]} />{b.source === "STAFF" && <span className="text-xs">booked by staff</span>}{b.anonymizedAt && <span className="text-xs">details erased {fmtDateTime(b.anonymizedAt)}</span>}</span>}
        actions={<><a className="btn btn-outline btn-sm" href={`/api/bookings/${b.ref}/pdf`} target="_blank" rel="noopener">Confirmation PDF</a><Link href={`/admin/floor?date=${b.date}`} className="btn btn-outline btn-sm">Floor sheet</Link></>}
      />
      {done && <div role="status" className="notice notice-ok mb-6">{done}</div>}
      {b.status === "PENDING_PAYMENT" && <div className="notice mb-6">Awaiting the deposit of {kes(b.depositKes)}. {b.holdExpiresAt && b.holdExpiresAt > new Date() ? `Table held until ${fmtDateTime(b.holdExpiresAt)}.` : "The hold has run out; the table will be released at the next sweep."}</div>}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card title="Reservation">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-[0.95rem]">
              <dt className="text-ink-soft">When</dt><dd><strong>{fmtDateLong(b.date)}</strong> at <strong>{fmtTime(b.time)}</strong> ({services.find((s) => s.key === b.serviceKey)?.name ?? b.serviceKey})</dd>
              <dt className="text-ink-soft">Party</dt><dd>{plural(b.guests, "guest")} · {occasionName(b.occasion)}{b.offer ? ` · offer: ${b.offer.title}` : ""}</dd>
              <dt className="text-ink-soft">Seating</dt><dd>{b.section?.name ?? "Unassigned (party to be split)"}{b.table ? ` · table ${b.table.name}` : ""}<span className="text-ink-soft"> · asked for {sections.find((s) => s.slug === b.sectionPref)?.name ?? "no preference"}</span></dd>
              <dt className="text-ink-soft">Contact</dt><dd>{b.phone ? <a className="link-gold" href={`tel:+${b.phone}`}>{prettyPhone(b.phone)}</a> : "—"}{b.email ? <> · <a className="link-gold" href={`mailto:${b.email}`}>{b.email}</a></> : null}{b.phone && <> · <a className="link-gold" href={`https://wa.me/${b.phone}`} target="_blank" rel="noopener">WhatsApp</a></>}</dd>
              {b.requests && (<><dt className="text-ink-soft">Requests</dt><dd className="whitespace-pre-line">{b.requests}</dd></>)}
              {b.staffNotes && (<><dt className="text-ink-soft">Staff notes</dt><dd className="whitespace-pre-line">{b.staffNotes}</dd></>)}
              {b.status === "CANCELLED" && (<><dt className="text-ink-soft">Cancelled</dt><dd>{fmtDateTime(b.cancelledAt)} by {b.cancelledBy} · {b.cancelReason}</dd></>)}
              <dt className="text-ink-soft">Booked</dt><dd>{fmtDateTime(b.createdAt)}{b.policyAcceptedAt ? ` · policy ${b.policyVersion} accepted` : ""}</dd>
            </dl>
          </Card>

          <Card title="Menu and dietary notes">
            <p className="text-[0.95rem]">{b.menuMode === "A_LA_CARTE" ? "À la carte" : <><strong>{m.title}</strong> · {kes(m.pricePerHeadKes)} per guest{b.menuMode === "PER_GUEST" ? " · chosen per guest" : " · dishes chosen at the table"}</>}</p>
            {(m.guests ?? []).some((g) => g.choices.length || g.dietary.length || g.allergies) && (
              <table className="tbl mt-3">
                <thead><tr><th>Guest</th><th>Dishes</th><th>Dietary and allergies</th></tr></thead>
                <tbody>{m.guests.filter((g) => g.choices.length || g.dietary.length || g.allergies).map((g) => <tr key={g.label}><td>{g.label}</td><td>{g.choices.map((c) => c.dish).join(" · ") || "—"}</td><td>{[...g.dietary, g.allergies ? `Allergy: ${g.allergies}` : ""].filter(Boolean).join(", ") || "—"}</td></tr>)}</tbody>
              </table>
            )}
            {addOns.length > 0 && <ul className="mt-3 space-y-1 text-sm">{addOns.map((a) => <li key={a.id}>{a.qty} × {a.name} · {kes(a.totalKes)}</li>)}</ul>}
            <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1 border-t border-line-light pt-3 text-[0.95rem]">
              <dt>Estimated total</dt><dd className="text-right">{b.totalKes ? kes(b.totalKes) : "At the table"}</dd>
              <dt>Deposit <span className="text-sm text-ink-soft">({b.depositRule || "none"})</span></dt><dd className="text-right">{kes(b.depositKes)}</dd>
              <dt>Paid</dt><dd className="text-right text-ok">{kes(paid)}</dd>
              {b.totalKes > 0 && (<><dt className="font-semibold">Balance on the day</dt><dd className="text-right font-semibold">{kes(Math.max(0, b.totalKes - paid))}</dd></>)}
            </dl>
          </Card>

          <Card title="Payments">
            {b.payments.length === 0 ? <p className="text-sm text-ink-soft">No payments yet.</p> : <div className="space-y-3">{b.payments.map((p) => <PaymentBlock key={p.id} p={p} canRefund={money} back={`/admin/bookings/${b.id}`} />)}</div>}
            {b.payments.some((p) => ["PAID", "PARTIALLY_REFUNDED"].includes(p.status)) && ["CANCELLED", "NO_SHOW"].includes(b.status) && <p className="hint mt-3">Policy: {pos.refundable ? `cancelled more than ${settings.policy.freeCancelHours} hours ahead, so a full refund is due.` : `inside ${settings.policy.freeCancelHours} hours (or a no-show), so the deposit may be forfeited.`}</p>}
            {money && ["PENDING_PAYMENT", "CONFIRMED", "SEATED"].includes(b.status) && (
              <details className="mt-4 border-t border-line-light pt-3">
                <summary className="link-gold cursor-pointer text-sm">Record a payment taken by hand</summary>
                <ActionForm action={manualPayment} submit="Record payment" buttonClass="btn btn-green btn-sm" className="mt-3">
                  <input type="hidden" name="purpose" value="BOOKING" /><input type="hidden" name="targetId" value={b.id} />
                  <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
                    <label className="field block"><span className="label">Amount (KES)</span><input name="amountKes" inputMode="numeric" required defaultValue={b.status === "PENDING_PAYMENT" ? b.depositKes : ""} className="input" /></label>
                    <label className="field block"><span className="label">How it was paid</span><input name="note" maxLength={120} className="input" placeholder="Cash at reception / bank transfer ref" /></label>
                  </div>
                  <p className="hint">A booking awaiting its deposit is confirmed when you record the payment.</p>
                </ActionForm>
              </details>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {manage && (
            <Card title="Actions">
              <div className="flex flex-wrap gap-2">
                {b.status === "PENDING_PAYMENT" && statusBtn("CONFIRMED", "Confirm without deposit", "btn btn-green btn-sm", "Confirm this booking without a deposit? The guest will be notified.")}
                {b.status === "CONFIRMED" && statusBtn("SEATED", "Seat guests", "btn btn-green btn-sm")}
                {["CONFIRMED", "SEATED"].includes(b.status) && statusBtn("COMPLETED", "Complete")}
                {b.status === "CONFIRMED" && statusBtn("NO_SHOW", "No-show", "btn btn-outline btn-sm", "Mark this booking as a no-show?")}
                {["SEATED", "NO_SHOW", "COMPLETED"].includes(b.status) && statusBtn("CONFIRMED", "Undo: back to confirmed")}
              </div>
              {editable && <ActionForm action={resendConfirmation} submit={b.status === "CONFIRMED" ? "Resend confirmation" : "Resend payment link"} buttonClass="btn btn-outline btn-sm"><Hidden /></ActionForm>}
              {b.status === "PENDING_PAYMENT" && (
                <ActionForm action={extendHold} submit="Extend hold" buttonClass="btn btn-outline btn-sm" className="mt-2">
                  <Hidden /><label className="field mt-3 block"><span className="label">Hold the table for another (hours)</span><input name="hours" type="number" min={1} max={72} defaultValue={24} className="input max-w-[8rem]" /></label>
                </ActionForm>
              )}
            </Card>
          )}

          {manage && editable && (
            <Card title="Reschedule or change party size">
              <ActionForm action={rescheduleAction} submit="Move booking" confirm="Move this booking? Capacity is checked first.">
                <Hidden />
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field block"><span className="label">Date</span><input name="date" type="date" required defaultValue={b.date} className="input" /></label>
                  <div className="field"><label htmlFor="slot">Time</label><SlotSelect services={services} value={`${b.serviceKey}|${b.time}`} /></div>
                  <label className="field block"><span className="label">Guests</span><input name="guests" type="number" min={1} max={500} required defaultValue={b.guests} className="input" /></label>
                  <label className="field block"><span className="label">Section</span><select name="sectionPref" className="input" defaultValue={b.section?.slug ?? "none"}><option value="none">Best fit</option>{sections.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}</select></label>
                </div>
                <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked className="h-4 w-4 accent-[var(--emerald)]" />Tell the guest by email and text</label>
              </ActionForm>
            </Card>
          )}

          {manage && !b.anonymizedAt && (
            <Card title="Guest details, table and notes">
              <ActionForm action={editDetails} submit="Save">
                <Hidden />
                <div className="grid gap-3">
                  <label className="field block"><span className="label">Name</span><input name="name" required defaultValue={b.name} maxLength={80} className="input" /></label>
                  <label className="field block"><span className="label">Phone</span><input name="phone" required defaultValue={prettyPhone(b.phone)} className="input" /></label>
                  <label className="field block"><span className="label">Email</span><input name="email" type="email" defaultValue={b.email} className="input" /></label>
                  <label className="field block"><span className="label">Occasion</span><select name="occasion" defaultValue={b.occasion} className="input">{OCCASIONS.map((o) => <option key={o.slug} value={o.slug}>{o.short}</option>)}</select></label>
                  <label className="field block"><span className="label">Table</span><select name="tableId" defaultValue={b.tableId ?? ""} className="input"><option value="">Not assigned</option>{b.section?.tables.map((t) => <option key={t.id} value={t.id}>{t.name} · seats {t.seats}</option>)}</select></label>
                  <label className="field block"><span className="label">Guest requests</span><textarea name="requests" defaultValue={b.requests} maxLength={1000} className="input" /></label>
                  <label className="field block"><span className="label">Staff notes (not shown to the guest)</span><textarea name="staffNotes" defaultValue={b.staffNotes} maxLength={1000} className="input" /></label>
                </div>
              </ActionForm>
            </Card>
          )}

          {manage && editable && (
            <Card title="Cancel booking">
              <ActionForm action={cancelAction} submit="Cancel booking" buttonClass="btn btn-red btn-sm" confirm="Cancel this booking and release the table?">
                <Hidden />
                <label className="field block"><span className="label">Reason</span><input name="reason" maxLength={300} className="input" placeholder="Guest called to cancel" /></label>
                <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="notify" defaultChecked className="h-4 w-4 accent-[var(--emerald)]" />Tell the guest by email and text</label>
                {paid > 0 && <p className="hint">{pos.refundable ? `More than ${settings.policy.freeCancelHours} hours ahead: the guest will be told a full refund is coming. Issue it under Payments.` : `Inside ${settings.policy.freeCancelHours} hours: the guest will be told the deposit is not refundable.`}</p>}
              </ActionForm>
            </Card>
          )}

          <Card title="Messages sent">
            {log.length === 0 ? <p className="text-sm text-ink-soft">None yet.</p> : <ul className="space-y-1.5 text-sm">{log.map((l) => <li key={l.id} className="flex justify-between gap-3"><span>{l.kind.replace(/_/g, " ")} · {l.channel.toLowerCase()} <span className={l.status === "SENT" ? "text-ok" : l.status === "FAILED" ? "text-bad" : "text-ink-soft"}>({l.status === "SKIPPED" ? "not sent: provider not set up" : l.status.toLowerCase()})</span></span><span className="whitespace-nowrap text-ink-soft">{fmtDateTime(l.createdAt)}</span></li>)}</ul>}
          </Card>
          <Card title="History">
            <ul className="space-y-1.5 text-sm">{audits.map((a) => <li key={a.id} className="flex justify-between gap-3"><span>{a.action.replace("booking.", "").replace(/_/g, " ")} · {a.actorLabel}</span><span className="whitespace-nowrap text-ink-soft">{fmtDateTime(a.createdAt)}</span></li>)}</ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
