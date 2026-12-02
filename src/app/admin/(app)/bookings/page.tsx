import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { bookingWhere, type BookingFilters } from "@/lib/admin-queries";
import { addMonths, dayOfWeek, daysInMonth, fmtDateShort, fmtMonth, fmtTime, todayStr } from "@/lib/dates";
import { kes } from "@/lib/format";
import { BOOKING_STATUS_LABEL, OCCASIONS, occasionName } from "@/lib/site";
import { PageTitle, Card, Empty, Pager } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";

const PER = 40;

export default async function Bookings({ searchParams }: { searchParams: Promise<BookingFilters & { view?: string; month?: string; page?: string }> }) {
  await requireAdmin("bookings.view");
  const q = await searchParams;
  const view = q.view === "calendar" ? "calendar" : "list";
  const sections = await prisma.section.findMany({ orderBy: { sortOrder: "asc" } });
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...q, ...patch })) if (v) p.set(k, v);
    return `?${p.toString()}`;
  };
  const filterForm = (
    <form className="no-print mb-5 grid gap-3 border border-line-light bg-white p-4 sm:grid-cols-2 lg:grid-cols-6" method="get">
      <input type="hidden" name="view" value={view} />
      {view === "list" && (<>
        <label className="field block"><span className="label">From</span><input type="date" name="from" defaultValue={q.from ?? ""} className="input" /></label>
        <label className="field block"><span className="label">To</span><input type="date" name="to" defaultValue={q.to ?? ""} className="input" /></label>
      </>)}
      {view === "calendar" && <input type="hidden" name="month" value={q.month ?? ""} />}
      <label className="field block"><span className="label">Section</span><select name="section" defaultValue={q.section ?? ""} className="input"><option value="">All</option>{sections.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}<option value="none">Unassigned</option></select></label>
      <label className="field block"><span className="label">Status</span><select name="status" defaultValue={q.status ?? ""} className="input"><option value="">All</option><option value="active">Active (pending, confirmed, seated)</option>{Object.entries(BOOKING_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="field block"><span className="label">Occasion</span><select name="occasion" defaultValue={q.occasion ?? ""} className="input"><option value="">All</option>{OCCASIONS.map((o) => <option key={o.slug} value={o.slug}>{o.short}</option>)}</select></label>
      {view === "list" && <label className="field block"><span className="label">Search</span><input name="q" defaultValue={q.q ?? ""} placeholder="Name, phone, ref" className="input" /></label>}
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6"><button className="btn btn-green btn-sm">Apply</button><Link href={`/admin/bookings?view=${view}`} className="btn btn-outline btn-sm">Clear</Link></div>
    </form>
  );
  const tabs = (
    <div className="no-print mb-4 flex gap-2" role="tablist" aria-label="View">
      <Link role="tab" aria-selected={view === "list"} href={qs({ view: "list", page: undefined })} className={`btn btn-sm ${view === "list" ? "btn-green" : "btn-outline"}`}>List</Link>
      <Link role="tab" aria-selected={view === "calendar"} href={qs({ view: "calendar", page: undefined })} className={`btn btn-sm ${view === "calendar" ? "btn-green" : "btn-outline"}`}>Calendar</Link>
    </div>
  );
  const actions = (<><Link href="/admin/bookings/new" className="btn btn-green btn-sm">New booking</Link><a href={`/api/admin/export${qs({ view: undefined, page: undefined, month: undefined })}${Object.keys(q).length ? "&" : ""}type=bookings`} className="btn btn-outline btn-sm">Export CSV</a></>);

  if (view === "calendar") {
    const month = /^\d{4}-\d{2}$/.test(q.month ?? "") ? q.month! : todayStr().slice(0, 7);
    const first = `${month}-01`;
    const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
    const where = bookingWhere({ ...q, from: first, to: last, status: q.status || "active" });
    const [rows, specials] = await Promise.all([
      prisma.booking.groupBy({ by: ["date", "serviceKey"], where, _count: true, _sum: { guests: true } }),
      prisma.specialDate.findMany({ where: { date: { gte: first, lte: last } } }),
    ]);
    const byDay = new Map<string, { n: number; covers: number; parts: string[] }>();
    for (const r of rows) {
      const d = byDay.get(r.date) ?? { n: 0, covers: 0, parts: [] };
      d.n += r._count;
      d.covers += r._sum.guests ?? 0;
      d.parts.push(`${r.serviceKey} ${r._sum.guests ?? 0}`);
      byDay.set(r.date, d);
    }
    const sp = new Map(specials.map((s) => [s.date, s]));
    const today = todayStr();
    return (
      <div className="max-w-6xl">
        <PageTitle title="Bookings" sub="Calendar: bookings and covers per day" actions={actions} />
        {tabs}
        {filterForm}
        <div className="mb-3 flex items-center justify-between">
          <Link className="btn btn-outline btn-sm" href={qs({ month: addMonths(month, -1) })}>← {fmtMonth(addMonths(month, -1))}</Link>
          <h2 className="font-serif text-2xl text-emerald">{fmtMonth(month)}</h2>
          <Link className="btn btn-outline btn-sm" href={qs({ month: addMonths(month, 1) })}>{fmtMonth(addMonths(month, 1))} →</Link>
        </div>
        <div className="overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-7 gap-px border border-line-light bg-line-light text-sm">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="bg-cream px-2 py-1.5 text-[0.65rem] font-bold tracking-wider uppercase">{d}</div>)}
            {Array.from({ length: dayOfWeek(first) }, (_, i) => <div key={`x${i}`} className="bg-paper" />)}
            {Array.from({ length: daysInMonth(month) }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, "0")}`;
              const d = byDay.get(date);
              const s = sp.get(date);
              return (
                <Link key={date} href={`/admin/bookings?from=${date}&to=${date}`} className={`min-h-24 bg-white p-2 hover:bg-[#f4f8f2] ${date === today ? "outline outline-2 -outline-offset-2 outline-gold" : ""} ${s?.kind === "BLACKOUT" ? "!bg-[repeating-linear-gradient(45deg,#f2ead8,#f2ead8_3px,#fff_3px,#fff_8px)]" : ""}`}>
                  <div className="flex items-baseline justify-between"><span className="font-semibold">{i + 1}</span>{s && <span className={`text-[0.6rem] font-bold tracking-wide uppercase ${s.kind === "BLACKOUT" ? "text-bad" : "text-gold-ink"}`}>{s.label}</span>}</div>
                  {d ? (<><div className="mt-1 font-serif text-xl text-emerald">{d.covers} <span className="font-sans text-xs text-ink-soft">covers</span></div><div className="text-xs text-ink-soft">{d.n} booking{d.n === 1 ? "" : "s"}</div><div className="mt-0.5 text-[0.65rem] text-ink-soft">{d.parts.join(" · ")}</div></>) : <div className="mt-1 text-xs text-ink-soft/60">—</div>}
                </Link>
              );
            })}
            {Array.from({ length: (7 - ((dayOfWeek(first) + daysInMonth(month)) % 7)) % 7 }, (_, i) => <div key={`y${i}`} className="bg-paper" />)}
          </div>
        </div>
      </div>
    );
  }

  const page = Math.max(1, Number(q.page) || 1);
  const f: BookingFilters = { ...q };
  // With no filters at all, show what matters: today onwards.
  if (!q.from && !q.to && !q.q && !q.status) f.from = todayStr();
  const where = bookingWhere(f);
  const [total, rows] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({ where, orderBy: [{ date: "asc" }, { time: "asc" }], skip: (page - 1) * PER, take: PER, include: { section: true, table: true, payments: { where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } }, select: { amountKes: true, refundedKes: true } } } }),
  ]);
  return (
    <div className="max-w-6xl">
      <PageTitle title="Bookings" sub={`${total} booking${total === 1 ? "" : "s"}${!q.from && !q.to && !q.q && !q.status ? " from today onwards" : ""}`} actions={actions} />
      {tabs}
      {filterForm}
      {rows.length === 0 ? <Empty>No bookings match these filters.</Empty> : (
        <Card className="overflow-x-auto !p-0">
          <table className="tbl">
            <thead><tr><th>When</th><th>Guest</th><th>Party</th><th>Section</th><th>Deposit</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((b) => {
                const paid = b.payments.reduce((n, p) => n + p.amountKes - p.refundedKes, 0);
                return (
                  <tr key={b.id}>
                    <td className="whitespace-nowrap"><span className="font-semibold">{fmtDateShort(b.date)}</span> · {fmtTime(b.time)}</td>
                    <td><Link className="link-gold" href={`/admin/bookings/${b.id}`}>{b.name}</Link><div className="text-xs text-ink-soft">{b.ref}{b.source === "STAFF" ? " · by staff" : ""}</div></td>
                    <td>{b.guests}<div className="text-xs text-ink-soft">{occasionName(b.occasion)}</div></td>
                    <td>{b.section?.name ?? "Unassigned"}{b.table ? ` · ${b.table.name}` : ""}</td>
                    <td className="whitespace-nowrap">{b.depositKes ? (paid ? <span className="text-ok">{kes(paid)} paid</span> : <span className="text-ink-soft">{kes(b.depositKes)} due</span>) : "—"}</td>
                    <td><StatusBadge status={b.status} label={BOOKING_STATUS_LABEL[b.status]} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} href={(p) => qs({ page: String(p) })} />
    </div>
  );
}
