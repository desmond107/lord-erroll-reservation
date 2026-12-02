import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/db";
import { simulateEnabled } from "@/lib/payments/mpesa";
import { handleStkCallback } from "@/lib/payments/mpesa-handler";

const CODES: Record<string, [number, string]> = { cancel: [1032, "Request cancelled by user"], wrongpin: [2001, "The initiator information is invalid"], insufficient: [1, "The balance is insufficient for the transaction"], unreachable: [1037, "DS timeout user cannot be reached"] };

/**
 * Development only (PAYMENTS_SIMULATE=1, never in production): plays the part of the
 * guest's phone, so the whole deposit flow can be tested without Safaricom credentials.
 */
export async function POST(req: Request) {
  if (!simulateEnabled()) return new NextResponse("Not found", { status: 404 });
  const { paymentId, outcome = "success", amount, receipt } = (await req.json()) as { paymentId: string; outcome?: string; amount?: number; receipt?: string };
  const pay = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!pay?.providerRef?.startsWith("SIM-")) return NextResponse.json({ error: "Not a simulated payment" }, { status: 400 });
  const fail = CODES[outcome];
  const r = await handleStkCallback(
    {
      Body: {
        stkCallback: {
          CheckoutRequestID: pay.providerRef,
          ResultCode: fail ? fail[0] : 0,
          ResultDesc: fail ? fail[1] : "The service request is processed successfully.",
          CallbackMetadata: fail ? undefined : { Item: [{ Name: "Amount", Value: amount ?? pay.amountKes }, { Name: "MpesaReceiptNumber", Value: receipt || `SIM${crypto.randomBytes(4).toString("hex").toUpperCase()}` }, { Name: "PhoneNumber", Value: pay.phone ?? "" }] },
        },
      },
    },
    { simulated: true },
  );
  return NextResponse.json(r);
}
