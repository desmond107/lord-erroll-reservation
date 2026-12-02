import { api, body } from "@/lib/api";
import { UserError } from "@/lib/errors";
import { prisma } from "@/lib/db";
import { normPhone } from "@/lib/phone";

/** Finds a booking or enquiry from its reference and the phone number used to make it. */
export async function POST(req: Request) {
  return api(req, { limit: ["lookup", 8, 600] }, async () => {
    const d = await body<{ ref?: string; phone?: string }>(req);
    const ref = String(d.ref || "").trim().toUpperCase().slice(0, 12);
    const phone = normPhone(String(d.phone || ""));
    const miss = new UserError("We could not find a booking with that reference and phone number. Please check both and try again.", "not_found", 404);
    if (!ref || phone.length < 9) throw miss;
    if (ref.startsWith("EV-")) {
      const e = await prisma.enquiry.findUnique({ where: { ref } });
      if (!e || e.phone !== phone) throw miss;
      return { url: `/enquiry/${e.ref}?t=${e.token}` };
    }
    const b = await prisma.booking.findUnique({ where: { ref } });
    if (!b || b.phone !== phone) throw miss;
    return { url: `/booking/${b.ref}?t=${b.token}` };
  });
}
