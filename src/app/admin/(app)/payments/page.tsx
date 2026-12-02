import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { PAYMENT_STATUS_LABEL } from "@/lib/site";
import { PageTitle, Empty, Pager } from "@/components/admin/ui";
import { PaymentBlock } from "@/components/admin/PaymentBlock";

const PER = 30;

export default async function Payments({ searchParams }: { searchParams: Promise<{ status?: string; attention?: string; page?: string; done?: string }> }) {
  const user = await requireAdmin("payments.view");
  const q = await searchParams;
  const page = Math.max(1, Number(q.page) || 1);
  const where: Prisma.PaymentWhereInput = q.attention ? { attention: { not: null } } : q.status && q.status in PAYMENT_STATUS_LABEL ? { status: q.status as never } : {};
  const [total, rows, attention] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER, include: { refunds: true, booking: { select: { id: true, ref: true, name: true } }, enquiry: { select: { id: true, ref: true, contactName: true } }, giftCard: { select: { id: true, code: true, purchaserName: true } } } }),
    prisma.payment.count({ where: { attention: { not: null } } }),
  ]);
  const tab = (label: string, href: string, on: boolean) => <Link href={href} className={`btn btn-sm ${on ? "btn-green" : "btn-outline"}`}>{label}</Link>;
  return (
    <div className="max-w-4xl">
      <PageTitle title="Payments" sub="Every deposit and gift card payment, with its receipt. Refunds and forfeits are recorded here." actions={can(user, "reports") ? <a className="btn btn-outline btn-sm" href="/api/admin/export?type=payments">Export CSV</a> : undefined} />
      {q.done && <div role="status" className="notice notice-ok mb-5">{q.done}</div>}
      <nav aria-label="Filter" className="mb-5 flex flex-wrap gap-2">
        {tab("All", "/admin/payments", !q.status && !q.attention)}
        {tab(`Needs attention (${attention})`, "/admin/payments?attention=1", !!q.attention)}
        {Object.entries(PAYMENT_STATUS_LABEL).map(([k, v]) => <span key={k}>{tab(v, `/admin/payments?status=${k}`, q.status === k)}</span>)}
      </nav>
      {rows.length === 0 ? <Empty>{q.attention ? "Nothing needs attention." : "No payments here."}</Empty> : (
        <div className="space-y-3">
          {rows.map((p) => (
            <div key={p.id} className="bg-white">
              <div className="border border-b-0 border-line-light px-4 pt-3 text-sm">
                {p.booking ? <>Table deposit · <Link className="link-gold" href={`/admin/bookings/${p.booking.id}`}>{p.booking.ref} · {p.booking.name}</Link></> : p.enquiry ? <>Event deposit · <Link className="link-gold" href={`/admin/enquiries/${p.enquiry.id}`}>{p.enquiry.ref} · {p.enquiry.contactName}</Link></> : p.giftCard ? <>Gift card · <Link className="link-gold" href={`/admin/gift-cards/${p.giftCard.id}`}>{p.giftCard.code} · {p.giftCard.purchaserName}</Link></> : "Payment"}
                <span className="sr-only"> {kes(p.amountKes)} on {fmtDateTime(p.createdAt)}</span>
              </div>
              <PaymentBlock p={p} canRefund={can(user, "payments.refund")} back="/admin/payments" />
            </div>
          ))}
        </div>
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} href={(n) => `/admin/payments?${new URLSearchParams({ ...(q.status ? { status: q.status } : {}), ...(q.attention ? { attention: "1" } : {}), page: String(n) })}`} />
    </div>
  );
}
