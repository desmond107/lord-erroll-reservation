import { NextResponse } from "next/server";
import { bookingForGuest } from "@/lib/bookings";
import { bookingIcs } from "@/lib/ics";
import { bookingUrl } from "@/lib/messages";

export async function GET(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const b = await bookingForGuest((await params).ref, new URL(req.url).searchParams.get("t") || "");
  if (!b) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(bookingIcs(b, bookingUrl(b)), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="Lord-Erroll-${b.ref}.ics"`, "Cache-Control": "no-store" } });
}
