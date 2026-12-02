import { NextResponse } from "next/server";
import { assertAdmin, AuthError } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { bookingWhere, csv } from "@/lib/admin-queries";
import { audit } from "@/lib/audit";
import { fmtDateTime, isDateStr, toInstant } from "@/lib/dates";
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL, occasionName } from "@/lib/site";
import type { AddOnLine, MenuSnapshot } from "@/lib/pricing";

/** CSV exports for the bookings list and the reports page. */
export async function GET(req: Request) {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  try {
    const user = await assertAdmin(q.type === "payments" ? "reports" : "bookings.view");
    let rows: (string | number | null)[][];
    if (q.type === "payments") {
      const from = isDateStr(q.from) ? toInstant(q.from) : new Date(0);
      const to = isDateStr(q.to) ? toInstant(q.to, "23:59") : new Date();
      const pays = await prisma.payment.findMany({ where: { createdAt: { gte: from, lte: to }, status: { not: "PENDING" } }, orderBy: { createdAt: "asc" }, include: { booking: true, enquiry: true, giftCard: true }, take: 20000 });
      rows = [["Receipt", "Date", "For", "Reference", "Payer", "Method", "Status", "Amount KES", "Refunded KES", "Forfeited", "Transaction"], ...pays.map((p) => [p.receiptNo, fmtDateTime(p.paidAt ?? p.createdAt), p.purpose === "BOOKING" ? "Table deposit" : p.purpose === "ENQUIRY" ? "Event deposit" : "Gift card", p.booking?.ref ?? p.enquiry?.ref ?? p.giftCard?.code ?? "", p.booking?.name ?? p.enquiry?.contactName ?? p.giftCard?.purchaserName ?? "", p.method, PAYMENT_STATUS_LABEL[p.status], p.amountKes, p.refundedKes, p.forfeitedAt ? "Yes" : "", p.providerTxnId])];
    } else {
      const bs = await prisma.booking.findMany({ where: bookingWhere(q), orderBy: [{ date: "asc" }, { time: "asc" }], include: { section: true, table: true, payments: { where: { status: { in: ["PAID", "PARTIALLY_REFUNDED"] } } } }, take: 20000 });
      rows = [["Reference", "Date", "Time", "Service", "Status", "Name", "Phone", "Email", "Guests", "Occasion", "Section", "Table", "Menu", "Dietary and allergies", "Extras", "Requests", "Total KES", "Deposit KES", "Paid KES", "Source", "Booked"], ...bs.map((b) => {
        const m = b.menu as unknown as MenuSnapshot;
        const diet = (m.guests ?? []).filter((g) => g.dietary.length || g.allergies).map((g) => `${g.label}: ${[...g.dietary, g.allergies].filter(Boolean).join(", ")}`).join("; ");
        return [b.ref, b.date, b.time, b.serviceKey, BOOKING_STATUS_LABEL[b.status], b.name, b.phone ? `+${b.phone}` : "", b.email, b.guests, occasionName(b.occasion), b.section?.name ?? "", b.table?.name ?? "", b.menuMode === "A_LA_CARTE" ? "À la carte" : m.title, diet, (b.addOns as unknown as AddOnLine[]).map((a) => `${a.name} x${a.qty}`).join("; "), b.requests, b.totalKes, b.depositKes, b.payments.reduce((n, p) => n + p.amountKes - p.refundedKes, 0), b.source, fmtDateTime(b.createdAt)];
      })];
    }
    await audit(user, "export.csv", "Export", null, { type: q.type, rows: rows.length - 1 });
    return new NextResponse(csv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="lord-erroll-${q.type === "payments" ? "payments" : "bookings"}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AuthError) return new NextResponse(e.message, { status: e.status });
    throw e;
  }
}
