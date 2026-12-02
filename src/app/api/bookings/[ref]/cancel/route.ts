import { api, body } from "@/lib/api";
import { UserError } from "@/lib/errors";
import { bookingForGuest, cancelBooking } from "@/lib/bookings";

export async function POST(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  return api(req, { limit: ["cancel", 10, 600] }, async () => {
    const { token, reason } = await body<{ token?: string; reason?: string }>(req);
    const b = await bookingForGuest((await params).ref, String(token || ""));
    if (!b) throw new UserError("We could not find that booking.", "not_found", 404);
    return cancelBooking(b.id, "guest", String(reason || "Cancelled by the guest online").slice(0, 300));
  });
}
