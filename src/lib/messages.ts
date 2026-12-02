import "server-only";
import type { Booking, Enquiry, GiftCard, Payment } from "@prisma/client";
import { appUrl } from "./request";
import { SITE, occasionName } from "./site";
import { fmtDateLong, fmtTime } from "./dates";
import { firstName, kes, plural } from "./format";
import { getSettings } from "./settings";
import { sendEmail, sendText, sendWhatsApp, whatsappConfigured, type Attachment } from "./notify";

/**
 * Every message the platform sends, in one place. Each has an email (with the crest)
 * and a short text for SMS / WhatsApp. Nothing here throws: a failed message must
 * never undo a booking or a payment.
 */

type Msg = { subject: string; heading: string; lines: string[]; facts?: [string, string][]; cta?: { label: string; url: string }; text: string; footnote?: string };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function emailHtml(m: Msg) {
  const facts = m.facts?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;border-top:1px solid #e2d6bc">${m.facts
        .map(([k, v]) => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2d6bc;font:600 11px Arial,sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:#7a5a1a;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid #e2d6bc;font:15px Georgia,serif;color:#1c1f1c">${esc(v).replace(/\n/g, "<br>")}</td></tr>`)
        .join("")}</table>`
    : "";
  const cta = m.cta ? `<p style="margin:28px 0 8px;text-align:center"><a href="${esc(m.cta.url)}" style="display:inline-block;background:#14432b;color:#f3dc8e;border:1px solid #c9a24b;padding:14px 28px;font:700 12px Arial,sans-serif;letter-spacing:2.5px;text-transform:uppercase;text-decoration:none">${esc(m.cta.label)}</a></p>` : "";
  return `<!doctype html><html lang="en"><body style="margin:0;background:#efe4cc;padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fbf7ee;border:1px solid #e2d6bc">
<tr><td style="background:#0a2618;padding:28px 24px;text-align:center;border-bottom:3px solid #c9a24b">
<img src="${appUrl()}/brand/crest-240.png" width="72" alt="The Lord Erroll crest" style="display:block;margin:0 auto 10px;border:0">
<div style="font:italic 22px Georgia,serif;color:#efe7d3">The Lord Erroll</div>
<div style="font:600 10px Arial,sans-serif;letter-spacing:4px;text-transform:uppercase;color:#c9a24b;margin-top:6px">Gourmet Restaurant</div></td></tr>
<tr><td style="padding:32px 28px 28px">
<h1 style="margin:0 0 18px;font:normal 26px Georgia,serif;color:#14432b;line-height:1.25">${esc(m.heading)}</h1>
${m.lines.map((l) => `<p style="margin:0 0 14px;font:15px/1.7 Arial,sans-serif;color:#1c1f1c">${esc(l)}</p>`).join("")}
${facts}${cta}
${m.footnote ? `<p style="margin:22px 0 0;font:13px/1.6 Arial,sans-serif;color:#4f514a">${esc(m.footnote)}</p>` : ""}
</td></tr>
<tr><td style="padding:20px 28px;border-top:1px solid #e2d6bc;text-align:center;font:12px/1.7 Arial,sans-serif;color:#4f514a">
${SITE.name}<br>${SITE.address}<br><a href="${SITE.phoneHref}" style="color:#14432b">${SITE.phone}</a> · <a href="mailto:${SITE.email}" style="color:#14432b">${SITE.email}</a> · <a href="${SITE.websiteHref}" style="color:#14432b">${SITE.website}</a></td></tr>
</table></td></tr></table></body></html>`;
}

const emailText = (m: Msg) => [m.heading, "", ...m.lines, "", ...(m.facts ?? []).map(([k, v]) => `${k}: ${v}`), ...(m.cta ? ["", `${m.cta.label}: ${m.cta.url}`] : []), ...(m.footnote ? ["", m.footnote] : []), "", `${SITE.name}, ${SITE.address}`, `${SITE.phone} · ${SITE.email}`].join("\n");

async function deliver(to: { email?: string | null; phone?: string | null }, m: Msg, kind: string, ref: string | null, attachments?: Attachment[]) {
  const jobs: Promise<unknown>[] = [];
  if (to.email) jobs.push(sendEmail({ to: to.email, subject: m.subject, html: emailHtml(m), text: emailText(m), kind, ref, attachments }));
  if (to.phone) jobs.push(sendText(to.phone, m.text, kind, ref));
  await Promise.allSettled(jobs);
}

/** Wraps a sender so it can never throw into a booking or payment flow. */
const safely = <A extends unknown[]>(fn: (...a: A) => Promise<void>) => async (...a: A) => {
  try {
    await fn(...a);
  } catch (e) {
    console.error("[messages] failed to send", e);
  }
};

// ─── Links ───────────────────────────────────────────────────────────────

export const bookingUrl = (b: Pick<Booking, "ref" | "token">) => `${appUrl()}/booking/${b.ref}?t=${b.token}`;
export const enquiryUrl = (e: Pick<Enquiry, "ref" | "token">) => `${appUrl()}/enquiry/${e.ref}?t=${e.token}`;
export const giftCardUrl = (g: Pick<GiftCard, "token">) => `${appUrl()}/gift-cards/card/${g.token}`;

type B = Booking & { section?: { name: string } | null };
const when = (b: Pick<Booking, "date" | "time">) => `${fmtDateLong(b.date)} at ${fmtTime(b.time)}`;
const bookingFacts = (b: B): [string, string][] => [
  ["Reference", b.ref],
  ["When", when(b)],
  ["Party", `${plural(b.guests, "guest")} · ${occasionName(b.occasion)}`],
  ...(b.section ? ([["Seating", b.section.name]] as [string, string][]) : []),
  ...(b.depositKes ? ([["Deposit", kes(b.depositKes)], ...(b.totalKes > b.depositKes ? [["Balance at the restaurant", kes(b.totalKes - b.depositKes)] as [string, string]] : [])] as [string, string][]) : []),
];

// ─── Guest: bookings ─────────────────────────────────────────────────────

export const sendBookingReceived = safely(async (b: B, minutes: number) => {
  const url = bookingUrl(b);
  const hold = minutes >= 120 ? `${Math.round(minutes / 60)} hours` : `${minutes} minutes`;
  await deliver(b, {
    subject: `We are holding your table · ${b.ref}`,
    heading: `Thank you, ${firstName(b.name)}. Your table is on hold.`,
    lines: [`We have reserved your table for ${hold} while you pay the deposit of ${kes(b.depositKes)}. Your booking is confirmed as soon as the payment goes through.`],
    facts: bookingFacts(b),
    cta: { label: "Pay the deposit", url },
    text: `The Lord Erroll: we are holding your table for ${when(b)} (${plural(b.guests, "guest")}), ref ${b.ref}, for ${hold}. Pay the ${kes(b.depositKes)} deposit to confirm: ${url}`,
  }, "booking_received", b.ref);
});

export const sendBookingConfirmed = safely(async (b: B, payment: Payment | null, pdf?: Buffer) => {
  const url = bookingUrl(b);
  await deliver(b, {
    subject: `Your table is confirmed · ${b.ref}`,
    heading: `It is confirmed, ${firstName(b.name)}. We look forward to welcoming you.`,
    lines: [payment ? `We have received your deposit of ${kes(payment.amountKes)}${payment.receiptNo ? ` (receipt ${payment.receiptNo})` : ""}. It will be deducted from your bill on the day.` : "Your reservation is confirmed. There is nothing more to do until the day."],
    facts: bookingFacts(b),
    cta: { label: "View your booking", url },
    footnote: "You can add the booking to your calendar, download the confirmation or tell us about a change from the link above.",
    text: `The Lord Erroll: your table is CONFIRMED for ${when(b)}, ${plural(b.guests, "guest")}. Ref ${b.ref}.${payment ? ` Deposit ${kes(payment.amountKes)} received.` : ""} Details: ${url}`,
  }, "booking_confirmed", b.ref, pdf ? [{ filename: `Lord-Erroll-${b.ref}.pdf`, content: pdf }] : undefined);
});

export const sendReminder = safely(async (b: B, which: "48h" | "day") => {
  const url = bookingUrl(b);
  const day = which === "day";
  await deliver(b, {
    subject: day ? `See you today at ${fmtTime(b.time)} · ${b.ref}` : `Your table in two days · ${b.ref}`,
    heading: day ? `We are setting your table, ${firstName(b.name)}.` : `Two days to go, ${firstName(b.name)}.`,
    lines: [day ? `We look forward to seeing you today at ${fmtTime(b.time)}. If your plans have changed, please call us on ${SITE.phone}.` : "A gentle reminder of your reservation. If your numbers or dietary requirements have changed, let us know and we will take care of it."],
    facts: bookingFacts(b),
    cta: { label: "View your booking", url },
    text: day ? `The Lord Erroll: we look forward to seeing you today at ${fmtTime(b.time)}, ${plural(b.guests, "guest")}. Ref ${b.ref}. Any change? Call ${SITE.phone}.` : `The Lord Erroll: a reminder of your table on ${when(b)}, ${plural(b.guests, "guest")}. Ref ${b.ref}. Changes: ${url}`,
  }, day ? "reminder_day" : "reminder_48h", b.ref);
});

export const sendRescheduled = safely(async (b: B) => {
  const url = bookingUrl(b);
  await deliver(b, {
    subject: `Your booking has moved · ${b.ref}`,
    heading: `Your new time is set, ${firstName(b.name)}.`,
    lines: ["Your reservation has been changed. The new details are below; your deposit carries over."],
    facts: bookingFacts(b),
    cta: { label: "View your booking", url },
    text: `The Lord Erroll: your booking ${b.ref} is now ${when(b)}, ${plural(b.guests, "guest")}. Details: ${url}`,
  }, "booking_rescheduled", b.ref);
});

export const sendCancelled = safely(async (b: B, note: string) => {
  await deliver(b, {
    subject: `Your booking is cancelled · ${b.ref}`,
    heading: `Your booking has been cancelled.`,
    lines: [`Your reservation for ${when(b)} has been cancelled.`, note, `We hope to welcome you another time. To book again, visit ${appUrl()} or call ${SITE.phone}.`].filter(Boolean),
    facts: [["Reference", b.ref]],
    text: `The Lord Erroll: booking ${b.ref} for ${when(b)} is cancelled. ${note} Questions? ${SITE.phone}`.replace(/\s+/g, " "),
  }, "booking_cancelled", b.ref);
});

export const sendHoldExpired = safely(async (b: B) => {
  await deliver(b, {
    subject: `Your table hold has ended · ${b.ref}`,
    heading: `We have released your table, ${firstName(b.name)}.`,
    lines: [`We did not receive the deposit in time, so the table for ${when(b)} is available to other guests again. No money has been taken.`, "You are welcome to book again whenever you are ready."],
    cta: { label: "Book a table", url: `${appUrl()}/book` },
    text: `The Lord Erroll: the hold on your table for ${when(b)} has ended as no deposit was received. Nothing was charged. Book again: ${appUrl()}/book`,
  }, "hold_expired", b.ref);
});

export const sendThankYou = safely(async (b: B) => {
  const { links } = await getSettings();
  await deliver(b, {
    subject: "Thank you for dining with us",
    heading: `Thank you, ${firstName(b.name)}.`,
    lines: ["It was a pleasure to have you with us at The Lord Erroll. We hope the occasion was everything you wished for.", links.feedbackUrl ? "If you have a moment, we would be grateful to hear how we did." : "We would be delighted to welcome you back."],
    cta: links.feedbackUrl ? { label: "Share your feedback", url: links.feedbackUrl } : { label: "Book again", url: `${appUrl()}/book` },
    text: `The Lord Erroll: thank you for dining with us, ${firstName(b.name)}. ${links.feedbackUrl ? `We would love your feedback: ${links.feedbackUrl}` : "We hope to welcome you back soon."}`,
  }, "thank_you", b.ref);
});

export const sendRefund = safely(async (to: { name: string; email?: string | null; phone?: string | null }, ref: string, amountKes: number, full: boolean) => {
  await deliver(to, {
    subject: `Your refund · ${ref}`,
    heading: `A refund is on its way, ${firstName(to.name)}.`,
    lines: [`We have issued a ${full ? "full" : "partial"} refund of ${kes(amountKes)} for ${ref}. It returns to your original payment method, usually within 7 working days.`],
    text: `The Lord Erroll: we have issued a refund of ${kes(amountKes)} for ${ref}. It returns to your original payment method within 7 working days.`,
  }, "refund_issued", ref);
});

// ─── Guest: enquiries ────────────────────────────────────────────────────

export const sendEnquiryReceived = safely(async (e: Enquiry) => {
  const url = enquiryUrl(e);
  await deliver({ email: e.email, phone: e.phone }, {
    subject: `We have your enquiry · ${e.ref}`,
    heading: `Thank you, ${firstName(e.contactName)}. We have your enquiry.`,
    lines: ["Our events team will be in touch within one working day to talk through your plans and prepare a quote."],
    facts: [["Reference", e.ref], ["Event", e.eventType], ["Preferred date", fmtDateLong(e.preferredDate)], ["Guests", String(e.guests)]],
    cta: { label: "Follow your enquiry", url },
    text: `The Lord Erroll: thank you, we have your events enquiry ${e.ref} for ${fmtDateLong(e.preferredDate)}. Our events team will be in touch within one working day. Status: ${url}`,
  }, "enquiry_received", e.ref);
});

export const sendEnquiryQuote = safely(async (e: Enquiry) => {
  const url = enquiryUrl(e);
  await deliver({ email: e.email, phone: e.phone }, {
    subject: `Your quote from The Lord Erroll · ${e.ref}`,
    heading: `Your quote is ready, ${firstName(e.contactName)}.`,
    lines: [e.quoteNote || "We have prepared a quote for your event.", e.depositKes ? `To secure the date, a deposit of ${kes(e.depositKes)} can be paid online by M-Pesa or card.` : ""].filter(Boolean),
    facts: [["Reference", e.ref], ["Event", e.eventType], ["Date", fmtDateLong(e.preferredDate)], ["Guests", String(e.guests)], ...(e.quoteKes ? [["Quote", kes(e.quoteKes)] as [string, string]] : []), ...(e.depositKes ? [["Deposit to confirm", kes(e.depositKes)] as [string, string]] : [])],
    cta: { label: e.depositKes ? "View quote and pay deposit" : "View your quote", url },
    text: `The Lord Erroll: your quote for ${e.ref} is ready${e.quoteKes ? ` (${kes(e.quoteKes)})` : ""}.${e.depositKes ? ` Pay the ${kes(e.depositKes)} deposit to secure the date:` : " View it here:"} ${url}`,
  }, "enquiry_quote", e.ref);
});

export const sendEnquiryStatus = safely(async (e: Enquiry, line: string) => {
  const url = enquiryUrl(e);
  await deliver({ email: e.email, phone: e.phone }, {
    subject: `An update on your event · ${e.ref}`,
    heading: `An update on your event, ${firstName(e.contactName)}.`,
    lines: [line],
    facts: [["Reference", e.ref], ["Event", e.eventType], ["Date", fmtDateLong(e.preferredDate)]],
    cta: { label: "Follow your enquiry", url },
    text: `The Lord Erroll: ${line} Ref ${e.ref}. ${url}`,
  }, "enquiry_status", e.ref);
});

// ─── Guest: gift cards ───────────────────────────────────────────────────

export const sendGiftCard = safely(async (g: GiftCard) => {
  const url = giftCardUrl(g);
  const m: Msg = {
    subject: `${g.purchaserName} has sent you a gift from The Lord Erroll`,
    heading: `A gift for you, ${firstName(g.recipientName)}.`,
    lines: [`${g.purchaserName} has sent you a Lord Erroll gift card worth ${kes(g.amountKes)}.`, g.message ? `“${g.message}”` : "", "Present the code below when you settle your bill. It can be used across more than one visit until the balance runs out."].filter(Boolean),
    facts: [["Gift card code", g.code], ["Value", kes(g.amountKes)], ...(g.expiresAt ? [["Valid until", fmtDateLong(g.expiresAt.toISOString().slice(0, 10))] as [string, string]] : [])],
    cta: { label: "View your gift card", url },
    text: `The Lord Erroll: ${g.purchaserName} has sent you a gift card worth ${kes(g.amountKes)}. Code ${g.code}. View it: ${url}`,
  };
  const jobs: Promise<unknown>[] = [];
  if (g.deliverVia === "WHATSAPP" && g.recipientPhone) jobs.push(whatsappConfigured() ? sendWhatsApp(g.recipientPhone, m.text, "giftcard_delivered", g.code) : sendText(g.recipientPhone, m.text, "giftcard_delivered", g.code));
  if (g.recipientEmail) jobs.push(sendEmail({ to: g.recipientEmail, subject: m.subject, html: emailHtml(m), text: emailText(m), kind: "giftcard_delivered", ref: g.code }));
  await Promise.allSettled(jobs);
  // The buyer always gets a copy, so the gift is never lost if the recipient's details were mistyped.
  await deliver({ email: g.purchaserEmail, phone: g.purchaserPhone }, {
    subject: `Your gift card for ${g.recipientName} has been sent`,
    heading: `Your gift is on its way, ${firstName(g.purchaserName)}.`,
    lines: [`We have sent a ${kes(g.amountKes)} gift card to ${g.recipientName}. A copy of the card is below in case you would like to pass it on yourself.`],
    facts: [["Gift card code", g.code], ["Value", kes(g.amountKes)], ["For", g.recipientName]],
    cta: { label: "View the gift card", url },
    text: `The Lord Erroll: your ${kes(g.amountKes)} gift card for ${g.recipientName} has been sent. Code ${g.code}. ${url}`,
  }, "giftcard_receipt", g.code);
});

// ─── Staff alerts ────────────────────────────────────────────────────────

export const alertStaff = safely(async (subject: string, lines: string[], path: string, opts: { events?: boolean } = {}) => {
  const { staff } = await getSettings();
  const env = (process.env.STAFF_ALERT_EMAILS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const emails = new Set([...staff.alertEmails, ...env, ...(opts.events && staff.eventsEmail ? [staff.eventsEmail] : [])]);
  const phones = new Set([...staff.alertPhones, ...(opts.events && staff.eventsWhatsapp ? [staff.eventsWhatsapp] : [])]);
  const url = `${appUrl()}${path}`;
  const m: Msg = { subject, heading: subject, lines, cta: { label: "Open in the dashboard", url }, text: `Lord Erroll staff: ${subject}. ${lines.join(" ")} ${url}` };
  await Promise.allSettled([
    ...[...emails].map((to) => sendEmail({ to, subject: `[Staff] ${subject}`, html: emailHtml(m), text: emailText(m), kind: "staff_alert" })),
    ...[...phones].map((to) => sendText(to, m.text, "staff_alert")),
  ]);
});
