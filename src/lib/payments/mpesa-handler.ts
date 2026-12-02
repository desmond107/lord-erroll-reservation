import "server-only";
import { prisma } from "../db";
import { UserError } from "../errors";
import { confirmPayment, failPayment } from "./core";
import { mpesaConfigured, mpesaFailureMessage, parseCallback, stkQuery, type StkCallback } from "./mpesa";

/**
 * Applies an STK callback. Shared by the real callback route and the development
 * simulator. A success is double-checked with Safaricom's STK Query API before any
 * booking is confirmed, because STK callbacks are not signed.
 */
export async function handleStkCallback(body: StkCallback, opts: { simulated?: boolean } = {}): Promise<{ ok: boolean; message: string }> {
  const cb = parseCallback(body);
  if (!cb) return { ok: false, message: "Malformed callback" };
  const pay = await prisma.payment.findUnique({ where: { providerRef: cb.checkoutRequestId } });
  if (!pay || pay.method !== "MPESA") return { ok: false, message: "Unknown CheckoutRequestID" };
  if (pay.status === "PAID") return { ok: true, message: "Already processed" };
  if (pay.providerRef?.startsWith("SIM-") !== !!opts.simulated) return { ok: false, message: "Simulated and real payments cannot be mixed" };
  const raw = JSON.parse(JSON.stringify(body));

  if (cb.resultCode !== 0) {
    await failPayment(pay.id, mpesaFailureMessage(cb.resultCode, cb.resultDesc), raw);
    return { ok: true, message: "Recorded failure" };
  }
  if (cb.amount == null || cb.amount !== pay.amountKes) {
    await failPayment(pay.id, `Amount mismatch (received ${cb.amount}, expected ${pay.amountKes}). Needs manual review.`, raw);
    return { ok: false, message: "Amount mismatch" };
  }
  if (!cb.receipt) return { ok: false, message: "No receipt number" };

  if (!opts.simulated && mpesaConfigured()) {
    const confirmed = await stkQuery(cb.checkoutRequestId).catch(() => null);
    if (confirmed !== "0") {
      console.warn("[mpesa] callback said paid but STK query returned", confirmed, "for", pay.id);
      // Keep the callback; the status poll asks Safaricom again shortly.
      await prisma.payment.update({ where: { id: pay.id }, data: { rawCallback: raw } });
      return { ok: false, message: "Not confirmed by STK query yet" };
    }
  }
  try {
    await confirmPayment(pay.id, { providerTxnId: cb.receipt, amountKes: cb.amount, raw });
  } catch (e) {
    if (e instanceof UserError) return { ok: false, message: e.message };
    throw e;
  }
  return { ok: true, message: "Confirmed" };
}
