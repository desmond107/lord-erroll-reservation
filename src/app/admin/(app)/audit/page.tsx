import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { PageTitle, Card, Pager } from "@/components/admin/ui";

const PER = 80;

export default async function Audit({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdmin("audit");
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const [total, rows] = await Promise.all([prisma.auditLog.count(), prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER })]);
  return (
    <div className="max-w-5xl">
      <PageTitle title="Audit log" sub="Who did what, and when. Entries cannot be edited or deleted from the dashboard." />
      <Card className="overflow-x-auto !p-0">
        <table className="tbl">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Detail</th></tr></thead>
          <tbody>{rows.map((a) => (
            <tr key={a.id}>
              <td className="whitespace-nowrap text-ink-soft">{fmtDateTime(a.createdAt)}</td>
              <td>{a.actorLabel}</td>
              <td className="font-mono text-xs">{a.action}</td>
              <td className="text-xs">{a.entity}</td>
              <td className="max-w-sm font-mono text-[0.7rem] break-words text-ink-soft">{a.detail ? JSON.stringify(a.detail).slice(0, 240) : ""}</td>
            </tr>
          ))}</tbody>
        </table>
      </Card>
      <Pager page={page} pages={Math.ceil(total / PER)} href={(n) => `/admin/audit?page=${n}`} />
    </div>
  );
}
