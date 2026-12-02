import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { fmtDateShort, fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { ENQUIRY_STATUS_LABEL } from "@/lib/site";
import { PageTitle, Card, Empty } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin("enquiries");
  const { status } = await searchParams;
  const [counts, rows] = await Promise.all([
    prisma.enquiry.groupBy({ by: ["status"], _count: true }),
    prisma.enquiry.findMany({ where: status && status in ENQUIRY_STATUS_LABEL ? { status: status as never } : { status: { notIn: ["COMPLETED", "CANCELLED"] } }, orderBy: [{ createdAt: "desc" }], take: 200 }),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return (
    <div className="max-w-6xl">
      <PageTitle title="Event enquiries" sub="Large groups, conferences, weddings and corporate events." />
      <nav aria-label="Pipeline" className="mb-5 flex flex-wrap gap-2">
        <Link href="/admin/enquiries" className={`btn btn-sm ${!status ? "btn-green" : "btn-outline"}`}>Open</Link>
        {Object.entries(ENQUIRY_STATUS_LABEL).map(([k, v]) => <Link key={k} href={`/admin/enquiries?status=${k}`} className={`btn btn-sm ${status === k ? "btn-green" : "btn-outline"}`}>{v} ({n(k)})</Link>)}
      </nav>
      {rows.length === 0 ? <Empty>No enquiries here.</Empty> : (
        <Card className="overflow-x-auto !p-0">
          <table className="tbl">
            <thead><tr><th>Received</th><th>Contact</th><th>Event</th><th>Date</th><th>Guests</th><th>Quote</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap text-ink-soft">{fmtDateTime(e.createdAt)}</td>
                  <td><Link className="link-gold" href={`/admin/enquiries/${e.id}`}>{e.contactName}</Link><div className="text-xs text-ink-soft">{e.ref}{e.company ? ` · ${e.company}` : ""}</div></td>
                  <td>{e.eventType}</td>
                  <td className="whitespace-nowrap">{fmtDateShort(e.preferredDate)}</td>
                  <td>{e.guests}</td>
                  <td>{e.quoteKes ? kes(e.quoteKes) : "—"}</td>
                  <td><StatusBadge status={e.status} label={ENQUIRY_STATUS_LABEL[e.status]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
