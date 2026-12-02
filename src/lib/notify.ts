import "server-only";
import type { Channel, DeliveryStatus } from "@prisma/client";
import { prisma } from "./db";
import { rateLimit } from "./ratelimit";
import { normPhone, maskEmail, maskPhone } from "./phone";
import { SITE } from "./site";

/**
 * Outbound messaging. Each provider is optional: without credentials, messages are
 * logged to the console and recorded as SKIPPED, so local development and the tests
 * run without accounts. In development the last messages are kept in memory (the
 * "outbox") so the tests can read them.
 *
 * Recipients are stored masked in NotificationLog.
 */

export type SendResult = { status: DeliveryStatus; error?: string };
export type Attachment = { filename: string; content: Buffer };

const mask = (to: string) => (to.includes("@") ? maskEmail(to) : maskPhone(to));

const g = globalThis as unknown as { __outbox?: { to: string; channel: string; kind: string; text: string; at: number }[] };
export function devOutbox() {
  return (g.__outbox ??= []);
}
function keepDev(channel: string, kind: string, to: string, text: string) {
  if (process.env.NODE_ENV === "production") return;
  const box = devOutbox();
  box.push({ channel, kind, to, text, at: Date.now() });
  if (box.length > 300) box.shift();
}

async function record(channel: Channel, kind: string, to: string, subject: string | null, ref: string | null, r: SendResult) {
  await prisma.notificationLog
    .create({ data: { channel, kind, to: mask(to), subject, ref, status: r.status, error: r.error?.slice(0, 500) } })
    .catch((e) => console.error("[notify] could not record delivery", e));
}

export const emailConfigured = () => !!process.env.RESEND_API_KEY;
export const smsConfigured = () => !!((process.env.AT_USERNAME && process.env.AT_API_KEY) || (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM));
export const whatsappConfigured = () => !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

export async function sendEmail(opts: { to: string; subject: string; html: string; text: string; kind: string; ref?: string | null; attachments?: Attachment[] }): Promise<SendResult> {
  const to = opts.to.trim();
  if (!to) return { status: "SKIPPED", error: "No recipient" };
  let result: SendResult;
  const key = process.env.RESEND_API_KEY;
  keepDev("EMAIL", opts.kind, to, `${opts.subject}\n${opts.text}`);
  if (!key) {
    console.info(`[email:not-configured] ${opts.kind} → ${mask(to)} · ${opts.subject}`);
    result = { status: "SKIPPED", error: "RESEND_API_KEY not set" };
  } else {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || `${SITE.shortName} <${SITE.email}>`,
          to: [to],
          subject: opts.subject,
          html: opts.html,
          text: opts.text,
          reply_to: process.env.EMAIL_REPLY_TO || SITE.email,
          attachments: opts.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString("base64") })),
        }),
        signal: AbortSignal.timeout(15000),
      });
      result = res.ok ? { status: "SENT" } : { status: "FAILED", error: `${res.status} ${await res.text()}` };
    } catch (e) {
      result = { status: "FAILED", error: String(e) };
    }
  }
  await record("EMAIL", opts.kind, to, opts.subject, opts.ref ?? null, result);
  return result;
}

async function underCap(channel: "sms" | "whatsapp") {
  const cap = Number(process.env.PAID_MESSAGES_HOURLY_CAP) || 500;
  return (await rateLimit(`paid-msg:${channel}`, cap, 3600)).ok;
}

/** SMS through Africa's Talking (AT_*) or Twilio (TWILIO_*), whichever is configured. */
export async function sendSms(rawTo: string, message: string, kind: string, ref?: string | null): Promise<SendResult> {
  const to = normPhone(rawTo);
  let result: SendResult;
  keepDev("SMS", kind, to, message);
  const { AT_USERNAME, AT_API_KEY, AT_SENDER_ID, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM } = process.env;
  if (!to) result = { status: "SKIPPED", error: "No phone number" };
  else if (!smsConfigured()) {
    console.info(`[sms:not-configured] ${kind} → ${mask(to)}`);
    result = { status: "SKIPPED", error: "No SMS provider configured" };
  } else if (!(await underCap("sms"))) {
    result = { status: "SKIPPED", error: "Hourly SMS cap reached" };
  } else {
    try {
      let res: Response;
      if (AT_USERNAME && AT_API_KEY) {
        const host = AT_USERNAME === "sandbox" ? "api.sandbox.africastalking.com" : "api.africastalking.com";
        const body = new URLSearchParams({ username: AT_USERNAME, to: `+${to}`, message });
        if (AT_SENDER_ID) body.set("from", AT_SENDER_ID);
        res = await fetch(`https://${host}/version1/messaging`, {
          method: "POST",
          headers: { apiKey: AT_API_KEY, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
          body,
          signal: AbortSignal.timeout(15000),
        });
      } else {
        res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`, {
          method: "POST",
          headers: { Authorization: `Basic ${Buffer.from(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ To: `+${to}`, From: TWILIO_FROM!, Body: message }),
          signal: AbortSignal.timeout(15000),
        });
      }
      result = res.ok ? { status: "SENT" } : { status: "FAILED", error: `${res.status} ${await res.text()}` };
    } catch (e) {
      result = { status: "FAILED", error: String(e) };
    }
  }
  await record("SMS", kind, to || "-", null, ref ?? null, result);
  return result;
}

/**
 * WhatsApp via the Meta Cloud API. Business-initiated messages need an approved template
 * (WHATSAPP_TEMPLATE) with one body variable {{1}} that receives the message text. If the
 * template has an image header, WHATSAPP_HEADER_IMAGE (a public URL of the crest) fills it,
 * which is how the logo appears on WhatsApp messages.
 */
export async function sendWhatsApp(rawTo: string, text: string, kind: string, ref?: string | null): Promise<SendResult> {
  const to = normPhone(rawTo);
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE, WHATSAPP_HEADER_IMAGE } = process.env;
  let result: SendResult;
  keepDev("WHATSAPP", kind, to, text);
  if (!to) result = { status: "SKIPPED", error: "No phone number" };
  else if (!whatsappConfigured()) {
    console.info(`[whatsapp:not-configured] ${kind} → ${mask(to)}`);
    result = { status: "SKIPPED", error: "WhatsApp Cloud API not configured" };
  } else if (!(await underCap("whatsapp"))) {
    result = { status: "SKIPPED", error: "Hourly WhatsApp cap reached" };
  } else {
    try {
      const components: unknown[] = [{ type: "body", parameters: [{ type: "text", text: text.replace(/\s*\n+\s*/g, " · ").slice(0, 1000) }] }];
      if (WHATSAPP_HEADER_IMAGE) components.unshift({ type: "header", parameters: [{ type: "image", image: { link: WHATSAPP_HEADER_IMAGE } }] });
      const res = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to, type: "template", template: { name: WHATSAPP_TEMPLATE || "reservation_notice", language: { code: "en" }, components } }),
        signal: AbortSignal.timeout(15000),
      });
      result = res.ok ? { status: "SENT" } : { status: "FAILED", error: `${res.status} ${await res.text()}` };
    } catch (e) {
      result = { status: "FAILED", error: String(e) };
    }
  }
  await record("WHATSAPP", kind, to || "-", null, ref ?? null, result);
  return result;
}

/** A short text to a phone: WhatsApp when it is set up, otherwise SMS. */
export function sendText(to: string, text: string, kind: string, ref?: string | null) {
  return whatsappConfigured() ? sendWhatsApp(to, text, kind, ref) : sendSms(to, text, kind, ref);
}
