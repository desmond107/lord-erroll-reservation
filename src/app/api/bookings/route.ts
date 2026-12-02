import { api, body } from "@/lib/api";
import { createBooking } from "@/lib/bookings";

export async function POST(req: Request) {
  return api(req, { limit: ["book", 8, 600] }, async () => {
    const b = await createBooking(await body(req), { source: "ONLINE" });
    return { ref: b.ref, token: b.token, status: b.status, depositKes: b.depositKes, holdExpiresAt: b.holdExpiresAt };
  });
}
