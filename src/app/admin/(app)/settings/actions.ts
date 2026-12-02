"use server";

import { revalidatePath } from "next/cache";
import { guarded, str, int, lines, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { getSettings, saveSetting } from "@/lib/settings";
import { normPhone, isPhone } from "@/lib/phone";
import { audit } from "@/lib/audit";

const url = (fd: FormData, k: string) => {
  const v = str(fd, k, 300);
  if (v && !/^https:\/\/[^\s]+$/.test(v)) throw new UserError(`${k}: enter a full link starting with https://`);
  return v;
};
const done = () => revalidatePath("/", "layout");

export async function saveDeposit(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("settings", async (u) => {
    const mode = str(fd, "mode");
    if (!["PERCENT", "PER_GUEST", "FLAT"].includes(mode)) throw new UserError("Choose how the deposit is worked out.");
    const v = { mode: mode as "PERCENT", percent: int(fd, "percent", 0, 100), perGuestKes: int(fd, "perGuestKes", 0), flatKes: int(fd, "flatKes", 0), largeGroupFrom: int(fd, "largeGroupFrom", 0, 500), largeGroupFlatKes: int(fd, "largeGroupFlatKes", 0), alaCartePerGuestKes: int(fd, "alaCartePerGuestKes", 0) };
    await saveSetting("deposit", v);
    await audit(u, "settings.deposit", "Setting", "deposit", v);
    done();
    return "Deposit rule saved. It applies to new bookings from now on.";
  });
}

export async function saveBookingRules(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("settings", async (u) => {
    const v = { holdMinutes: int(fd, "holdMinutes", 5, 120), onlineMaxGuests: int(fd, "onlineMaxGuests", 1, 200), minNoticeHours: int(fd, "minNoticeHours", 0, 168), maxDaysAhead: int(fd, "maxDaysAhead", 1, 730) };
    await saveSetting("booking", v);
    await audit(u, "settings.booking", "Setting", "booking", v);
    done();
  });
}

export async function savePolicy(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("settings", async (u) => {
    const text = str(fd, "text", 3000);
    if (text.length < 20) throw new UserError("Write the policy guests must accept.");
    const cur = (await getSettings()).policy;
    // A new version is stamped whenever the wording changes, so each booking records which policy was accepted.
    const version = text === cur.text ? cur.version : new Date().toISOString().slice(0, 10);
    const v = { text, freeCancelHours: int(fd, "freeCancelHours", 0, 720), version };
    await saveSetting("policy", v);
    await audit(u, "settings.policy", "Setting", "policy", { version, freeCancelHours: v.freeCancelHours });
    done();
    return "Policy saved. Existing bookings keep the version they accepted.";
  });
}

export async function saveLinks(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("settings", async (u) => {
    await saveSetting("links", { digitalMenuUrl: url(fd, "digitalMenuUrl"), feedbackUrl: url(fd, "feedbackUrl"), instagram: url(fd, "instagram"), facebook: url(fd, "facebook"), tiktok: url(fd, "tiktok") });
    await saveSetting("hours", lines(fd, "hours").slice(0, 10).map((l) => l.slice(0, 80)));
    await audit(u, "settings.links", "Setting", "links");
    done();
  });
}

export async function saveStaffAlerts(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("settings", async (u) => {
    const alertEmails = lines(fd, "alertEmails").slice(0, 10);
    const eventsEmail = str(fd, "eventsEmail", 160);
    for (const e of [...alertEmails, ...(eventsEmail ? [eventsEmail] : [])]) if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new UserError(`"${e}" is not an email address.`);
    const phones = (k: string) => lines(fd, k).slice(0, 10).map((p) => { const n = normPhone(p); if (!isPhone(n)) throw new UserError(`"${p}" is not a phone number.`); return n; });
    await saveSetting("staff", { alertEmails, alertPhones: phones("alertPhones"), eventsEmail, eventsWhatsapp: phones("eventsWhatsapp")[0] ?? "" });
    await audit(u, "settings.staff", "Setting", "staff");
  });
}

export async function saveGiftAndPrivacy(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("settings", async (u) => {
    const presets = lines(fd, "presets").map((s) => Number(s.replace(/\D/g, ""))).filter((n) => n > 0).slice(0, 6);
    if (!presets.length) throw new UserError("Enter at least one preset amount.");
    const minKes = int(fd, "minKes", 100);
    const maxKes = int(fd, "maxKes", minKes);
    await saveSetting("giftCards", { presets, minKes, maxKes, validMonths: int(fd, "validMonths", 0, 120) });
    await saveSetting("privacy", { retentionMonths: int(fd, "retentionMonths", 0, 120) });
    await audit(u, "settings.giftcards_privacy", "Setting", "giftCards");
    done();
  });
}
