import "server-only";
import { Prisma, type Booking } from "@prisma/client";
import { z } from "zod";
import { prisma } from "./db";
import { UserError } from "./errors";
import { allocate, bookingWindow } from "./availability";
import { depositFor, priceBooking } from "./pricing";
import { getSettings } from "./settings";
import { randomCode, randomToken } from "./crypto";
import { isDateStr, isTimeStr, toInstant } from "./dates";
import { isPhone, normPhone } from "./phone";
import { OCCASIONS } from "./site";
import { audit } from "./audit";
import { alertStaff, sendBookingConfirmed, sendBookingReceived, sendCancelled, sendHoldExpired, sendRescheduled } from "./messages";
import { fmtDateLong, fmtTime } from "./dates";
import { kes, plural } from "./format";

export const bookingInput = z.object({
  occasion: z.enum(OCCASIONS.map((o) => o.slug) as [string, ...string[]]),
  date: z.string().refine(isDateStr, "Choose a date."),
  serviceKey: z.string().min(1).max(40),
  time: z.string().refine(isTimeStr, "Choose a time."),
  guests: z.number().int().min(1).max(500),
  sectionPref: z.string().max(60).default("none"),
  menuMode: z.enum(["SET_MENU", "PER_GUEST", "A_LA_CARTE"]),
  guestDetails: z.array(z.object({ choices: z.record(z.string().max(40)).optional(), dietary: z.array(z.string().max(30)).max(8).optional(), allergies: z.string().max(200).optional() })).max(500).default([]),
  addOns: z.array(z.object({ id: z.string().max(40), qty: z.number().int().min(1).max(200) })).max(30).default([]),
  offerId: z.string().max(40).optional().nullable(),
  name: z.string().trim().min(2, "Please tell us your name.").max(80),
  phone: z.string().trim().max(24),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().email("That email address doesn't look right.").max(160)]),
  requests: z.string().trim().max(1000).default(""),
  acceptPolicy: z.boolean(),
});
export type BookingInput = z.infer<typeof bookingInput>;

export async function newRef(prefix: string, exists: (ref: string) => Promise<boolean>) {
  for (let i = 0; i < 8; i++) {
    const ref = `${prefix}-${randomCode(6)}`;
    if (!(await exists(ref))) return ref;
  }
  throw new Error("Could not generate a unique reference");
}

const withSection = { section: { select: { name: true } } } as const;

/**
 * Creates a booking. Online bookings that need a deposit start as PENDING_PAYMENT with a
 * hold; they are confirmed only when the payment callback succeeds. Seats are taken inside
 * a locked transaction, so a slot that fills during checkout is refused here, cleanly.
 */
