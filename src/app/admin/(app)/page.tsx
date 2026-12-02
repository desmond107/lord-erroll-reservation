import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { addDaysStr, fmtDateLong, fmtDateShort, fmtTime, todayStr } from "@/lib/dates";
import { kes, plural } from "@/lib/format";
import { BOOKING_STATUS_LABEL, occasionName } from "@/lib/site";
import { emailConfigured, smsConfigured, whatsappConfigured } from "@/lib/notify";
import { mpesaConfigured, simulateEnabled } from "@/lib/payments/mpesa";
import { paystackConfigured } from "@/lib/payments/paystack";
import { PageTitle, Card, Stat, Empty } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";

export default async function Today({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireAdmin("bookings.view");
  const { denied } = await searchParams;
  const today = todayStr();
  const week = addDaysStr(today, 7);
  const [todays, upcoming, services, pendingPay, attention, newEnq, settings, sampleOffers] = await Promise.all([
    prisma.booking.findMany({ where: { date: today, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "SEATED", "COMPLETED", "NO_SHOW"] } }, orderBy: [{ time: "asc" }], include: { section: true, table: true } }),
    prisma.booking.groupBy({ by: ["date"], where: { date: { gt: today, lte: week }, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] } }, _count: true, _sum: { guests: true }, orderBy: { date: "asc" } }),
    prisma.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }),
    prisma.booking.count({ where: { status: "PENDING_PAYMENT", holdExpiresAt: { gt: new Date() } } }),
    can(user, "payments.view") ? prisma.payment.count({ where: { attention: { not: null } } }) : 0,
    can(user, "enquiries") ? prisma.enquiry.count({ where: { status: "NEW" } }) : 0,
    getSettings(),
    prisma.offer.count({ where: { sample: true, active: true } }),
  ]);
  const live = todays.filter((b) => b.status !== "NO_SHOW");
  const covers = live.reduce((n, b) => n + b.guests, 0);
  const checks: [boolean, string, string][] = [
    [!(settings.menu.sample && settings.menu.live), "The Christmas menu on the site is sample content. Replace the dishes and price, then untick \"sample\".", "/admin/menu"],
    [sampleOffers === 0, `${plural(sampleOffers, "sample offer")} ${sampleOffers === 1 ? "is" : "are"} showing on the site. Edit or hide ${sampleOffers === 1 ? "it" : "them"}.`, "/admin/offers"],
    [mpesaConfigured() || paystackConfigured(), simulateEnabled() ? "Payments are in TEST mode (simulator). Add the M-Pesa Daraja keys before launch." : "No payment provider is configured, so guests cannot pay deposits.", "/admin/settings"],
    [emailConfigured(), "Email is not configured, so confirmations are not being delivered.", "/admin/messages"],
    [smsConfigured() || whatsappConfigured(), "Neither SMS nor WhatsApp is configured, so text confirmations are not being delivered.", "/admin/messages"],
    [settings.staff.alertEmails.length + settings.staff.alertPhones.length > 0 || !!process.env.STAFF_ALERT_EMAILS, "Nobody is set to receive staff alerts for new bookings and enquiries.", "/admin/settings"],
    [!!settings.links.digitalMenuUrl, "The digital menu link is not set, so the à la carte and link-in-bio buttons for it are hidden.", "/admin/settings"],
  ];
  const open = checks.filter(([ok]) => !ok);
  return (
    <div className="max-w-6xl">
      <PageTitle title="Today" sub={fmtDateLong(today)} actions={<><Link href="/admin/bookings/new" className="btn btn-green btn-sm">New booking</Link><Link href={`/admin/floor?date=${today}`} className="btn btn-outline btn-sm">Floor sheet</Link></>} />
      {denied && <div className="notice notice-bad mb-6">Your role doesn&apos;t have access to that page.</div>}
      {can(user, "settings") && open.length > 0 && (
        <Card title="Before you go live" className="mb-6 !border-warn">
          <ul className="space-y-2 text-sm">{open.map(([, text, href]) => <li key={text} className="flex gap-2"><span className="text-warn" aria-hidden="true">●</span><span>{text} <Link className="link-gold" href={href}>Open</Link></span></li>)}</ul>
        </Card>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bookings today" value={live.length} hint={`${covers} covers`} />
        <Stat label="Awaiting deposit" value={pendingPay} hint="Tables on hold right now" href="/admin/bookings?status=PENDING_PAYMENT" tone={pendingPay ? "warn" : undefined} />
        {can(user, "enquiries") && <Stat label="New enquiries" value={newEnq} hint="Events to follow up" href="/admin/enquiries" tone={newEnq ? "warn" : undefined} />}
        {can(user, "payments.view") && <Stat label="Payments to review" value={attention} hint="Refunds due, duplicates" href="/admin/payments?attention=1" tone={attention ? "bad" : undefined} />}
      </div>

      <div className="mt-8 space-y-6">
        {services.map((s) => {
          const rows = todays.filter((b) => b.serviceKey === s.key);
          return (
            <Card key={s.key} title={`${s.name} · ${rows.filter((b) => b.status !== "NO_SHOW").reduce((n, b) => n + b.guests, 0)} covers`}>
              {rows.length === 0 ? <Empty>No bookings for {s.name.toLowerCase()} today.</Empty> : (
                <div className="overflow-x-auto">
                  <table className="tbl">
                    <thead><tr><th>Time</th><th>Guest</th><th>Party</th><th>Section / table</th><th>Notes</th><th>Status</th></tr></thead>
                    <tbody>
                      {rows.map((b) => (
                        <tr key={b.id}>
                          <td className="font-semibold whitespace-nowrap">{fmtTime(b.time)}</td>
                          <td><Link className="link-gold" href={`/admin/bookings/${b.id}`}>{b.name}</Link><div className="text-xs text-ink-soft">{b.ref}</div></td>
                          <td>{b.guests}<div className="text-xs text-ink-soft">{occasionName(b.occasion)}</div></td>
                          <td>{b.section?.name ?? "Unassigned"}{b.table ? ` · ${b.table.name}` : ""}</td>
                          <td className="max-w-xs text-sm text-ink-soft">{b.requests || "—"}</td>
                          <td><StatusBadge status={b.status} label={BOOKING_STATUS_LABEL[b.status]} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          );
        })}
        <Card title="The week ahead">
          {upcoming.length === 0 ? <Empty>No bookings in the next seven days yet.</Empty> : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {upcoming.map((d) => <li key={d.date}><Link href={`/admin/bookings?from=${d.date}&to=${d.date}`} className="block border border-line-light p-3 hover:border-gold-ink"><div className="font-semibold">{fmtDateShort(d.date)}</div><div className="text-sm text-ink-soft">{plural(d._count, "booking")} · {d._sum.guests ?? 0} covers</div></Link></li>)}
            </ul>
          )}
        </Card>
        {can(user, "settings") && <p className="text-xs text-ink-soft">Deposit rule: {settings.deposit.mode === "PERCENT" ? `${settings.deposit.percent}% of the total` : settings.deposit.mode === "FLAT" ? `${kes(settings.deposit.flatKes)} per booking` : `${kes(settings.deposit.perGuestKes)} per guest`} · hold {settings.booking.holdMinutes} min · online limit {settings.booking.onlineMaxGuests} guests. <Link className="link-gold" href="/admin/settings">Change</Link></p>}
      </div>
    </div>
  );
}
