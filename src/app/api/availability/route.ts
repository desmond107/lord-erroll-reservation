import { api } from "@/lib/api";
import { UserError } from "@/lib/errors";
import { dayAvailability, monthAvailability } from "@/lib/availability";
import { isDateStr } from "@/lib/dates";

export async function GET(req: Request) {
  return api(req, { limit: ["avail", 240, 60] }, async () => {
    const q = new URL(req.url).searchParams;
    const guests = Math.max(1, Math.min(500, Number(q.get("guests")) || 2));
    const month = q.get("month");
    const date = q.get("date");
    if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { month, days: await monthAvailability(month, guests) };
    if (isDateStr(date)) return dayAvailability(date, guests);
    throw new UserError("Choose a month or a date.");
  });
}
