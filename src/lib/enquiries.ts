import "server-only";
import { z } from "zod";
import { prisma } from "./db";
import { UserError } from "./errors";
import { randomToken } from "./crypto";
import { newRef } from "./bookings";
import { isDateStr, todayStr, fmtDateLong } from "./dates";
import { isPhone, normPhone } from "./phone";
import { BUDGETS, EVENT_SERVICES, EVENT_TYPES, MENU_PREFS } from "./site";
import { audit } from "./audit";
import { alertStaff, sendEnquiryReceived } from "./messages";

export const enquiryInput = z.object({
  contactName: z.string().trim().min(2, "Please tell us your name.").max(80),
  company: z.string().trim().max(120).default(""),
  phone: z.string().trim().max(24),
  email: z.string().trim().toLowerCase().email("That email address doesn't look right.").max(160),
  eventType: z.enum(EVENT_TYPES as unknown as [string, ...string[]]),
  preferredDate: z.string().refine(isDateStr, "Choose your preferred date."),
  altDate: z.string().default("").refine((s) => s === "" || isDateStr(s), "The alternative date doesn't look right."),
  guests: z.number().int().min(1, "How many guests are you expecting?").max(5000),
  budget: z.enum(["", ...BUDGETS] as [string, ...string[]]).default(""),
  menuPref: z.enum(["", ...MENU_PREFS] as [string, ...string[]]).default(""),
  services: z.array(z.enum(EVENT_SERVICES as unknown as [string, ...string[]])).max(10).default([]),
  notes: z.string().trim().max(2000).default(""),
  consent: z.literal(true, { errorMap: () => ({ message: "Please agree to us contacting you about your enquiry." }) }),
});

export async function createEnquiry(raw: unknown) {
  const p = enquiryInput.safeParse(raw);
  if (!p.success) throw new UserError(p.error.issues[0]?.message || "Please check the form and try again.");
  const d = p.data;
  const phone = normPhone(d.phone);
  if (!isPhone(phone)) throw new UserError("Please enter your phone number with the country code, for example +254 712 345 678.", "bad_phone");
  if (d.preferredDate < todayStr()) throw new UserError("Your preferred date is in the past. Please choose a future date.");
  const ref = await newRef("EV", async (r) => !!(await prisma.enquiry.findUnique({ where: { ref: r }, select: { id: true } })));
  const { consent: _c, ...rest } = d;
  const e = await prisma.enquiry.create({ data: { ...rest, phone, ref, token: randomToken(24) } });
  await audit("guest", "enquiry.create", "Enquiry", e.id, { ref });
  await sendEnquiryReceived(e);
  await alertStaff(`New event enquiry ${e.ref}: ${e.eventType}, ${e.guests} guests`, [`${e.contactName}${e.company ? ` (${e.company})` : ""} · ${fmtDateLong(e.preferredDate)}${e.budget ? ` · ${e.budget}` : ""}.`, e.notes].filter(Boolean), `/admin/enquiries/${e.id}`, { events: true });
  return e;
}
