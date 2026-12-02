import "server-only";
import { Prisma, type Payment, type PaymentMethod, type PaymentPurpose } from "@prisma/client";
import { prisma } from "../db";
import { UserError } from "../errors";
import { allocate } from "../availability";
import { afterConfirmed } from "../bookings";
import { isKenyanMobile, normPhone, prettyPhone } from "../phone";
import { appUrl } from "../request";
import { audit } from "../audit";
import { kes } from "../format";
import { alertStaff, sendEnquiryStatus, sendGiftCard, sendRefund } from "../messages";
import { getSettings } from "../settings";
import { mpesaConfigured, mpesaFailureMessage, simulateEnabled, stkPush, stkQuery } from "./mpesa";
import * as paystack from "./paystack";

/**
 * The payment layer. Everything that takes money (table deposits, event deposits, gift
 * cards) goes through here, whichever provider carries it.
 *
 * To add a provider: write a module that can start a payment and tell us, verifiably,
 * that it succeeded; add it to PROVIDERS and to `start` below; and call `confirmPayment`
 * from its webhook. Nothing else in the application needs to change.
 *
 * Rules that hold for every provider:
 *  - a booking is confirmed only by `confirmPayment`, never by the browser;
 *  - `confirmPayment` is idempotent, so repeated callbacks and webhooks are harmless;
 *  - a provider transaction id can confirm only one payment (unique in the database);
 *  - money that arrives too late, or twice, is never lost: it is flagged for staff.
 */

export const PROVIDERS = {
  MPESA: { label: "M-Pesa", hint: "A payment prompt is sent to your phone", available: () => mpesaConfigured() || simulateEnabled() },
  PAYSTACK: { label: "Card or M-Pesa via Paystack", hint: "Pay on Paystack's secure page", available: () => paystack.paystackConfigured() },
} as const;

export function availableMethods() {
  return (Object.keys(PROVIDERS) as (keyof typeof PROVIDERS)[]).filter((k) => PROVIDERS[k].available()).map((k) => ({ key: k, label: PROVIDERS[k].label, hint: PROVIDERS[k].hint }));
}

type Target = { purpose: PaymentPurpose; id: string; ref: string; amountKes: number; label: string; name: string; email: string; phone: string };

/** What is being paid for, and whether it can be paid for right now. */
async function resolveTarget(purpose: PaymentPurpose, ref: string, token: string): Promise<Target> {
  if (purpose === "BOOKING") {
    const b = await prisma.booking.findUnique({ where: { ref }, include: { payments: true } });
    if (!b || b.token !== token) throw new UserError("We could not find that booking.", "not_found", 404);
    if (b.status === "CONFIRMED" || b.payments.some((p) => p.status === "PAID")) throw new UserError("This booking is already paid and confirmed.", "already_paid", 409);
    if (b.status !== "PENDING_PAYMENT" || !b.holdExpiresAt || b.holdExpiresAt < new Date()) throw new UserError("The hold on this table has ended, so we have released it. Please make a new booking.", "hold_expired", 410);
    return { purpose, id: b.id, ref: b.ref, amountKes: b.depositKes, label: `Table deposit ${b.ref}`, name: b.name, email: b.email, phone: b.phone };
  }
  if (purpose === "ENQUIRY") {
    const e = await prisma.enquiry.findUnique({ where: { ref }, include: { payments: true } });
    if (!e || e.token !== token) throw new UserError("We could not find that enquiry.", "not_found", 404);
    if (e.payments.some((p) => p.status === "PAID")) throw new UserError("The deposit for this event has already been paid.", "already_paid", 409);
    if (e.status !== "QUOTE_SENT" || !e.depositKes) throw new UserError("There is no deposit to pay on this enquiry at the moment.", "not_payable", 409);
    return { purpose, id: e.id, ref: e.ref, amountKes: e.depositKes, label: `Event deposit ${e.ref}`, name: e.contactName, email: e.email, phone: e.phone };
  }
  const g = await prisma.giftCard.findUnique({ where: { token }, include: { payments: true } });
  // A gift card is paid for with its private link alone; its code stays hidden until it is active.
  if (!g || !token) throw new UserError("We could not find that gift card.", "not_found", 404);
  if (g.status !== "PENDING_PAYMENT") throw new UserError("This gift card has already been paid for.", "already_paid", 409);
  return { purpose, id: g.id, ref: g.code, amountKes: g.amountKes, label: "Gift card", name: g.purchaserName, email: g.purchaserEmail, phone: g.purchaserPhone };
}

