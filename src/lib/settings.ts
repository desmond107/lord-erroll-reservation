import "server-only";
import { prisma } from "./db";

/** Everything the restaurant can change in Admin → Settings. Defaults apply until saved. */
export const SETTING_DEFAULTS = {
  menu: {
    live: false,
    title: "The Christmas Menu",
    intro: "",
    pricePerHeadKes: 0,
    note: "",
    /** True while the menu is seeded sample content the kitchen has not confirmed. */
    sample: false,
  },
  deposit: {
    /** PERCENT of the estimated total, PER_GUEST fixed amount, or FLAT amount per booking. */
    mode: "PER_GUEST" as "PERCENT" | "PER_GUEST" | "FLAT",
    percent: 30,
    perGuestKes: 1000,
    flatKes: 5000,
    /** Parties of this size or more pay the large-group flat amount instead (0 = off). */
    largeGroupFrom: 10,
    largeGroupFlatKes: 0,
    /** Deposit per guest when ordering à la carte, where there is no total to take a percentage of. */
    alaCartePerGuestKes: 1000,
  },
  booking: {
    holdMinutes: 15,
    /** Largest party that can book online; bigger groups use the enquiry form. */
    onlineMaxGuests: 14,
    minNoticeHours: 2,
    maxDaysAhead: 120,
  },
  policy: {
    version: "2026-12",
    freeCancelHours: 48,
    text:
      "Your deposit secures your table and is deducted from your bill on the day.\n" +
      "Cancel or reschedule at least 48 hours before your booking and we will refund your deposit in full.\n" +
      "For cancellations within 48 hours, or if your party does not arrive, the deposit is forfeited.\n" +
      "If your party is smaller on the day, the deposit for absent guests is not refunded.\n" +
      "Refunds are returned to the original payment method within 7 working days.",
  },
  links: {
    digitalMenuUrl: "",
    feedbackUrl: "",
    instagram: "",
    facebook: "",
    tiktok: "",
  },
  hours: ["Monday to Sunday", "Lunch 12:00 pm – 3:00 pm", "Afternoon tea 3:00 pm – 5:30 pm", "Dinner 6:30 pm – 10:00 pm"] as string[],
  staff: {
    /** Who hears about new bookings and enquiries. */
    alertEmails: [] as string[],
    alertPhones: [] as string[],
    eventsEmail: "",
    eventsWhatsapp: "",
  },
  giftCards: {
    presets: [2500, 5000, 10000, 20000] as number[],
    minKes: 1000,
    maxKes: 200000,
    validMonths: 12,
  },
  privacy: {
    /** Months after a visit before guest contact details are erased. */
    retentionMonths: 24,
  },
};

export type Settings = typeof SETTING_DEFAULTS;
export type SettingKey = keyof Settings;

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.setting.findMany();
  const out = structuredClone(SETTING_DEFAULTS) as Settings;
  for (const r of rows) {
    if (!(r.key in out)) continue;
    const k = r.key as SettingKey;
    const def = out[k];
    // Merge objects so a setting added in a later release keeps its default.
    (out as Record<string, unknown>)[k] = Array.isArray(def) || typeof def !== "object" ? r.value : { ...def, ...(r.value as object) };
  }
  return out;
}

export async function saveSetting<K extends SettingKey>(key: K, value: Settings[K]) {
  await prisma.setting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}

export async function nextCounter(key: string) {
  const rows = await prisma.$queryRaw<{ value: number }[]>`
    INSERT INTO "Counter" ("key", "value") VALUES (${key}, 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "Counter"."value" + 1
    RETURNING "value"`;
  return rows[0].value;
}
