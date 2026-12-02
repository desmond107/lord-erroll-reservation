"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { guarded, str, int, bool, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { afterConfirmed, cancelBooking, createBooking, rescheduleBooking } from "@/lib/bookings";
import { forfeitPayment, recordManualPayment, refundPayment } from "@/lib/payments/core";
import { isPhone, normPhone } from "@/lib/phone";
import { audit } from "@/lib/audit";
import { sendBookingConfirmed, sendBookingReceived } from "@/lib/messages";
import { getSettings } from "@/lib/settings";

/** The admin time picker posts "serviceKey|HH:MM". */
function slot(fd: FormData) {
  const [serviceKey, time] = str(fd, "slot").split("|");
  if (!serviceKey || !time) throw new UserError("Choose a time.");
  return { serviceKey, time };
}

const touch = (id?: string) => {
  revalidatePath("/admin", "layout");
  if (id) revalidatePath(`/admin/bookings/${id}`);
};

export async function setStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("bookings.manage", async (u) => {
    const id = str(fd, "id");
    const to = str(fd, "to");
    const b = await prisma.booking.findUniqueOrThrow({ where: { id } });
    const allowed: Record<string, string[]> = {
      CONFIRMED: ["PENDING_PAYMENT", "SEATED", "NO_SHOW", "COMPLETED"],
      SEATED: ["CONFIRMED"],
      COMPLETED: ["CONFIRMED", "SEATED"],
      NO_SHOW: ["CONFIRMED"],
    };
    if (!allowed[to]?.includes(b.status)) throw new UserError(`A ${b.status.toLowerCase().replace("_", " ")} booking can't be moved to ${to.toLowerCase().replace("_", " ")}.`);
    await prisma.booking.update({ where: { id }, data: { status: to as never, ...(to === "CONFIRMED" && b.status === "PENDING_PAYMENT" ? { confirmedAt: new Date(), holdExpiresAt: null } : {}) } });
    await audit(u, `booking.${to.toLowerCase()}`, "Booking", id, { from: b.status });
    if (to === "CONFIRMED" && b.status === "PENDING_PAYMENT") await afterConfirmed(id, null);
    if (to === "NO_SHOW") await prisma.payment.updateMany({ where: { bookingId: id, status: { in: ["PAID", "PARTIALLY_REFUNDED"] }, forfeitedAt: null }, data: { attention: "No-show: mark the deposit as forfeited, or refund it" } });
    touch(id);
    return to === "CONFIRMED" ? "Confirmed. The guest has been notified." : to === "NO_SHOW" ? "Marked as a no-show. Decide what happens to the deposit below." : "Updated.";
  });
}

export async function cancelAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  // The cancel form disappears once the booking is cancelled, so the outcome is shown on the reloaded page.
  let to = "";
  const res = await guarded("bookings.manage", async (u) => {
    const id = str(fd, "id");
    const r = await cancelBooking(id, u, str(fd, "reason") || "Cancelled by the restaurant", { notify: bool(fd, "notify") });
    touch(id);
    to = `/admin/bookings/${id}?done=${encodeURIComponent(`Cancelled.${bool(fd, "notify") ? " The guest has been notified." : ""}${r.hadDeposit ? (r.refundable ? " A refund is due: see Payments below." : " The deposit can be forfeited or refunded below.") : ""}`)}`;
  });
  if (to) redirect(to);
  return res;
}

export async function rescheduleAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("bookings.manage", async (u) => {
    const id = str(fd, "id");
    await rescheduleBooking(id, { date: str(fd, "date"), ...slot(fd), guests: int(fd, "guests", 1, 500), sectionPref: str(fd, "sectionPref") || "none" }, u, bool(fd, "notify"));
    touch(id);
    return `Booking moved.${bool(fd, "notify") ? " The guest has been notified." : ""}`;
  });
}

export async function editDetails(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("bookings.manage", async (u) => {
    const id = str(fd, "id");
    const phone = normPhone(str(fd, "phone"));
    if (!isPhone(phone)) throw new UserError("Enter a valid phone number.");
    const name = str(fd, "name", 80);
    if (name.length < 2) throw new UserError("Enter the guest's name.");
    const email = str(fd, "email", 160).toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new UserError("That email address doesn't look right.");
    const tableId = str(fd, "tableId") || null;
    const b = await prisma.booking.findUniqueOrThrow({ where: { id } });
    if (tableId) {
      const t = await prisma.diningTable.findUnique({ where: { id: tableId } });
      if (!t) throw new UserError("That table no longer exists.");
      const clash = await prisma.booking.findFirst({ where: { id: { not: id }, tableId, date: b.date, serviceKey: b.serviceKey, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "SEATED"] } }, select: { ref: true, name: true } });
      if (clash) throw new UserError(`${t.name} is already given to ${clash.name} (${clash.ref}) for that service.`);
    }
    await prisma.booking.update({ where: { id }, data: { name, phone, email, occasion: str(fd, "occasion") || b.occasion, requests: str(fd, "requests", 1000), staffNotes: str(fd, "staffNotes", 1000), tableId } });
    await audit(u, "booking.edit", "Booking", id);
    touch(id);
  });
}

