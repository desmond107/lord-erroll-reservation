import "server-only";
import fs from "fs/promises";
import path from "path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { prisma } from "./db";
import { SITE, occasionName, BOOKING_STATUS_LABEL } from "./site";
import { fmtDateLong, fmtTime } from "./dates";
import { kes, plural } from "./format";
import type { AddOnLine, MenuSnapshot } from "./pricing";
import { prettyPhone } from "./phone";

const COL = { green: rgb(0.078, 0.263, 0.169), gold: rgb(0.788, 0.635, 0.294), goldInk: rgb(0.478, 0.353, 0.102), ink: rgb(0.11, 0.122, 0.11), soft: rgb(0.36, 0.36, 0.33), line: rgb(0.886, 0.839, 0.737), paper: rgb(0.984, 0.969, 0.933) };

/** Text that never contains characters outside the embedded fonts. */
const clean = (s: string) => s.replace(/[^\x20-\x7E -ÿ–—‘’“”•·]/g, "?");

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = [];
  for (const para of clean(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** The guest's booking confirmation: crest, reference, details, menu choices and payment. */
export async function bookingPdf(bookingId: string): Promise<Buffer> {
  const b = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId }, include: { section: true, payments: { where: { status: { in: ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"] } }, orderBy: { paidAt: "asc" } } } });
  const dir = path.join(process.cwd(), "src/assets/fonts");
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`Booking confirmation ${b.ref}`);
  pdf.setAuthor(SITE.name);
  // Pre-subset static TTFs embed reliably; pdf-lib's own subsetting drops glyphs.
  const [serifB, sansB, boldB, crestB] = await Promise.all([fs.readFile(path.join(dir, "Cormorant-SemiBold.ttf")), fs.readFile(path.join(dir, "Inter-Regular.ttf")), fs.readFile(path.join(dir, "Inter-SemiBold.ttf")), fs.readFile(path.join(process.cwd(), "public/brand/logo-full.png"))]);
  const serif = await pdf.embedFont(serifB, { subset: false });
  const sans = await pdf.embedFont(sansB, { subset: false });
  const bold = await pdf.embedFont(boldB, { subset: false });
  const logo = await pdf.embedPng(crestB);

  const W = 595.28;
  const H = 841.89;
  const M = 56;
  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - 48;
  const frame = (p: PDFPage) => {
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: COL.paper });
    p.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: COL.gold, borderWidth: 0.8 });
    p.drawRectangle({ x: 28, y: 28, width: W - 56, height: H - 56, borderColor: COL.line, borderWidth: 0.5 });
  };
  frame(page);
  const need = (h: number) => {
    if (y - h < 70) {
      page = pdf.addPage([W, H]);
      frame(page);
      y = H - 64;
    }
  };
  const center = (s: string, font: PDFFont, size: number, color = COL.ink) => {
    const t = clean(s);
    page.drawText(t, { x: (W - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color });
  };
  const rule = () => {
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: COL.line });
  };
  const heading = (s: string) => {
    need(40);
    y -= 26;
    page.drawText(clean(s.toUpperCase()), { x: M, y, size: 8, font: bold, color: COL.goldInk });
    y -= 8;
    rule();
    y -= 4;
  };
  const row = (k: string, v: string, strong = false) => {
    const lines = wrap(v, strong ? bold : sans, 10.5, W - M * 2 - 150);
    need(lines.length * 15 + 4);
    y -= 15;
    page.drawText(clean(k), { x: M, y, size: 10.5, font: sans, color: COL.soft });
    lines.forEach((l, i) => page.drawText(l, { x: M + 150, y: y - i * 15, size: 10.5, font: strong ? bold : sans, color: COL.ink }));
    y -= (lines.length - 1) * 15;
  };

  const lw = 110;
  const lh = (lw * logo.height) / logo.width;
  page.drawImage(logo, { x: (W - lw) / 2, y: y - lh, width: lw, height: lh });
  y -= lh + 30;
  center(b.status === "CONFIRMED" || b.status === "SEATED" || b.status === "COMPLETED" ? "Booking Confirmation" : `Booking · ${BOOKING_STATUS_LABEL[b.status]}`, serif, 26, COL.green);
  y -= 22;
  center(`Reference ${b.ref}`, bold, 11, COL.goldInk);
  y -= 10;

  heading("Your reservation");
  row("Name", b.name);
  row("Date", fmtDateLong(b.date), true);
  row("Time", fmtTime(b.time), true);
  row("Party", `${plural(b.guests, "guest")} · ${occasionName(b.occasion)}`);
  row("Seating", b.section?.name ?? "To be arranged by our host");
  row("Phone", prettyPhone(b.phone));
  if (b.requests) row("Special requests", b.requests);

  const menu = b.menu as unknown as MenuSnapshot;
  const addOns = b.addOns as unknown as AddOnLine[];
  heading("Menu");
  row("Menu", b.menuMode === "A_LA_CARTE" ? "À la carte, ordered at the table" : `${menu.title} · ${kes(menu.pricePerHeadKes)} per guest`);
  for (const g of menu.guests ?? []) {
    const bits = [...g.choices.map((c) => c.dish), ...g.dietary, g.allergies ? `Allergies: ${g.allergies}` : ""].filter(Boolean);
    if (bits.length) row(g.label, bits.join(" · "));
  }
  for (const a of addOns ?? []) row(a.name, `${a.qty} × ${kes(a.unitKes)} = ${kes(a.totalKes)}`);

  const paid = b.payments.reduce((n, p) => n + p.amountKes - p.refundedKes, 0);
  heading("Payment");
  if (b.totalKes) row("Estimated total", kes(b.totalKes));
  row("Deposit", b.depositKes ? `${kes(b.depositKes)} (${b.depositRule})` : "No deposit required");
  for (const p of b.payments) row(`Receipt ${p.receiptNo ?? ""}`, `${kes(p.amountKes)} · ${p.method === "MPESA" ? `M-Pesa${p.providerTxnId ? ` ${p.providerTxnId}` : ""}` : p.method === "PAYSTACK" ? "Paystack" : "Paid at the restaurant"}${p.refundedKes ? ` · refunded ${kes(p.refundedKes)}` : ""}`);
  if (b.totalKes) row("Balance at the restaurant", kes(Math.max(0, b.totalKes - paid)), true);
  else if (paid) row("Deducted from your bill", kes(paid), true);

  need(90);
  y -= 30;
  rule();
  y -= 18;
  for (const l of wrap("Your deposit is deducted from your bill on the day. Please see your booking page for our cancellation and refund policy, or to tell us about a change.", sans, 9, W - M * 2)) {
    page.drawText(l, { x: M, y, size: 9, font: sans, color: COL.soft });
    y -= 13;
  }
  const foot = `${SITE.name} · ${SITE.address} · ${SITE.phone} · ${SITE.email}`;
  for (const p of pdf.getPages()) p.drawText(clean(foot), { x: (W - sans.widthOfTextAtSize(clean(foot), 8)) / 2, y: 40, size: 8, font: sans, color: COL.soft });
  return Buffer.from(await pdf.save());
}
