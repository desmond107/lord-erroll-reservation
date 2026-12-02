import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { addDaysStr, fmtDateLong, fmtTime, isDateStr, todayStr, fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { BOOKING_STATUS_LABEL, occasionName } from "@/lib/site";
import type { AddOnLine, MenuSnapshot } from "@/lib/pricing";
import { PageTitle, Empty } from "@/components/admin/ui";
import { PrintButton } from "@/components/admin/PrintButton";
import { Crest } from "@/components/brand";

/** The host's daily floor sheet: one printable page per service, grouped by section. */
export default async function FloorSheet({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  await requireAdmin("bookings.view");
  const q = await searchParams;
  const date = isDateStr(q.date) ? q.date : todayStr();
  const [services, sections, bookings, special] = await Promise.all([
    prisma.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.section.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.booking.findMany({ where: { date, status: { in: ["CONFIRMED", "SEATED", "COMPLETED", "PENDING_PAYMENT"] } }, orderBy: [{ time: "asc" }, { name: "asc" }], include: { table: true, payments: { where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } }, select: { amountKes: true, refundedKes: true } } } }),
    prisma.specialDate.findUnique({ where: { date } }),
  ]);
  const groups = [...sections.map((s) => ({ id: s.id as string | null, name: s.name })), { id: null, name: "Unassigned" }];
  return (
    <div className="max-w-6xl">
      <div className="no-print">
        <PageTitle title="Floor sheet" sub="Print this for the host stand at the start of each service." actions={<PrintButton />} />
        <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
          <label className="field block"><span className="label">Date</span><input type="date" name="date" defaultValue={date} className="input" /></label>
          <button className="btn btn-green btn-sm">Show</button>
          <Link className="btn btn-outline btn-sm" href={`/admin/floor?date=${addDaysStr(date, -1)}`}>← Day before</Link>
          <Link className="btn btn-outline btn-sm" href={`/admin/floor?date=${todayStr()}`}>Today</Link>
          <Link className="btn btn-outline btn-sm" href={`/admin/floor?date=${addDaysStr(date, 1)}`}>Day after →</Link>
        </form>
      </div>
      <div className="mb-4 flex items-center justify-between border-b-2 border-emerald pb-3">
        <div className="flex items-center gap-3"><Crest size={40} alt="" /><div><div className="font-serif text-2xl leading-tight text-emerald">The Lord Erroll · Floor sheet</div><div className="text-sm font-semibold">{fmtDateLong(date)}{special ? ` · ${special.label}` : ""}</div></div></div>
        <div className="text-right text-xs text-ink-soft">{bookings.length} bookings · {bookings.reduce((n, b) => n + b.guests, 0)} covers<br />Printed {fmtDateTime(new Date())}</div>
      </div>
      {bookings.length === 0 && <Empty>No bookings on this date.</Empty>}
      {services.map((svc, si) => {
        const rows = bookings.filter((b) => b.serviceKey === svc.key);
        if (!rows.length) return null;
        return (
          <section key={svc.key} className={si > 0 ? "print-break mt-8" : ""}>
            <h2 className="mb-2 font-serif text-2xl text-emerald">{svc.name} <span className="font-sans text-sm text-ink-soft">· {rows.length} bookings · {rows.reduce((n, b) => n + b.guests, 0)} covers</span></h2>
            {groups.map((g) => {
              const list = rows.filter((b) => b.sectionId === g.id);
              if (!list.length) return null;
              return (
                <div key={g.name} className="mb-5">
                  <h3 className="bg-cream px-3 py-1.5 text-[0.7rem] font-bold tracking-[0.14em] uppercase">{g.name} · {list.reduce((n, b) => n + b.guests, 0)} covers</h3>
                  <table className="tbl">
                    <thead><tr><th className="w-16">Time</th><th className="w-16">Table</th><th>Guest</th><th className="w-12">Pax</th><th>Menu selections</th><th>Dietary, allergies and requests</th><th className="w-24">Deposit</th><th className="w-14">In</th></tr></thead>
                    <tbody>
                      {list.map((b) => {
                        const m = b.menu as unknown as MenuSnapshot;
                        const addOns = b.addOns as unknown as AddOnLine[];
                        const counts = new Map<string, number>();
                        for (const gu of m.guests ?? []) for (const c of gu.choices) counts.set(c.dish, (counts.get(c.dish) ?? 0) + 1);
                        const diet = (m.guests ?? []).filter((gu) => gu.dietary.length || gu.allergies);
                        const paid = b.payments.reduce((n, p) => n + p.amountKes - p.refundedKes, 0);
                        return (
                          <tr key={b.id}>
                            <td className="font-semibold whitespace-nowrap">{fmtTime(b.time)}</td>
                            <td className="font-semibold">{b.table?.name ?? "____"}</td>
                            <td><Link href={`/admin/bookings/${b.id}`} className="font-semibold">{b.name}</Link><div className="text-xs text-ink-soft">{b.ref} · {occasionName(b.occasion)}{b.status !== "CONFIRMED" ? ` · ${BOOKING_STATUS_LABEL[b.status]}` : ""}</div></td>
                            <td className="text-lg font-semibold">{b.guests}</td>
                            <td className="text-sm">
                              {b.menuMode === "A_LA_CARTE" ? "À la carte" : <strong>{m.title}</strong>}
                              {counts.size > 0 && <div className="text-xs">{[...counts].map(([d, n]) => `${n}× ${d}`).join(", ")}</div>}
                              {addOns.length > 0 && <div className="text-xs text-ink-soft">+ {addOns.map((a) => `${a.qty}× ${a.name}`).join(", ")}</div>}
                            </td>
                            <td className="text-sm">
                              {diet.map((gu) => <div key={gu.label}><strong>{gu.label}:</strong> {[...gu.dietary, gu.allergies ? `ALLERGY: ${gu.allergies}` : ""].filter(Boolean).join(", ")}</div>)}
                              {b.requests && <div>{b.requests}</div>}
                              {b.staffNotes && <div className="text-ink-soft italic">Staff: {b.staffNotes}</div>}
                              {!diet.length && !b.requests && !b.staffNotes && "—"}
                            </td>
                            <td className="text-sm whitespace-nowrap">{paid ? kes(paid) : b.depositKes ? "Unpaid" : "—"}</td>
                            <td><span className="inline-block h-5 w-5 border border-ink" aria-hidden="true" /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
