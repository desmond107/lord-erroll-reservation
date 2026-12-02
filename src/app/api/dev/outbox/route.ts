import { NextResponse } from "next/server";
import { devOutbox } from "@/lib/notify";

/** Development only: the last messages "sent", so tests can read them without real providers. */
export async function GET() {
  if (process.env.NODE_ENV === "production") return new NextResponse("Not found", { status: 404 });
  return NextResponse.json(devOutbox());
}
