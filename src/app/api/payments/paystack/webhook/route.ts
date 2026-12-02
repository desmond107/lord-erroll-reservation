import { NextResponse } from "next/server";
import { signatureValid } from "@/lib/payments/paystack";
import { settlePaystack } from "@/lib/payments/core";

export async function POST(req: Request) {
  const raw = await req.text();
  if (!signatureValid(raw, req.headers.get("x-paystack-signature"))) return new NextResponse("Bad signature", { status: 401 });
  try {
    const evt = JSON.parse(raw) as { event?: string; data?: { reference?: string } };
    if (evt.event === "charge.success" && evt.data?.reference) await settlePaystack(evt.data.reference);
  } catch (e) {
    console.error("[paystack webhook]", e);
    return new NextResponse("Error", { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
