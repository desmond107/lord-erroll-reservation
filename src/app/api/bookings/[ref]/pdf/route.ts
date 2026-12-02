import { NextResponse } from "next/server";
import { bookingForGuest } from "@/lib/bookings";
import { bookingPdf } from "@/lib/pdf";
import { getAdmin } from "@/lib/admin-auth";
import { can } from "@/lib/roles";
import { prisma } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  let b: { id: string; ref: string } | null = await bookingForGuest(ref, new URL(req.url).searchParams.get("t") || "");
  // Staff can open any confirmation without the guest's token.
  if (!b && can(await getAdmin(), "bookings.view")) b = await prisma.booking.findUnique({ where: { ref: ref.toUpperCase() }, select: { id: true, ref: true } });
  if (!b) return new NextResponse("Not found", { status: 404 });
  const pdf = await bookingPdf(b.id);
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Lord-Erroll-${b.ref}.pdf"`, "Cache-Control": "no-store" } });
}
