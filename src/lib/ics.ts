import { SITE, occasionName } from "./site";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** An .ics file for "Add to calendar". Works in Apple, Google and Outlook calendars. */
export function bookingIcs(b: { ref: string; startsAt: Date; guests: number; occasion: string; serviceKey: string }, url: string) {
  const hours = b.serviceKey === "tea" ? 1.5 : 2.5;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//The Lord Erroll//Reservations//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${b.ref}@lord-erroll.com`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(b.startsAt)}`,
    `DTEND:${stamp(new Date(b.startsAt.getTime() + hours * 3600 * 1000))}`,
    `SUMMARY:${esc(`${occasionName(b.occasion)} at The Lord Erroll`)}`,
    `LOCATION:${esc(`${SITE.name}, ${SITE.address}`)}`,
    `DESCRIPTION:${esc(`Table for ${b.guests}. Booking reference ${b.ref}.\nManage your booking: ${url}\n${SITE.phone}`)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT3H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Your table at The Lord Erroll",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}
