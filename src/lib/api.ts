import "server-only";
import { NextResponse } from "next/server";
import { UserError } from "./errors";
import { rateLimit } from "./ratelimit";
import { clientIp, hashIp, sameOrigin } from "./request";

/** Shared wrapper for the public JSON API: same-origin check, rate limit and friendly errors. */
export async function api(req: Request, opts: { limit?: [key: string, max: number, windowSec: number]; csrf?: boolean }, fn: () => Promise<unknown>) {
  try {
    if (opts.csrf !== false && req.method !== "GET" && !sameOrigin(req)) return NextResponse.json({ error: "This request came from another site and was blocked." }, { status: 403 });
    if (opts.limit) {
      const [key, max, win] = opts.limit;
      const r = await rateLimit(`${key}:${hashIp(await clientIp())}`, max, win);
      if (!r.ok) return NextResponse.json({ error: "You are going a little fast. Please wait a minute and try again.", code: "rate_limited" }, { status: 429 });
    }
    return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    console.error("[api]", req.method, new URL(req.url).pathname, e);
    return NextResponse.json({ error: "Something went wrong on our side. Please try again, or call us on +254 721 920820." }, { status: 500 });
  }
}

export async function body<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const text = await req.text();
    if (text.length > 100_000) throw new UserError("That request is too large.");
    return JSON.parse(text) as T;
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError("We could not read that request.");
  }
}