const targetWhere = (t: Target) => (t.purpose === "BOOKING" ? { bookingId: t.id } : t.purpose === "ENQUIRY" ? { enquiryId: t.id } : { giftCardId: t.id });

export type Started = { paymentId: string; method: PaymentMethod; simulated?: boolean; redirectUrl?: string; phone?: string; reused?: boolean };

export async function startPayment(a: { purpose: PaymentPurpose; ref: string; token: string; method: PaymentMethod; phone?: string }): Promise<Started> {
  if (a.method !== "MPESA" && a.method !== "PAYSTACK") throw new UserError("Choose a payment method.");
  if (!PROVIDERS[a.method].available()) throw new UserError("That payment method is not available at the moment. Please choose another.", "method_unavailable", 409);
  const t = await resolveTarget(a.purpose, a.ref, a.token);

  if (a.method === "MPESA") {
    const phone = normPhone(a.phone || t.phone);
    if (!isKenyanMobile(phone)) throw new UserError("Enter a Safaricom M-Pesa number, for example 0712 345 678.", "bad_mpesa_number");
    // A second tap, or a refresh, must not send a second prompt to the same phone.
    const recent = await prisma.payment.findFirst({ where: { ...targetWhere(t), method: "MPESA", status: "PENDING", createdAt: { gt: new Date(Date.now() - 75 * 1000) } }, orderBy: { createdAt: "desc" } });
    if (recent && recent.phone === phone) return { paymentId: recent.id, method: "MPESA", simulated: recent.providerRef?.startsWith("SIM-"), phone, reused: true };
    // A different number (the first was mistyped): the earlier prompt is abandoned. If it is
    // paid anyway, confirmPayment still honours it and flags any duplicate.
    await prisma.payment.updateMany({ where: { ...targetWhere(t), status: "PENDING" }, data: { status: "FAILED", failureReason: "Replaced by a new payment attempt." } });
    const pay = await prisma.payment.create({ data: { purpose: t.purpose, ...targetWhere(t), method: "MPESA", amountKes: t.amountKes, phone, email: t.email, payerName: t.name } });
    try {
      const r = await stkPush({ phone, amount: t.amountKes, accountRef: t.ref, description: "Lord Erroll" });
      await prisma.payment.update({ where: { id: pay.id }, data: { providerRef: r.checkoutRequestId } });
      return { paymentId: pay.id, method: "MPESA", simulated: r.simulated, phone };
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      await failPayment(pay.id, `Could not send the prompt: ${msg}`.slice(0, 300));
      throw new UserError(/invalid.*(phone|number|partya)/i.test(msg) ? "M-Pesa did not recognise that number. Please check it and try again." : "We could not send the M-Pesa prompt just now. Please try again in a moment, or pay by card.", "stk_failed", 502);
    }
  }

  await prisma.payment.updateMany({ where: { ...targetWhere(t), status: "PENDING" }, data: { status: "FAILED", failureReason: "Replaced by a new payment attempt." } });
  const pay = await prisma.payment.create({ data: { purpose: t.purpose, ...targetWhere(t), method: "PAYSTACK", amountKes: t.amountKes, email: t.email, phone: t.phone, payerName: t.name } });
  const reference = `LE-${pay.id}`;
  try {
    const redirectUrl = await paystack.initialize({ email: t.email, amountKes: t.amountKes, reference, callbackUrl: `${appUrl()}/pay/return`, label: t.label });
    await prisma.payment.update({ where: { id: pay.id }, data: { providerRef: reference } });
    return { paymentId: pay.id, method: "PAYSTACK", redirectUrl };
  } catch (e) {
    await failPayment(pay.id, `Could not start the card payment: ${e instanceof Error ? e.message : ""}`.slice(0, 300));
    throw new UserError("We could not start the card payment just now. Please try again, or pay by M-Pesa.", "paystack_failed", 502);
  }
}

