"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guarded, str, int, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { redeemGiftCard } from "@/lib/giftcards";
import { audit } from "@/lib/audit";
import { sendGiftCard } from "@/lib/messages";
import { kes } from "@/lib/format";

export async function redeem(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("giftcards.redeem", async (u) => {
    const id = str(fd, "id");
    const amount = int(fd, "amountKes", 1);
    const left = await redeemGiftCard(id, amount, str(fd, "note", 200), u);
    revalidatePath(`/admin/gift-cards/${id}`);
    return `${kes(amount)} redeemed. ${left ? `${kes(left)} left on the card.` : "The card is now fully used."}`;
  });
}

export async function voidCard(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("giftcards.manage", async (u) => {
    const id = str(fd, "id");
    const g = await prisma.giftCard.findUniqueOrThrow({ where: { id } });
    if (g.status !== "ACTIVE" && g.status !== "PENDING_PAYMENT") throw new UserError("This card can't be cancelled.");
    await prisma.giftCard.update({ where: { id }, data: { status: "VOID" } });
    await audit(u, "giftcard.void", "GiftCard", id, { reason: str(fd, "reason"), balanceKes: g.balanceKes });
    revalidatePath(`/admin/gift-cards/${id}`);
    return "Card cancelled. Refund the buyer under Payments if money is due back.";
  });
}

export async function resendCard(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("giftcards.manage", async (u) => {
    const id = str(fd, "id");
    const g = await prisma.giftCard.findUniqueOrThrow({ where: { id } });
    if (g.status !== "ACTIVE") throw new UserError("Only an active card can be sent.");
    await sendGiftCard(g);
    await audit(u, "giftcard.resend", "GiftCard", id);
    return "Sent again to the recipient and the buyer.";
  });
}
