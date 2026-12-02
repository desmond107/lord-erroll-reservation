import { api } from "@/lib/api";
import { UserError } from "@/lib/errors";
import { prisma } from "@/lib/db";
import { settlePending } from "@/lib/payments/core";

/** Polled by the payment panel. Only the holder of the booking / enquiry / gift card link can read it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(req, { limit: ["paystatus", 200, 60] }, async () => {
    const { id } = await params;
    const t = new URL(req.url).searchParams.get("t") || "";
    const find = () => prisma.payment.findUnique({ where: { id }, include: { booking: { select: { token: true, status: true } }, enquiry: { select: { token: true } }, giftCard: { select: { token: true } } } });
    let p = await find();
    if (!p || !t || (p.booking?.token ?? p.enquiry?.token ?? p.giftCard?.token) !== t) throw new UserError("Payment not found.", "not_found", 404);
    if (p.status === "PENDING") {
      await settlePending(id);
      p = (await find())!;
    }
    return { status: p.status, reason: p.status === "FAILED" ? p.failureReason : null, receiptNo: p.receiptNo, attention: !!p.attention, bookingStatus: p.booking?.status ?? null };
  });
}