export async function failPayment(id: string, reason: string, raw?: Prisma.InputJsonValue) {
  await prisma.payment.updateMany({ where: { id, status: "PENDING" }, data: { status: "FAILED", failureReason: reason, ...(raw ? { rawCallback: raw } : {}) } });
}

async function receiptNumber(tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "value") VALUES ('receipt', 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Counter"."value" + 1 RETURNING "value"`;
  return `LER-${String(rows[0].value).padStart(6, "0")}`;
}

/**
 * Marks a payment as paid and applies it. Called only with a result the provider has
 * verified. Safe to call any number of times for the same payment.
 */
export async function confirmPayment(id: string, v: { providerTxnId?: string | null; amountKes: number; raw?: Prisma.InputJsonValue }) {
  type Outcome = { already?: boolean; bookingConfirmed?: string; giftCard?: string; enquiry?: string; attention?: string; payment: Payment };
  let out: Outcome;
  try {
    out = await prisma.$transaction(
      async (tx): Promise<Outcome> => {
        await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${id} FOR UPDATE`;
        const pay = await tx.payment.findUniqueOrThrow({ where: { id } });
        if (pay.status !== "PENDING" && pay.status !== "FAILED") return { already: true, payment: pay };
        if (v.amountKes !== pay.amountKes) throw new UserError(`Amount mismatch: received ${v.amountKes}, expected ${pay.amountKes}.`, "amount_mismatch", 409);
        let attention: string | null = null;
        const o: Partial<Outcome> = {};

        if (pay.purpose === "BOOKING" && pay.bookingId) {
          await tx.$queryRaw`SELECT id FROM "Booking" WHERE id = ${pay.bookingId} FOR UPDATE`;
          const b = await tx.booking.findUniqueOrThrow({ where: { id: pay.bookingId } });
          const otherPaid = await tx.payment.count({ where: { bookingId: b.id, id: { not: id }, status: { in: ["PAID", "PARTIALLY_REFUNDED"] } } });
          const holdLive = b.status === "PENDING_PAYMENT" && !!b.holdExpiresAt && b.holdExpiresAt > new Date();
          if (otherPaid) attention = "Duplicate payment: this booking was already paid. Refund this payment.";
          else if (holdLive) {
            await tx.booking.update({ where: { id: b.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), holdExpiresAt: null } });
            o.bookingConfirmed = b.id;
          } else if (b.status === "PENDING_PAYMENT" || b.status === "EXPIRED") {
            // The money arrived after the hold ran out. Take the seats again if they are still free.
            try {
              const sectionId = await allocate(tx, { date: b.date, serviceKey: b.serviceKey, time: b.time, guests: b.guests, sectionPref: b.sectionPref, excludeId: b.id, staff: true });
              await tx.booking.update({ where: { id: b.id }, data: { status: "CONFIRMED", confirmedAt: new Date(), holdExpiresAt: null, sectionId } });
              o.bookingConfirmed = b.id;
            } catch (e) {
              if (!(e instanceof UserError)) throw e;
              attention = "Paid after the hold expired and the table has since been taken. Refund, or rebook the guest.";
            }
          } else attention = `Paid for a booking that is ${b.status.toLowerCase().replace("_", " ")}. Refund, or rebook the guest.`;
        } else if (pay.purpose === "GIFT_CARD" && pay.giftCardId) {
          const g = await tx.giftCard.findUniqueOrThrow({ where: { id: pay.giftCardId } });
          if (g.status === "PENDING_PAYMENT") {
            const { giftCards } = await getSettings();
            const expiresAt = giftCards.validMonths > 0 ? new Date(Date.now() + giftCards.validMonths * 30.44 * 24 * 3600 * 1000) : null;
            await tx.giftCard.update({ where: { id: g.id }, data: { status: "ACTIVE", balanceKes: g.amountKes, expiresAt } });
            o.giftCard = g.id;
          } else attention = "Duplicate payment for a gift card that was already paid. Refund this payment.";
        } else if (pay.purpose === "ENQUIRY" && pay.enquiryId) {
          const e = await tx.enquiry.findUniqueOrThrow({ where: { id: pay.enquiryId } });
          const otherPaid = await tx.payment.count({ where: { enquiryId: e.id, id: { not: id }, status: { in: ["PAID", "PARTIALLY_REFUNDED"] } } });
          if (otherPaid) attention = "Duplicate event deposit. Refund this payment.";
          else {
            if (["NEW", "CONTACTED", "QUOTE_SENT"].includes(e.status)) await tx.enquiry.update({ where: { id: e.id }, data: { status: "DEPOSIT_PAID" } });
            o.enquiry = e.id;
          }
        }

        const payment = await tx.payment.update({
          where: { id },
          data: { status: "PAID", paidAt: new Date(), failureReason: null, providerTxnId: v.providerTxnId || undefined, receiptNo: await receiptNumber(tx), attention, ...(v.raw ? { rawCallback: v.raw } : {}) },
        });
        return { ...o, attention: attention ?? undefined, payment };
      },
      { timeout: 15000 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw new UserError("That transaction has already been used for another payment.", "txn_reused", 409);
    throw e;
  }
  if (out.already) return out;

  await audit("system", "payment.confirmed", "Payment", id, { amountKes: v.amountKes, method: out.payment.method, receiptNo: out.payment.receiptNo, attention: out.attention });
  if (out.bookingConfirmed) await afterConfirmed(out.bookingConfirmed, id);
  if (out.giftCard) {
    const g = await prisma.giftCard.findUniqueOrThrow({ where: { id: out.giftCard } });
    await sendGiftCard(g);
    await prisma.giftCard.update({ where: { id: g.id }, data: { deliveredAt: new Date() } });
    await alertStaff(`Gift card sold: ${kes(g.amountKes)}`, [`${g.purchaserName} for ${g.recipientName}. Code ${g.code}.`], `/admin/gift-cards/${g.id}`);
  }
  if (out.enquiry) {
    const e = await prisma.enquiry.findUniqueOrThrow({ where: { id: out.enquiry } });
    await sendEnquiryStatus(e, `Thank you. We have received your deposit of ${kes(out.payment.amountKes)}${out.payment.receiptNo ? ` (receipt ${out.payment.receiptNo})` : ""}. Our events team will confirm the final details with you.`);
    await alertStaff(`Event deposit paid: ${e.ref}`, [`${e.contactName} paid ${kes(out.payment.amountKes)}.`], `/admin/enquiries/${e.id}`, { events: true });
  }
  if (out.attention) await alertStaff("A payment needs attention", [out.attention, `${kes(out.payment.amountKes)} from ${out.payment.payerName || prettyPhone(out.payment.phone || "")}.`], `/admin/payments?attention=1`);
  return out;
}

/**
 * Looks after a pending payment when its status is polled: asks M-Pesa directly in case
 * the callback was lost, and gives up on a prompt nobody answered.
 */
export async function settlePending(id: string) {
  const pay = await prisma.payment.findUnique({ where: { id } });
  if (!pay || pay.status !== "PENDING") return;
  const age = Date.now() - pay.createdAt.getTime();
  if (pay.method === "MPESA" && pay.providerRef && age > 20000) {
    const code = await stkQuery(pay.providerRef).catch(() => null);
    if (code === "0") {
      await confirmPayment(id, { amountKes: pay.amountKes }).catch((e) => console.error("[payments] confirm after query failed", e));
      return;
    }
    if (code !== null && !/^(500|4999)/.test(code)) {
      await failPayment(id, mpesaFailureMessage(code));
      return;
    }
  }
  if (pay.method === "MPESA" && age > 150 * 1000) await failPayment(id, "We did not receive a response from M-Pesa in time. If you entered your PIN, wait a moment: we will confirm the booking as soon as M-Pesa tells us. Otherwise please try again.");
  if (pay.method === "PAYSTACK" && age > 45 * 60 * 1000) await failPayment(id, "The card payment was not completed.");
}

/** Verifies a Paystack reference with Paystack and applies it. Used by the webhook and the return page. */
export async function settlePaystack(reference: string) {
  const pay = await prisma.payment.findUnique({ where: { providerRef: reference } });
  if (!pay || pay.method !== "PAYSTACK") return null;
  if (pay.status === "PAID") return pay;
  const v = await paystack.verify(reference);
  if (!v) return pay;
  if (v.paid && v.currency === "KES") await confirmPayment(pay.id, { providerTxnId: `PS-${v.txnId}`, amountKes: v.amountKes });
  else if (!v.paid) await failPayment(pay.id, "The card payment was not completed.");
  return prisma.payment.findUnique({ where: { id: pay.id } });
}

// ─── Refunds and forfeits (staff) ────────────────────────────────────────

export async function refundPayment(id: string, amountKes: number, reason: string, by: { id: string; email: string }) {
  const pay = await prisma.payment.findUnique({ where: { id }, include: { booking: true, enquiry: true, giftCard: true } });
  if (!pay || !["PAID", "PARTIALLY_REFUNDED"].includes(pay.status)) throw new UserError("Only a paid payment can be refunded.");
  const remaining = pay.amountKes - pay.refundedKes;
  if (amountKes < 1 || amountKes > remaining) throw new UserError(`You can refund up to ${kes(remaining)} on this payment.`);
  if (reason.trim().length < 3) throw new UserError("Add a short reason for the refund.");
  let channel = pay.method === "MPESA" ? "M-Pesa (send from the till or business portal)" : pay.method === "MANUAL" ? "Returned by hand" : "Paystack";
  let providerRef: string | null = null;
  if (pay.method === "PAYSTACK" && pay.providerRef && paystack.paystackConfigured()) {
    try {
      providerRef = await paystack.refund(pay.providerRef, amountKes);
      channel = "Paystack refund (automatic)";
    } catch (e) {
      throw new UserError(`Paystack could not process the refund: ${e instanceof Error ? e.message : "unknown error"}`);
    }
  }
  const refundedKes = pay.refundedKes + amountKes;
  await prisma.$transaction([
    prisma.refund.create({ data: { paymentId: id, amountKes, reason: reason.slice(0, 300), channel, providerRef, byLabel: by.email } }),
    prisma.payment.update({ where: { id }, data: { refundedKes, status: refundedKes >= pay.amountKes ? "REFUNDED" : "PARTIALLY_REFUNDED", attention: null } }),
  ]);
  await audit(by, "payment.refund", "Payment", id, { amountKes, reason, channel });
  const who = pay.booking ? { name: pay.booking.name, email: pay.booking.email, phone: pay.booking.phone, ref: pay.booking.ref } : pay.enquiry ? { name: pay.enquiry.contactName, email: pay.enquiry.email, phone: pay.enquiry.phone, ref: pay.enquiry.ref } : pay.giftCard ? { name: pay.giftCard.purchaserName, email: pay.giftCard.purchaserEmail, phone: pay.giftCard.purchaserPhone, ref: "your gift card" } : null;
  if (who) await sendRefund(who, who.ref, amountKes, refundedKes >= pay.amountKes);
  return { channel, automatic: !!providerRef };
}

export async function forfeitPayment(id: string, note: string, by: { id: string; email: string }) {
  const pay = await prisma.payment.findUnique({ where: { id } });
  if (!pay || !["PAID", "PARTIALLY_REFUNDED"].includes(pay.status)) throw new UserError("Only a paid deposit can be marked as forfeited.");
  if (pay.forfeitedAt) throw new UserError("This deposit is already marked as forfeited.");
  await prisma.payment.update({ where: { id }, data: { forfeitedAt: new Date(), forfeitNote: note.slice(0, 300), attention: null } });
  await audit(by, "payment.forfeit", "Payment", id, { note });
}

/** A payment taken by hand (cash, bank transfer, card machine), recorded by staff. */
export async function recordManualPayment(a: { purpose: PaymentPurpose; targetId: string; amountKes: number; note: string }, by: { id: string; email: string }) {
  if (a.amountKes < 1) throw new UserError("Enter the amount received.");
  const where = a.purpose === "BOOKING" ? { bookingId: a.targetId } : a.purpose === "ENQUIRY" ? { enquiryId: a.targetId } : { giftCardId: a.targetId };
  const pay = await prisma.payment.create({ data: { purpose: a.purpose, ...where, method: "MANUAL", amountKes: a.amountKes, payerName: a.note.slice(0, 120) } });
  await confirmPayment(pay.id, { amountKes: a.amountKes });
  await audit(by, "payment.manual", "Payment", pay.id, { amountKes: a.amountKes, note: a.note });
  return pay.id;
}