export async function resendConfirmation(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("bookings.manage", async (u) => {
    const id = str(fd, "id");
    const b = await prisma.booking.findUniqueOrThrow({ where: { id }, include: { section: { select: { name: true } }, payments: { where: { status: "PAID" }, take: 1 } } });
    if (b.status === "PENDING_PAYMENT") await sendBookingReceived(b, (await getSettings()).booking.holdMinutes);
    else if (b.status === "CONFIRMED") await sendBookingConfirmed(b, b.payments[0] ?? null);
    else throw new UserError("Only pending or confirmed bookings have a confirmation to send.");
    await audit(u, "booking.resend", "Booking", id);
    return "Sent again by email and text.";
  });
}

export async function extendHold(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("bookings.manage", async (u) => {
    const id = str(fd, "id");
    const b = await prisma.booking.findUniqueOrThrow({ where: { id } });
    if (b.status !== "PENDING_PAYMENT") throw new UserError("Only a booking awaiting payment has a hold.");
    const hours = int(fd, "hours", 1, 72);
    await prisma.booking.update({ where: { id }, data: { holdExpiresAt: new Date(Date.now() + hours * 3600 * 1000) } });
    await audit(u, "booking.extend_hold", "Booking", id, { hours });
    touch(id);
    return `Table held for another ${hours} hour${hours === 1 ? "" : "s"}.`;
  });
}

/** Where a payment action returns to, with its outcome. Only our own admin pages are allowed. */
function backWith(fd: FormData, message: string) {
  const back = str(fd, "back", 200);
  const path = /^\/admin\/[\w\-\/]*$/.test(back) ? back : "/admin/payments";
  return `${path}?done=${encodeURIComponent(message)}`;
}

// The refund and forfeit forms disappear once the payment is settled, so their outcome is shown on the reloaded page.
export async function refundAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let to = "";
  const res = await guarded("payments.refund", async (u) => {
    const r = await refundPayment(str(fd, "paymentId"), int(fd, "amountKes", 1), str(fd, "reason"), u);
    touch();
    to = backWith(fd, r.automatic ? "Refund sent through Paystack. The guest has been notified." : `Refund recorded and the guest notified. Now send the money: ${r.channel}.`);
  });
  if (to) redirect(to);
  return res;
}

export async function forfeitAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let to = "";
  const res = await guarded("payments.refund", async (u) => {
    await forfeitPayment(str(fd, "paymentId"), str(fd, "note") || "Forfeited under the cancellation policy", u);
    touch();
    to = backWith(fd, "Deposit marked as forfeited.");
  });
  if (to) redirect(to);
  return res;
}

export async function clearAttention(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("payments.refund", async (u) => {
    const id = str(fd, "paymentId");
    await prisma.payment.update({ where: { id }, data: { attention: null } });
    await audit(u, "payment.attention_cleared", "Payment", id);
    touch();
    return "Marked as dealt with.";
  });
}

export async function manualPayment(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("payments.refund", async (u) => {
    const purpose = str(fd, "purpose") as "BOOKING" | "ENQUIRY";
    if (!["BOOKING", "ENQUIRY"].includes(purpose)) throw new UserError("Unknown payment.");
    await recordManualPayment({ purpose, targetId: str(fd, "targetId"), amountKes: int(fd, "amountKes", 1), note: str(fd, "note", 120) || "Paid at the restaurant" }, u);
    touch();
    return "Payment recorded.";
  });
}

export async function staffBooking(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let to = "";
  const res = await guarded("bookings.manage", async (u) => {
    const guests = int(fd, "guests", 1, 500);
    const b = await createBooking(
      {
        occasion: str(fd, "occasion"), date: str(fd, "date"), ...slot(fd), guests, sectionPref: str(fd, "sectionPref") || "none",
        menuMode: str(fd, "menuMode"), guestDetails: [], addOns: [], name: str(fd, "name", 80), phone: str(fd, "phone"), email: str(fd, "email", 160), requests: str(fd, "requests", 1000), acceptPolicy: false,
      },
      { source: "STAFF", staff: u, skipDeposit: !bool(fd, "deposit") },
    );
    to = `/admin/bookings/${b.id}?done=${encodeURIComponent(b.status === "CONFIRMED" ? "Booking confirmed and the guest notified." : "Booking held. The guest has been sent a link to pay the deposit.")}`;
  });
  if (to) {
    revalidatePath("/admin", "layout");
    redirect(to);
  }
  return res;
}
