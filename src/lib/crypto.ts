import "server-only";
import crypto from "crypto";
import { authSecret } from "./request";

/** Seals small secrets at rest (staff 2FA keys) with AES-256-GCM, keyed from AUTH_SECRET. */
const key = () => crypto.createHmac("sha256", authSecret()).update("seal:v1").digest();

export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${[iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".")}`;
}

export function decrypt(sealed: string): string {
  const [v, iv, tag, enc] = sealed.split(".");
  if (v !== "v1") throw new Error("Unknown ciphertext version");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
}

export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString("base64url");

/** Unambiguous characters for references people read aloud or type (no 0/O, 1/I/L). */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export function randomCode(len: number) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return s;
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
