import "server-only";
import { z } from "zod";
import { prisma } from "./db";
import { UserError } from "./errors";
import { randomCode, randomToken } from "./crypto";
import { isPhone, normPhone } from "./phone";
import { getSettings } from "./settings";
import { audit } from "./audit";
import { kes } from "./format";

export const giftCardInput = z.object({
  amountKes: z.number().int(),
  purchaserName: z.string().trim().min(2, "Please tell us your name.").max(80),
  purchaserPhone: z.string().trim().max(24),
  purchaserEmail: z.string().trim().toLowerCase().email("Your email address doesn't look right.").max(160),
  recipientName: z.string().trim().min(2, "Who is the gift for?").max(80),
  deliverVia: z.enum(["EMAIL", "WHATSAPP"]),
  recipientEmail: z.string().trim().toLowerCase().max(160).default(""),
  recipientPhone: z.string().trim().max(24).default(""),
  message: z.string().trim().max(300).default(""),
});

export async function newGiftCode() {
  for (let i = 0; i < 8; i++) {
    const code = `LE-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
    if (!(await prisma.giftCard.findUnique({ where: { code }, select: { id: true } }))) return code;
  }
  throw new Error("Could not generate a gift card code");
}

export async function createGiftCard(raw: unknown) {
  const p = giftCardInput.safeParse(raw);
  if (!p.success) throw new UserError(p.error.issues[0]?.message || "Please check the form and try again.");
  const d = p.data;
  const { giftCards } = await getSettings();
  if (d.amountKes < giftCards.minKes || d.amountKes > giftCards.maxKes) throw new UserError(`Gift cards can be from ${kes(giftCards.minKes)} to ${kes(giftCards.maxKes)}.`);
  const purchaserPhone = normPhone(d.purchaserPhone);
  if (!isPhone(purchaserPhone)) throw new UserError("Please enter your phone number with the country code, for example +254 712 345 678.");
  let recipientPhone = "";
  if (d.deliverVia === "WHATSAPP") {
    recipientPhone = normPhone(d.recipientPhone);
    if (!isPhone(recipientPhone)) throw new UserError("Please enter the recipient's WhatsApp number with the country code.");
  } else if (!z.string().email().safeParse(d.recipientEmail).success) throw new UserError("Please enter the recipient's email address.");
  const g = await prisma.giftCard.create({ data: { ...d, purchaserPhone, recipientPhone, recipientEmail: d.deliverVia === "EMAIL" ? d.recipientEmail : "", balanceKes: 0, code: await newGiftCode(), token: randomToken(24) } });
  await audit("guest", "giftcard.create", "GiftCard", g.id, { amountKes: g.amountKes });
  return g;
}

/** Takes an amount off a card at the till. Locks the card so two tills cannot spend the same balance. */
export async function redeemGiftCard(id: string, amountKes: number, note: string, by: { id: string; email: string }) {
  if (!Number.isInteger(amountKes) || amountKes < 1) throw new UserError("Enter the amount to redeem.");
  const left = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${id} FOR UPDATE`;
    const g = await tx.giftCard.findUniqueOrThrow({ where: { id } });
    if (g.status !== "ACTIVE") throw new UserError(g.status === "REDEEMED" ? "This card has been fully used." : g.status === "VOID" ? "This card has been cancelled." : "This card has not been paid for yet.");
    if (g.expiresAt && g.expiresAt < new Date()) throw new UserError("This card has expired.");
    if (amountKes > g.balanceKes) throw new UserError(`Only ${kes(g.balanceKes)} is left on this card.`);
    const balanceKes = g.balanceKes - amountKes;
    await tx.giftRedemption.create({ data: { cardId: id, amountKes, note: note.slice(0, 200), byLabel: by.email } });
    await tx.giftCard.update({ where: { id }, data: { balanceKes, status: balanceKes === 0 ? "REDEEMED" : "ACTIVE" } });
    return balanceKes;
  });
  await audit(by, "giftcard.redeem", "GiftCard", id, { amountKes, left });
  return left;
}