export async function createBooking(raw: unknown, opts: { source: "ONLINE" | "STAFF"; staff?: { id: string; email: string }; skipDeposit?: boolean } = { source: "ONLINE" }) {
  const parsed = bookingInput.safeParse(raw);
  if (!parsed.success) throw new UserError(parsed.error.issues[0]?.message || "Please check your details and try again.");
  const input = parsed.data;
  const staff = opts.source === "STAFF";
  const settings = await getSettings();
  const phone = normPhone(input.phone);
  if (!isPhone(phone)) throw new UserError("Please enter your phone number with the country code, for example +254 712 345 678.", "bad_phone");
  if (!staff && !input.email) throw new UserError("Please enter your email address, so we can send your confirmation.", "bad_email");
  if (!staff && !input.acceptPolicy) throw new UserError("Please accept the cancellation and refund policy to continue.", "policy");
  if (!staff && input.guests > settings.booking.onlineMaxGuests) throw new UserError(`For parties of more than ${settings.booking.onlineMaxGuests}, please use the large group enquiry form so we can plan your event properly.`, "too_large");
  const win = bookingWindow(settings.booking);
  if (input.date < win.from || (!staff && input.date > win.to)) throw new UserError("That date is outside our booking window. Please choose another date.", "bad_date", 409);
  const startsAt = toInstant(input.date, input.time);
  if (!staff && startsAt.getTime() < Date.now() + settings.booking.minNoticeHours * 3600 * 1000) throw new UserError(`Online bookings need at least ${plural(settings.booking.minNoticeHours, "hour")}' notice. For a table sooner than that, please call us.`, "too_soon", 409);

  const special = await prisma.specialDate.findUnique({ where: { date: input.date } });
  const priced = await priceBooking({ menuMode: input.menuMode, guests: input.guests, guestDetails: input.guestDetails, addOns: input.addOns, setMenuOnly: !!special?.setMenuOnly }, settings);
  const dep = opts.skipDeposit ? { depositKes: 0, rule: "No deposit (booked by staff)" } : depositFor(settings.deposit, { guests: input.guests, totalKes: priced.totalKes, alaCarte: input.menuMode === "A_LA_CARTE" });
  const needsPayment = dep.depositKes > 0;
  // A guest booked by phone needs time to open the payment link; staff can extend the hold further.
  const holdMinutes = staff ? 24 * 60 : settings.booking.holdMinutes;
  const offer = input.offerId ? await prisma.offer.findFirst({ where: { id: input.offerId, active: true }, select: { id: true } }) : null;
  const ref = await newRef("LE", async (r) => !!(await prisma.booking.findUnique({ where: { ref: r }, select: { id: true } })));

  const booking = await prisma.$transaction(
    async (tx) => {
      const sectionId = await allocate(tx, { date: input.date, serviceKey: input.serviceKey, time: input.time, guests: input.guests, sectionPref: input.sectionPref, staff });
      return tx.booking.create({
        data: {
          ref,
          token: randomToken(24),
          status: needsPayment ? "PENDING_PAYMENT" : "CONFIRMED",
          source: opts.source,
          occasion: input.occasion,
          date: input.date,
          serviceKey: input.serviceKey,
          time: input.time,
          startsAt,
          guests: input.guests,
          sectionId,
          sectionPref: input.sectionPref,
          offerId: offer?.id ?? null,
          menuMode: input.menuMode,
          menu: priced.menu as unknown as Prisma.InputJsonValue,
          addOns: priced.addOns as unknown as Prisma.InputJsonValue,
          name: input.name,
          phone,
          email: input.email,
          requests: input.requests,
          totalKes: priced.totalKes,
          depositKes: dep.depositKes,
          depositRule: dep.rule,
          policyVersion: settings.policy.version,
          policyAcceptedAt: input.acceptPolicy ? new Date() : null,
          holdExpiresAt: needsPayment ? new Date(Date.now() + holdMinutes * 60 * 1000) : null,
          confirmedAt: needsPayment ? null : new Date(),
        },
        include: withSection,
      });
    },
    { timeout: 15000 },
  );

  await audit(opts.staff ?? "guest", "booking.create", "Booking", booking.id, { ref, source: opts.source, guests: input.guests, date: input.date, time: input.time });
  if (needsPayment) await sendBookingReceived(booking, holdMinutes);
  else await afterConfirmed(booking.id, null);
  return booking;
}

/** Guest and staff messages once a booking is confirmed. */
export async function afterConfirmed(bookingId: string, paymentId: string | null) {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, include: withSection });
  if (!b) return;
  const payment = paymentId ? await prisma.payment.findUnique({ where: { id: paymentId } }) : null;
  let pdf: Buffer | undefined;
  try {
    const { bookingPdf } = await import("./pdf");
    pdf = await bookingPdf(b.id);
  } catch (e) {
    console.error("[booking] confirmation PDF failed", e);
  }
  await sendBookingConfirmed(b, payment, pdf);
  await alertStaff(`New booking ${b.ref}: ${plural(b.guests, "guest")}, ${fmtDateLong(b.date)} ${fmtTime(b.time)}`, [`${b.name} · ${b.section?.name ?? "No section yet"}${payment ? ` · deposit ${kes(payment.amountKes)} paid` : ""}.`, b.requests ? `Requests: ${b.requests}` : ""].filter(Boolean), `/admin/bookings/${b.id}`);
}

