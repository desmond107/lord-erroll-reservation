import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { addDaysStr, fmtDateLong, isDateStr, toInstant, todayStr } from "@/lib/dates";
import { kes } from "@/lib/format";
import { occasionName } from "@/lib/site";
import { PageTitle, Card, Stat } from "@/components/admin/ui";
import { PrintButton } from "@/components/admin/PrintButton";

/** A horizontal bar list. One hue, direct labels: the value is read as text, the bar gives the proportion. */
function Bars({ rows, unit }: { rows: [string, number][]; unit?: string }) {
  const max = Math.max(1, ...rows.map(([, v]) => v));
  if (!rows.length) return <p className="text-sm text-ink-soft">Nothing in this period.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map(([label, v]) => (
        <li key={label} className="grid grid-cols-[9rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate">{label}</span>
          <span className="h-3 bg-cream" aria-hidden="true"><span className="block h-full bg-emerald" style={{ width: `${Math.max(2, (v / max) * 100)}%` }} /></span>
          <span className="min-w-12 text-right font-semibold tabular-nums">{v.toLocaleString()}{unit ?? ""}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  await requireAdmin("reports");
  const q = await searchParams;
  const today = todayStr();
  const from = isDateStr(q.from) ? q.from : addDaysStr(today, -29);
  const to = isDateStr(q.to) ? q.to : today;
  const range = { gte: toInstant(from), lte: toInstant(to, "23:59") };
  const [byStatus, byOccasion, bySection, sections, paid, refunds, forfeits, gift, enquiries] = await Promise.all([
    prisma.booking.groupBy({ by: ["status"], where: { date: { gte: from, lte: to } }, _count: true, _sum: { guests: true } }),
    prisma.booking.groupBy({ by: ["occasion"], where: { date: { gte: from, lte: to }, status: { in: ["CONFIRMED", "SEATED", "COMPLETED", "NO_SHOW"] } }, _count: true, _sum: { guests: true } }),
    prisma.booking.groupBy({ by: ["sectionId"], where: { date: { gte: from, lte: to }, status: { in: ["CONFIRMED", "SEATED", "COMPLETED"] } }, _sum: { guests: true } }),
    prisma.section.findMany(),
    prisma.payment.groupBy({ by: ["purpose"], where: { paidAt: range, status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } }, _sum: { amountKes: true }, _count: true }),
    prisma.refund.aggregate({ where: { createdAt: range }, _sum: { amountKes: true }, _count: true }),
    prisma.payment.aggregate({ where: { forfeitedAt: range }, _sum: { amountKes: true, refundedKes: true }, _count: true }),
    prisma.giftRedemption.aggregate({ where: { createdAt: range }, _sum: { amountKes: true } }),
    prisma.enquiry.groupBy({ by: ["status"], where: { createdAt: range }, _count: true }),
  ]);
  const st = (s: string) => byStatus.find((x) => x.status === s);
  const count = (...s: string[]) => s.reduce((n, k) => n + (st(k)?._count ?? 0), 0);
  const covers = (...s: string[]) => s.reduce((n, k) => n + (st(k)?._sum.guests ?? 0), 0);
  const honoured = count("CONFIRMED", "SEATED", "COMPLETED");
  const noShows = count("NO_SHOW");
  const due = count("SEATED", "COMPLETED", "NO_SHOW");
  const collected = (p: string) => paid.find((x) => x.purpose === p)?._sum.amountKes ?? 0;
  const totalCollected = paid.reduce((n, x) => n + (x._sum.amountKes ?? 0), 0);
  const exp = (type: string) => `/api/admin/export?type=${type}&from=${from}&to=${to}`;
  return (
    <div className="max-w-5xl">
      <PageTitle title="Reports" sub={`${fmtDateLong(from)} to ${fmtDateLong(to)}`} actions={<span className="no-print flex flex-wrap gap-2"><a className="btn btn-outline btn-sm" href={exp("bookings")}>Bookings CSV</a><a className="btn btn-outline btn-sm" href={exp("payments")}>Payments CSV</a><PrintButton label="Print or save as PDF" /></span>} />
      <form method="get" className="no-print mb-6 flex flex-wrap items-end gap-3">
        <label className="field block"><span className="label">From</span><input type="date" name="from" defaultValue={from} className="input" /></label>
        <label className="field block"><span className="label">To</span><input type="date" name="to" defaultValue={to} className="input" /></label>
        <button className="btn btn-green btn-sm">Show</button>
        <a className="btn btn-outline btn-sm" href={`/admin/reports?from=${today.slice(0, 8)}01&to=${today}`}>This month</a>
        <a className="btn btn-outline btn-sm" href={`/admin/reports?from=${today}&to=${addDaysStr(today, 30)}`}>Next 30 days</a>
      </form>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bookings" value={honoured} hint={`${covers("CONFIRMED", "SEATED", "COMPLETED")} covers · by visit date`} />
        <Stat label="Deposits collected" value={kes(collected("BOOKING") + collected("ENQUIRY"))} hint={`Tables ${kes(collected("BOOKING"))} · events ${kes(collected("ENQUIRY"))}`} />
        <Stat label="No-show rate" value={due ? `${Math.round((noShows / due) * 100)}%` : "—"} hint={due ? `${noShows} of ${due} visits that were due` : "No visits due yet in this period"} tone={due && noShows / due > 0.1 ? "warn" : undefined} />
        <Stat label="Cancelled" value={count("CANCELLED")} hint={`${count("EXPIRED")} released unpaid`} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Top occasions (bookings)"><Bars rows={byOccasion.sort((a, b) => b._count - a._count).map((o) => [occasionName(o.occasion), o._count])} /></Card>
        <Card title="Covers by section"><Bars rows={bySection.map((s) => [sections.find((x) => x.id === s.sectionId)?.name ?? "Unassigned", s._sum.guests ?? 0] as [string, number]).sort((a, b) => b[1] - a[1])} /></Card>
        <Card title="Money in and out (by payment date)">
          <table className="tbl">
            <tbody>
              <tr><td>Table deposits</td><td className="text-right tabular-nums">{kes(collected("BOOKING"))}</td></tr>
              <tr><td>Event deposits</td><td className="text-right tabular-nums">{kes(collected("ENQUIRY"))}</td></tr>
              <tr><td>Gift cards sold</td><td className="text-right tabular-nums">{kes(collected("GIFT_CARD"))}</td></tr>
              <tr><td className="font-semibold">Total collected</td><td className="text-right font-semibold tabular-nums">{kes(totalCollected)}</td></tr>
              <tr><td>Refunds issued ({refunds._count})</td><td className="text-right tabular-nums">− {kes(refunds._sum.amountKes ?? 0)}</td></tr>
              <tr><td>Deposits forfeited ({forfeits._count})</td><td className="text-right tabular-nums">{kes((forfeits._sum.amountKes ?? 0) - (forfeits._sum.refundedKes ?? 0))}</td></tr>
              <tr><td>Gift cards redeemed</td><td className="text-right tabular-nums">{kes(gift._sum.amountKes ?? 0)}</td></tr>
            </tbody>
          </table>
        </Card>
        <Card title="Event enquiries received"><Bars rows={enquiries.map((e) => [e.status.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()), e._count])} /></Card>
      </div>
    </div>
  );
}
