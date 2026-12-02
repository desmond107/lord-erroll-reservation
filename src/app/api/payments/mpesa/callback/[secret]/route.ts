import { NextResponse } from "next/server";
import { callbackSecretOk, ipAllowed, type StkCallback } from "@/lib/payments/mpesa";
import { handleStkCallback } from "@/lib/payments/mpesa-handler";
import { clientIp } from "@/lib/request";

/** Safaricom's STK Push result. Always answers 200 so Safaricom does not retry forever. */
export async function POST(req: Request, { params }: { params: Promise<{ secret: string }> }) {
  const ok = { ResultCode: 0, ResultDesc: "Accepted" };
  if (!callbackSecretOk((await params).secret) || !ipAllowed(await clientIp())) return NextResponse.json({ ResultCode: 1, ResultDesc: "Rejected" }, { status: 403 });
  try {
    const r = await handleStkCallback((await req.json()) as StkCallback);
    if (!r.ok) console.warn("[mpesa callback]", r.message);
  } catch (e) {
    console.error("[mpesa callback] failed", e);
  }
  return NextResponse.json(ok);
}