/** Releases holds that ran out. Run by the scheduler every few minutes; safe to run at any time. */
export async function expireHolds() {
  const due = await prisma.booking.findMany({ where: { status: "PENDING_PAYMENT", holdExpiresAt: { lt: new Date() } }, include: withSection, take: 200 });
  let n = 0;
  for (const b of due) {
    // A payment that is still in flight gets a little grace; it resolves or times out within minutes.
    const inFlight = await prisma.payment.count({ where: { bookingId: b.id, status: "PENDING", createdAt: { gt: new Date(Date.now() - 4 * 60 * 1000) } } });
    if (inFlight) continue;
    const done = await prisma.booking.updateMany({ where: { id: b.id, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED" } });
    if (!done.count) continue;
    n++;
    await audit("system", "booking.hold_expired", "Booking", b.id, { ref: b.ref });
    await sendHoldExpired(b);
  }
  return n;
}

const CANCELLABLE = ["PENDING_PAYMENT", "CONFIRMED"];

/** How the cancellation policy applies to a booking right now. */
export function refundPosition(b: Pick<Booking, "startsAt">, freeCancelHours: number) {
  const hours = (b.startsAt.getTime() - Date.now()) / 3600000;
  return { refundable: hours >= freeCancelHours, hoursLeft: hours };
}

export async function cancelBooking(id: string, by: { id: string; email: string } | "guest", reason: string, opts: { notify?: boolean } = {}) {
  const settings = await getSettings();
  const b = await prisma.booking.findUnique({ where: { id }, include: { ...withSection, payments: true } });
  if (!b) throw new UserError("We could not find that booking.", "not_found", 404);
  if (!CANCELLABLE.includes(b.status)) throw new UserError("This booking can no longer be cancelled online. Please call us.", "not_cancellable", 409);
  const done = await prisma.booking.updateMany({ where: { id, status: { in: CANCELLABLE as never } }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason.slice(0, 500), cancelledBy: by === "guest" ? "guest" : by.email } });
  if (!done.count) throw new UserError("This booking has already been changed. Please refresh the page.", "stale", 409);
  const paid = b.payments.filter((p) => ["PAID", "PARTIALLY_REFUNDED"].includes(p.status));
  const { refundable } = refundPosition(b, settings.policy.freeCancelHours);
  let note = "";
  if (paid.length) {
    note = refundable ? "Your deposit will be refunded in full to your original payment method within 7 working days." : `As this is within ${settings.policy.freeCancelHours} hours of your booking, the deposit is not refundable under our cancellation policy.`;
    // Staff decide the money: the dashboard flags the payment either way.
    await prisma.payment.updateMany({ where: { id: { in: paid.map((p) => p.id) }, forfeitedAt: null }, data: { attention: refundable ? "Booking cancelled in time: refund due" : "Booking cancelled late: refund or mark as forfeited" } });
  }
  await audit(by === "guest" ? "guest" : by, "booking.cancel", "Booking", id, { ref: b.ref, reason, refundable });
  if (opts.notify !== false) await sendCancelled(b, note);
  await alertStaff(`Booking ${b.ref} cancelled${by === "guest" ? " by the guest" : ""}`, [`${b.name}, ${plural(b.guests, "guest")}, ${fmtDateLong(b.date)} ${fmtTime(b.time)}.`, paid.length ? (refundable ? "A refund is due." : "The deposit can be forfeited under the policy.") : "No deposit had been paid."], `/admin/bookings/${id}`);
  return { refundable, hadDeposit: paid.length > 0, note };
}

/** Moves a booking to a new date, time, party size or section, re-checking capacity under lock. */
export async function rescheduleBooking(id: string, change: { date: string; serviceKey: string; time: string; guests: number; sectionPref: string }, by: { id: string; email: string }, notify = true) {
  if (!isDateStr(change.date) || !isTimeStr(change.time)) throw new UserError("Choose a valid date and time.");
  if (change.guests < 1 || change.guests > 500) throw new UserError("Enter the number of guests.");
  const b = await prisma.booking.findUnique({ where: { id } });
  if (!b) throw new UserError("We could not find that booking.", "not_found", 404);
  if (!["PENDING_PAYMENT", "CONFIRMED"].includes(b.status)) throw new UserError("Only pending or confirmed bookings can be changed.");
  const updated = await prisma.$transaction(async (tx) => {
    const sectionId = await allocate(tx, { ...change, excludeId: id, staff: true });
    return tx.booking.update({
      where: { id },
      data: { date: change.date, serviceKey: change.serviceKey, time: change.time, startsAt: toInstant(change.date, change.time), guests: change.guests, sectionId, sectionPref: change.sectionPref, tableId: sectionId === b.sectionId ? b.tableId : null, reminder48At: null, reminderDayAt: null },
      include: withSection,
    });
  });
  await audit(by, "booking.reschedule", "Booking", id, { from: { date: b.date, time: b.time, guests: b.guests }, to: change });
  if (notify) await sendRescheduled(updated);
  return updated;
}

/** A guest's own view of a booking, opened with the secret token from their link. */
export async function bookingForGuest(ref: string, token: string) {
  const b = await prisma.booking.findUnique({ where: { ref: ref.toUpperCase() }, include: { ...withSection, payments: { orderBy: { createdAt: "desc" } } } });
  if (!b || !token || b.token !== token) return null;
  return b;
}
