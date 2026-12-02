import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/dates";
import { kes } from "@/lib/format";
import { PageTitle, Card, Empty, Stat } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";

export default async function GiftCards({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const user = await requireAdmin("giftcards.redeem");
  const { code } = await searchParams;
  let miss = false;
  if (code) {
    const clean = code.trim().toUpperCase().replace(/\s+/g, "");
    const hit = await prisma.giftCard.findFirst({ where: { OR: [{ code: clean }, { code: clean.replace(/^(LE)?-?(\w{4})-?(\w{4})-?(\w{4})$/, "LE-$2-$3-$4") }] } });
    if (hit) redirect(`/admin/gift-cards/${hit.id}`);
    miss = true;
  }
  const manage = can(user, "giftcards.manage");
  const [rows, agg] = manage
    ? await Promise.all([prisma.giftCard.findMany({ where: { status: { not: "PENDING_PAYMENT" } }, orderBy: { createdAt: "desc" }, take: 200 }), prisma.giftCard.aggregate({ where: { status: { in: ["ACTIVE", "REDEEMED"] } }, _sum: { amountKes: true, balanceKes: true }, _count: true })])
    : [[], null];
  return (
    <div className="max-w-5xl">
      <PageTitle title="Gift cards" sub="Look up a card to check its balance or redeem it at the till." />
      <Card title="Find a card" className="mb-6">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="field block flex-1 basis-64"><span className="label">Gift card code</span><input name="code" defaultValue={code ?? ""} required autoFocus autoComplete="off" placeholder="LE-XXXX-XXXX-XXXX" className="input font-mono tracking-wider uppercase" /></label>
          <button className="btn btn-green">Look up</button>
        </form>
        {miss && <p role="alert" className="err">No card has that code. Check each character with the guest (there is no 0, O, 1, I or L in our codes).</p>}
      </Card>
      {manage && agg && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <Stat label="Cards sold" value={agg._count} />
            <Stat label="Value sold" value={kes(agg._sum.amountKes ?? 0)} />
            <Stat label="Still to be redeemed" value={kes(agg._sum.balanceKes ?? 0)} hint="Outstanding balance" />
          </div>
          {rows.length === 0 ? <Empty>No gift cards have been sold yet.</Empty> : (
            <Card className="overflow-x-auto !p-0">
              <table className="tbl">
                <thead><tr><th>Sold</th><th>Code</th><th>From → to</th><th>Value</th><th>Balance</th><th>Status</th></tr></thead>
                <tbody>{rows.map((g) => (
                  <tr key={g.id}>
                    <td className="whitespace-nowrap text-ink-soft">{fmtDateTime(g.createdAt)}</td>
                    <td><Link className="link-gold font-mono" href={`/admin/gift-cards/${g.id}`}>{g.code}</Link></td>
                    <td>{g.purchaserName} → {g.recipientName}</td>
                    <td>{kes(g.amountKes)}</td>
                    <td className="font-semibold">{kes(g.balanceKes)}</td>
                    <td><StatusBadge status={g.status} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
