import { api, body } from "@/lib/api";
import { createEnquiry } from "@/lib/enquiries";

export async function POST(req: Request) {
  return api(req, { limit: ["enquiry", 5, 900] }, async () => {
    const data = await body<Record<string, unknown>>(req);
    // Honeypot: real guests never see or fill this field.
    if (data.website) return { ref: "EV-000000", token: "x" };
    const e = await createEnquiry(data);
    return { ref: e.ref, token: e.token };
  });
}
