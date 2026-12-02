import "server-only";
import { assertAdmin, AuthError, type AdminSessionUser } from "./admin-auth";
import { UserError } from "./errors";
import type { Permission } from "./roles";

export type ActionResult = { ok?: string; error?: string } | null;

/**
 * Runs an admin server action after a server-side permission check, turning expected
 * errors into a friendly message. Every admin action goes through this.
 */
export async function guarded(p: Permission, fn: (user: AdminSessionUser) => Promise<string | void>): Promise<ActionResult> {
  try {
    const user = await assertAdmin(p);
    const ok = await fn(user);
    return { ok: ok || "Saved." };
  } catch (e) {
    if (e instanceof AuthError || e instanceof UserError) return { error: e.message };
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    console.error("[admin action]", e);
    return { error: "Something went wrong. Please try again." };
  }
}

export const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
export const int = (fd: FormData, k: string, min = 0, max = 100_000_000) => {
  const raw = String(fd.get(k) ?? "").replace(/[,\s]/g, "");
  const n = Number(raw);
  if (raw === "" || !Number.isFinite(n)) throw new UserError(`Enter a number for ${k}.`);
  if (n < min || n > max) throw new UserError(`${k} must be between ${min} and ${max}.`);
  return Math.round(n);
};
export const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";
export const lines = (fd: FormData, k: string) => String(fd.get(k) ?? "").split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
