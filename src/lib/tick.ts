import "server-only";
import { prisma } from "./db";
import { expireHolds } from "./bookings";
import { settlePending } from "./payments/core";
import { sendReminder, sendThankYou } from "./messages";
import { getSettings } from "./settings";

/**
 * The scheduled job. Run it every five minutes (see docs/DEPLOY.md). Each part is safe
 * to repeat: reminders are claimed with a conditional update before they are sent.
 */
export async function runTick() {
  const now = Date.now();
  const out = { released: 0, settled: 0, reminders48: 0, remindersDay: 0, thankYous: 0, completed: 0, anonymized: 0 };

  // 1. Payments nobody is watching (the guest closed the page).
  const pending = await prisma.payment.findMany({ where: { status: "PENDING", createdAt: { lt: new Date(now - 30 * 1000) } }, select: { id: true }, take: 100 });
  for (const p of pending) {
    await settlePending(p.id).catch((e) => console.error("[tick] settle", e));
    out.settled++;
  }

  // 2. Unpaid holds.
  out.released = await expireHolds();

  // 3. Reminders: 48 hours before, and on the morning of the day (from 08:00 Nairobi, at least 3 hours ahead).
  const include = { section: { select: { name: true } } } as const;
  const due48 = await prisma.booking.findMany({ where: { status: "CONFIRMED", reminder48At: null, startsAt: { gt: new Date(now + 24 * 3600 * 1000), lte: new Date(now + 48 * 3600 * 1000) }, createdAt: { lt: new Date(now - 6 * 3600 * 1000) } }, include, take: 200 });
  for (const b of due48) {
    const claim = await prisma.booking.updateMany({ where: { id: b.id, reminder48At: null }, data: { reminder48At: new Date() } });
    if (claim.count) {
      await sendReminder(b, "48h");
      out.reminders48++;
    }
  }
  const nairobiHour = new Date(now + 3 * 3600 * 1000).getUTCHours();
  if (nairobiHour >= 8) {
    const dueDay = await prisma.booking.findMany({ where: { status: "CONFIRMED", reminderDayAt: null, startsAt: { gt: new Date(now + 2 * 3600 * 1000), lte: new Date(now + 14 * 3600 * 1000) }, createdAt: { lt: new Date(now - 3 * 3600 * 1000) } }, include, take: 200 });
    for (const b of dueDay) {
      const claim = await prisma.booking.updateMany({ where: { id: b.id, reminderDayAt: null }, data: { reminderDayAt: new Date() } });
      if (claim.count) {
        await sendReminder(b, "day");
        out.remindersDay++;
      }
    }
  }

  // 4. Seated bookings become completed once the visit is over; then the thank-you goes out the next morning.
  const done = await prisma.booking.updateMany({ where: { status: "SEATED", startsAt: { lt: new Date(now - 5 * 3600 * 1000) } }, data: { status: "COMPLETED" } });
  out.completed = done.count;
  if (nairobiHour >= 9 && nairobiHour < 20) {
    const thanks = await prisma.booking.findMany({ where: { status: "COMPLETED", thankYouAt: null, anonymizedAt: null, startsAt: { lt: new Date(now - 12 * 3600 * 1000), gt: new Date(now - 4 * 24 * 3600 * 1000) } }, include, take: 200 });
    for (const b of thanks) {
      const claim = await prisma.booking.updateMany({ where: { id: b.id, thankYouAt: null }, data: { thankYouAt: new Date() } });
      if (claim.count) {
        await sendThankYou(b);
        out.thankYous++;
      }
    }
  }

  // 5. Data retention: erase guest contact details once they are no longer needed (Kenya DPA s.39).
  const { privacy } = await getSettings();
  if (privacy.retentionMonths > 0) {
    const cutoff = new Date(now - privacy.retentionMonths * 30.44 * 24 * 3600 * 1000);
    const erased = { name: "Erased", phone: "", email: "", requests: "", staffNotes: "" };
    const a = await prisma.booking.updateMany({ where: { anonymizedAt: null, startsAt: { lt: cutoff } }, data: { ...erased, anonymizedAt: new Date() } });
    const b = await prisma.enquiry.updateMany({ where: { anonymizedAt: null, updatedAt: { lt: cutoff }, status: { in: ["COMPLETED", "CANCELLED"] } }, data: { contactName: "Erased", company: "", phone: "", email: "", notes: "", staffNotes: "", anonymizedAt: new Date() } });
    out.anonymized = a.count + b.count;
  }

  await prisma.rateBucket.deleteMany({ where: { resetAt: { lt: new Date(now - 24 * 3600 * 1000) } } });
  await prisma.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return out;
}
