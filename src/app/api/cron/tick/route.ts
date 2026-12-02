import { NextResponse } from "next/server";
import { runTick } from "@/lib/tick";
import { safeEqual } from "@/lib/crypto";

export const maxDuration = 60;

/** The scheduler calls this every five minutes with "Authorization: Bearer <CRON_SECRET>". */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secret || !safeEqual(given, secret)) return new NextResponse("Unauthorized", { status: 401 });
  return NextResponse.json(await runTick());
}
export const GET = handle;
export const POST = handle;
