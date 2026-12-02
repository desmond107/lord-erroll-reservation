import { api, body } from "@/lib/api";
import { UserError } from "@/lib/errors";
import { startPayment } from "@/lib/payments/core";

export async function POST(req: Request) {
  return api(req, { limit: ["pay", 12, 600] }, async () => {
    const d = await body<{ purpose?: string; ref?: string; token?: string; method?: string; phone?: string }>(req);
    if (!["BOOKING", "ENQUIRY", "GIFT_CARD"].includes(String(d.purpose))) throw new UserError("Unknown payment.");
    return startPayment({ purpose: d.purpose as "BOOKING", ref: String(d.ref || "").toUpperCase(), token: String(d.token || ""), method: d.method as "MPESA", phone: d.phone ? String(d.phone).slice(0, 24) : undefined });
  });
}
