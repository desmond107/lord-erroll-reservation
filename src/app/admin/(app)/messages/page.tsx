import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { PageTitle, Card, Empty, Pager } from "@/components/admin/ui";

const PER = 60;

export default async function Messages({ searchParams }: { searchParams: Promise<{ page?: string; status?: string }> }) {
  await requireAdmin("reports");
  const q = await searchParams;
  const page = Math.max(1, Number(q.page) || 1);
  const where = q.status === "FAILED" ? { status: "FAILED" as const } : {};
  const [total, rows, failed] = await Promise.all([prisma.notificationLog.count({ where }), prisma.notificationLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER, take: PER }), prisma.notificationLog.count({ where: { status: "FAILED" } })]);
  return (
    <div className="max-w-5xl">
      <PageTitle title="Messages sent" sub="Every email, SMS and WhatsApp message the system has sent or tried to send. Recipients are masked." actions={<a href={q.status ? "/admin/messages" : "/admin/messages?status=FAILED"} className="btn btn-outline btn-sm">{q.status ? "Show all" : `Failed only (${failed})`}</a>} />
      {rows.length === 0 ? <Empty>Nothing yet.</Empty> : (
        <Card className="overflow-x-auto !p-0">
          <table className="tbl">
            <thead><tr><th>When</th><th>Message</th><th>Channel</th><th>To</th><th>Ref</th><th>Result</th></tr></thead>
            <tbody>{rows.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap text-ink-soft">{fmtDateTime(l.createdAt)}</td>
                <td>{l.kind.replace(/_/g, " ")}{l.subject && <div className="text-xs text-ink-soft">{l.subject}</div>}</td>
                <td>{l.channel === "EMAIL" ? "Email" : l.channel === "SMS" ? "SMS" : "WhatsApp"}</td>
                <td className="font-mono text-xs">{l.to}</td>
                <td className="font-mono text-xs">{l.ref ?? ""}</td>
                <td className={l.status === "SENT" ? "text-ok" : l.status === "FAILED" ? "text-bad" : "text-ink-soft"}>{l.status === "SKIPPED" ? "Not sent" : l.status === "SENT" ? "Sent" : "Failed"}{l.error && <div className="max-w-xs text-xs break-words">{l.error}</div>}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      )}
      <Pager page={page} pages={Math.ceil(total / PER)} href={(n) => `/admin/messages?page=${n}${q.status ? `&status=${q.status}` : ""}`} />
    </div>
  );
}
