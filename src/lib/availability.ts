import "server-only";
import type { Prisma, Service, SpecialDate } from "@prisma/client";
import { prisma } from "./db";
import { UserError } from "./errors";
import { addDaysStr, dayOfWeek, daysInMonth, slotTimes, toInstant, todayStr } from "./dates";
import { getSettings, type Settings } from "./settings";

/**
 * Availability and seat allocation.
 *
 * Capacity is counted in seats per section per service: a booking holds its seats for
 * the whole service (lunch, afternoon tea or dinner). A service can also pace arrivals
 * with a maximum number of covers per time slot.
 *
 * Seats are taken by confirmed bookings and by unpaid bookings whose hold has not run
 * out. `allocate` runs inside a transaction holding a Postgres advisory lock for that
 * date and service, so two guests can never be given the same last seats.
 */

type Db = Prisma.TransactionClient | typeof prisma;

export type FloorSection = { id: string; slug: string; name: string; blurb: string; photoUrl: string | null; seats: number };

export async function loadFloor(db: Db = prisma): Promise<FloorSection[]> {
  const rows = await db.section.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" }, include: { tables: { where: { active: true }, select: { seats: true } } } });
  return rows.map((s) => ({ id: s.id, slug: s.slug, name: s.name, blurb: s.blurb, photoUrl: s.photoUrl, seats: s.tables.reduce((n, t) => n + t.seats, 0) }));
}

/** Bookings that currently occupy seats. */
export function holdingSeats(now = new Date()): Prisma.BookingWhereInput {
  return { OR: [{ status: { in: ["CONFIRMED", "SEATED", "COMPLETED"] } }, { status: "PENDING_PAYMENT", holdExpiresAt: { gt: now } }] };
}

export function serviceRuns(s: Service, date: string, special: SpecialDate | null | undefined) {
  if (!s.active || !s.days.includes(dayOfWeek(date))) return false;
  if (special?.kind === "BLACKOUT") return false;
  if (special?.closedServices.includes(s.key)) return false;
  return true;
}

type Usage = { bySection: Map<string, number>; bySlot: Map<string, number>; total: number };

async function usageFor(db: Db, date: string, serviceKey: string, excludeId?: string): Promise<Usage> {
  const rows = await db.booking.findMany({
    where: { date, serviceKey, ...(excludeId ? { id: { not: excludeId } } : {}), AND: [holdingSeats()] },
    select: { guests: true, sectionId: true, time: true },
  });
  const u: Usage = { bySection: new Map(), bySlot: new Map(), total: 0 };
  for (const r of rows) {
    u.total += r.guests;
    u.bySection.set(r.sectionId ?? "", (u.bySection.get(r.sectionId ?? "") ?? 0) + r.guests);
    u.bySlot.set(r.time, (u.bySlot.get(r.time) ?? 0) + r.guests);
  }
  return u;
}

export type SlotInfo = { time: string; ok: boolean; reason?: "past" | "full" | "busy" };
export type ServiceAvailability = {
  key: string;
  name: string;
  open: boolean;
  seatsLeft: number;
  slots: SlotInfo[];
  sections: { slug: string; name: string; left: number; ok: boolean }[];
};
export type DayAvailability = { date: string; bookable: boolean; closed: boolean; label: string; note: string; setMenuOnly: boolean; services: ServiceAvailability[] };

/** The first and last dates guests can book online. */
export function bookingWindow(s: Settings["booking"]) {
  const from = todayStr();
  return { from, to: addDaysStr(from, s.maxDaysAhead) };
}

export async function dayAvailability(date: string, guests: number, opts: { excludeId?: string; staff?: boolean } = {}): Promise<DayAvailability> {
  const [settings, floor, services, special] = await Promise.all([getSettings(), loadFloor(), prisma.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }), prisma.specialDate.findUnique({ where: { date } })]);
  const win = bookingWindow(settings.booking);
  const inWindow = date >= win.from && (opts.staff || date <= win.to);
  const earliest = Date.now() + (opts.staff ? 0 : settings.booking.minNoticeHours * 3600 * 1000);
  const capacity = floor.reduce((n, s) => n + s.seats, 0);
  const out: DayAvailability = { date, bookable: false, closed: special?.kind === "BLACKOUT", label: special?.label ?? "", note: special?.note ?? "", setMenuOnly: !!special?.setMenuOnly, services: [] };
  for (const s of services) {
    const open = inWindow && serviceRuns(s, date, special);
    const u = open ? await usageFor(prisma, date, s.key, opts.excludeId) : { bySection: new Map<string, number>(), bySlot: new Map<string, number>(), total: 0 };
    const seatsLeft = Math.max(0, capacity - u.total);
    const fits = seatsLeft >= guests;
    const slots: SlotInfo[] = open
      ? slotTimes(s.startTime, s.endTime, s.slotMinutes).map((time) => {
          if (toInstant(date, time).getTime() < earliest) return { time, ok: false, reason: "past" as const };
          if (!fits) return { time, ok: false, reason: "full" as const };
          if (s.maxCoversPerSlot > 0 && (u.bySlot.get(time) ?? 0) + guests > s.maxCoversPerSlot) return { time, ok: false, reason: "busy" as const };
          return { time, ok: true };
        })
      : [];
    out.services.push({
      key: s.key,
      name: s.name,
      open,
      seatsLeft,
      slots,
      sections: floor.map((f) => {
        const left = Math.max(0, f.seats - (u.bySection.get(f.id) ?? 0));
        return { slug: f.slug, name: f.name, left, ok: open && fits && left >= guests };
      }),
    });
  }
  out.bookable = out.services.some((s) => s.slots.some((x) => x.ok));
  return out;
}

