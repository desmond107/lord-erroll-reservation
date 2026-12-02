import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { uploadDir } from "@/lib/uploads";

/** Serves photos uploaded in the admin (stored outside the build, on a persistent volume). */
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-z0-9-]{8,80}\.(webp|jpg)$/.test(name)) return new NextResponse("Not found", { status: 404 });
  try {
    const buf = await fs.readFile(path.join(uploadDir(), name));
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": name.endsWith(".webp") ? "image/webp" : "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
