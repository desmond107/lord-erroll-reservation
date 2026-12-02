/**
 * Nairobi wall-clock helpers. Kenya is UTC+3 all year (no daylight saving), so a visit
 * date ("2026-12-25") and time ("19:30") map to one instant with a fixed offset.
 * Safe to import from client components.
 */
const OFFSET_MS = 3 * 3600 * 1000;
export const DAY_MS = 24 * 3600 * 1000;

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's date in Nairobi. */
export function todayStr(now = new Date()) {
  return new Date(now.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

export function nowTimeStr(now = new Date()) {
  return new Date(now.getTime() + OFFSET_MS).toISOString().slice(11, 16);
}

export const isDateStr = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const isTimeStr = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** The instant a Nairobi date + time refers to. */
export function toInstant(date: string, time = "00:00") {
  return new Date(`${date}T${time}:00+03:00`);
}

export function addDaysStr(date: string, n: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(date: string) {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function daysInMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const medFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** "Friday 25 December 2026" */
export const fmtDateLong = (date: string) => longFmt.format(new Date(`${date}T12:00:00Z`)).replace(",", "");
/** "Fri 25 Dec" */
export const fmtDateShort = (date: string) => medFmt.format(new Date(`${date}T12:00:00Z`)).replace(",", "");
export const fmtMonth = (ym: string) => monthFmt.format(new Date(`${ym}-01T12:00:00Z`));

/** "19:30" → "7:30 pm" */
export function fmtTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
}

export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMinutes = (n: number) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;

/** Every bookable time between the first and last seating, inclusive. */
export function slotTimes(start: string, end: string, step: number) {
  const out: string[] = [];
  for (let t = toMinutes(start); t <= toMinutes(end); t += Math.max(step, 5)) out.push(fromMinutes(t));
  return out;
}

const dtFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Nairobi" });
/** A timestamp in Nairobi time: "2 Dec 2026, 8:15 am". */
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? dtFmt.format(new Date(d)) : "—");
