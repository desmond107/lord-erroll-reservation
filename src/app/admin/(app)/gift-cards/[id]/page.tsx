import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import { PageTitle, Card } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { PaymentBlock } from "@/components/admin/PaymentBlock";
import { redeem, resendCard, voidCard } from "../actions";

export default async function GiftCardDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const { done } = await searchParams;
  const user = await requireAdmin("giftcards.redeem");
  const { id } = await params;
  const g = await prisma.giftCard.findUnique({ where: { id }, include: { redemptions: { orderBy: { createdAt: "desc" } }, payments: { orderBy: { createdAt: "desc" }, include: { refunds: true } } } });
  if (!g) notFound();
  const manage = can(user, "giftcards.manage");
  const expired = !!g.expiresAt && g.expiresAt < new Date();
  return (
    <div className="max-w-4xl">
      <PageTitle title="Gift card" sub={<span className="flex items-center gap-2"><span className="font-mono tracking-wider">{g.code}</span><StatusBadge status={expired && g.status === "ACTIVE" ? "EXPIRED" : g.status} /></span>} actions={<Link className="btn btn-outline btn-sm" href="/admin/gift-cards">Back</Link>} />
      {done && <div role="status" className="notice notice-ok mb-6">{done}</div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="text-[0.65rem] font-bold tracking-[0.16em] text-ink-soft uppercase">Balance</div>
          <div className="mt-1 font-serif text-[3rem] leading-none text-emerald">{kes(g.balanceKes)}</div>
          <div className="mt-1 text-sm text-ink-soft">of {kes(g.amountKes)}{g.expiresAt ? ` · valid until ${fmtDateTime(g.expiresAt)}` : ""}</div>
          {g.status === "ACTIVE" && !expired ? (
            <ActionForm action={redeem} submit="Redeem" className="mt-5 border-t border-line-light pt-4" confirm="Take this amount off the card?">
              <input type="hidden" name="id" value={g.id} />
              <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
                <label className="field block"><span className="label">Amount (KES)</span><input name="amountKes" inputMode="numeric" required className="input" /></label>
                <label className="field block"><span className="label">Bill or table</span><input name="note" maxLength={200} className="input" placeholder="Bill 1042, table W3" /></label>
              </div>
            </ActionForm>
          ) : <p className="mt-4 text-sm text-ink-soft">{g.status === "PENDING_PAYMENT" ? "Not paid for yet, so it cannot be used." : expired ? "This card has expired." : g.status === "REDEEMED" ? "Fully used." : "Cancelled."}</p>}
        </Card>
        <Card title="Details">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5 text-[0.95rem]">
            <dt className="text-ink-soft">For</dt><dd>{g.recipientName}{manage ? ` · ${g.recipientEmail || prettyPhone(g.recipientPhone)}` : ""}</dd>
            <dt className="text-ink-soft">From</dt><dd>{g.purchaserName}{manage ? ` · ${prettyPhone(g.purchaserPhone)} · ${g.purchaserEmail}` : ""}</dd>
            {g.message && (<><dt className="text-ink-soft">Message</dt><dd className="italic">“{g.message}”</dd></>)}
            <dt className="text-ink-soft">Sold</dt><dd>{fmtDateTime(g.createdAt)}</dd>
            <dt className="text-ink-soft">Delivered</dt><dd>{g.deliveredAt ? `${fmtDateTime(g.deliveredAt)} by ${g.deliverVia === "EMAIL" ? "email" : "WhatsApp"}` : "Not yet"}</dd>
          </dl>
          {manage && g.status === "ACTIVE" && (
            <div className="mt-4 flex flex-wrap gap-4 border-t border-line-light pt-2">
              <ActionForm action={resendCard} submit="Send again" buttonClass="btn btn-outline btn-sm"><input type="hidden" name="id" value={g.id} /></ActionForm>
              <ActionForm action={voidCard} submit="Cancel card" buttonClass="btn btn-red btn-sm" confirm="Cancel this card? It can no longer be used."><input type="hidden" name="id" value={g.id} /><input type="hidden" name="reason" value="Cancelled by staff" /></ActionForm>
            </div>
          )}
        </Card>
        <Card title="Redemptions">
          {g.redemptions.length === 0 ? <p className="text-sm text-ink-soft">Not used yet.</p> : <ul className="space-y-2 text-sm">{g.redemptions.map((r) => <li key={r.id} className="flex justify-between gap-3"><span><strong>{kes(r.amountKes)}</strong>{r.note ? ` · ${r.note}` : ""} · {r.byLabel}</span><span className="whitespace-nowrap text-ink-soft">{fmtDateTime(r.createdAt)}</span></li>)}</ul>}
        </Card>
        {can(user, "payments.view") && (
          <Card title="Payment">{g.payments.length === 0 ? <p className="text-sm text-ink-soft">None.</p> : <div className="space-y-3">{g.payments.map((p) => <PaymentBlock key={p.id} p={p} canRefund={can(user, "payments.refund")} back={`/admin/gift-cards/${g.id}`} />)}</div>}</Card>
        )}
      </div>
    </div>
  );
}