export type MonthDay = { date: string; state: "open" | "full" | "closed" | "past"; label: string };

/** One row per day of the month for the calendar. */
export async function monthAvailability(ym: string, guests: number): Promise<MonthDay[]> {
  const first = `${ym}-01`;
  const last = `${ym}-${String(daysInMonth(ym)).padStart(2, "0")}`;
  const [settings, floor, services, specials, used] = await Promise.all([
    getSettings(),
    loadFloor(),
    prisma.service.findMany({ where: { active: true } }),
    prisma.specialDate.findMany({ where: { date: { gte: first, lte: last } } }),
    prisma.booking.groupBy({ by: ["date", "serviceKey"], where: { date: { gte: first, lte: last }, AND: [holdingSeats()] }, _sum: { guests: true } }),
  ]);
  const capacity = floor.reduce((n, s) => n + s.seats, 0);
  const win = bookingWindow(settings.booking);
  const earliest = Date.now() + settings.booking.minNoticeHours * 3600 * 1000;
  const usedMap = new Map(used.map((u) => [`${u.date}|${u.serviceKey}`, u._sum.guests ?? 0]));
  const specialMap = new Map(specials.map((s) => [s.date, s]));
  const days: MonthDay[] = [];
  for (let d = first; d <= last; d = addDaysStr(d, 1)) {
    const special = specialMap.get(d);
    const label = special?.label ?? "";
    if (d < win.from || d > win.to) {
      days.push({ date: d, state: "past", label });
      continue;
    }
    const running = services.filter((s) => serviceRuns(s, d, special) && toInstant(d, s.endTime).getTime() >= earliest);
    if (!running.length) {
      days.push({ date: d, state: d === win.from && !special ? "past" : "closed", label });
      continue;
    }
    const room = running.some((s) => capacity - (usedMap.get(`${d}|${s.key}`) ?? 0) >= guests);
    days.push({ date: d, state: room ? "open" : "full", label });
  }
  return days;
}

/**
 * Takes seats for a booking. Must be called inside a transaction; it locks the date and
 * service first. Returns the section the party is placed in (null when no single section
 * can take them and the host will split the party across sections).
 */
export async function allocate(
  tx: Prisma.TransactionClient,
  a: { date: string; serviceKey: string; time: string; guests: number; sectionPref: string; excludeId?: string; staff?: boolean },
): Promise<string | null> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${a.date}|${a.serviceKey}`}))::text`;
  const [floor, service, special] = await Promise.all([loadFloor(tx), tx.service.findUnique({ where: { key: a.serviceKey } }), tx.specialDate.findUnique({ where: { date: a.date } })]);
  if (!service || !serviceRuns(service, a.date, special)) throw new UserError(special?.kind === "BLACKOUT" ? `We are closed on that date${special.label ? ` (${special.label})` : ""}. Please choose another day.` : "That service is not available on the date you chose. Please pick another time.", "closed", 409);
  if (!slotTimes(service.startTime, service.endTime, service.slotMinutes).includes(a.time) && !a.staff) throw new UserError("That time is not available. Please choose one of the times shown.", "bad_time", 409);
  const u = await usageFor(tx, a.date, a.serviceKey, a.excludeId);
  const capacity = floor.reduce((n, s) => n + s.seats, 0);
  if (capacity - u.total < a.guests) throw new UserError("We are sorry, the last tables for that service have just been taken. Please choose another time or date.", "slot_full", 409);
  if (!a.staff && service.maxCoversPerSlot > 0 && (u.bySlot.get(a.time) ?? 0) + a.guests > service.maxCoversPerSlot) throw new UserError("That arrival time has just filled. Please choose a time a little earlier or later.", "slot_full", 409);
  const left = (id: string) => (floor.find((f) => f.id === id)?.seats ?? 0) - (u.bySection.get(id) ?? 0);
  if (a.sectionPref !== "none") {
    const s = floor.find((f) => f.slug === a.sectionPref);
    if (!s) throw new UserError("Please choose a seating area from the list.", "bad_section", 400);
    if (left(s.id) < a.guests) throw new UserError(`${s.name} has just filled for that service. Please choose another seating area, or "No preference".`, "section_full", 409);
    return s.id;
  }
  const best = floor.map((f) => ({ id: f.id, left: left(f.id) })).filter((f) => f.left >= a.guests).sort((x, y) => y.left - x.left)[0];
  return best?.id ?? null;
}
