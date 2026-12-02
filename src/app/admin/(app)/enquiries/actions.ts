"use server";

import { revalidatePath } from "next/cache";
import type { EnquiryStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { guarded, str, int, bool, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { sendEnquiryQuote, sendEnquiryStatus } from "@/lib/messages";
import { ENQUIRY_STATUS_LABEL } from "@/lib/site";

const NOTE: Partial<Record<EnquiryStatus, string>> = {
  CONFIRMED: "Your event is confirmed. We look forward to hosting you.",
  CANCELLED: "Your event enquiry has been closed. If this is unexpected, please call us.",
  COMPLETED: "Thank you for celebrating with us at The Lord Erroll.",
};

export async function setEnquiryStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("enquiries", async (u) => {
    const id = str(fd, "id");
    const status = str(fd, "status") as EnquiryStatus;
    if (!(status in ENQUIRY_STATUS_LABEL)) throw new UserError("Choose a status.");
    const e = await prisma.enquiry.update({ where: { id }, data: { status } });
    await audit(u, "enquiry.status", "Enquiry", id, { status });
    if (bool(fd, "notify") && NOTE[status]) await sendEnquiryStatus(e, NOTE[status]!);
    revalidatePath("/admin", "layout");
    return `Moved to ${ENQUIRY_STATUS_LABEL[status]}.`;
  });
}

export async function saveEnquiryNotes(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("enquiries", async (u) => {
    const id = str(fd, "id");
    await prisma.enquiry.update({ where: { id }, data: { staffNotes: str(fd, "staffNotes", 3000) } });
    await audit(u, "enquiry.notes", "Enquiry", id);
    revalidatePath(`/admin/enquiries/${id}`);
  });
}

/** Saves the quote and sends it to the guest with a link to pay the deposit online. */
export async function sendQuote(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("enquiries", async (u) => {
    const id = str(fd, "id");
    const quoteKes = int(fd, "quoteKes", 0);
    const depositKes = int(fd, "depositKes", 0);
    if (depositKes > quoteKes && quoteKes > 0) throw new UserError("The deposit can't be more than the quote.");
    const before = await prisma.enquiry.findUniqueOrThrow({ where: { id }, include: { payments: { where: { status: "PAID" } } } });
    if (before.payments.length) throw new UserError("A deposit has already been paid on this enquiry, so the quote can no longer be changed here.");
    if (["CANCELLED", "COMPLETED"].includes(before.status)) throw new UserError("Reopen the enquiry before sending a quote.");
    const e = await prisma.enquiry.update({ where: { id }, data: { quoteKes: quoteKes || null, depositKes: depositKes || null, quoteNote: str(fd, "quoteNote", 2000), quoteSentAt: new Date(), status: "QUOTE_SENT" } });
    await audit(u, "enquiry.quote", "Enquiry", id, { quoteKes, depositKes });
    await sendEnquiryQuote(e);
    revalidatePath("/admin", "layout");
    return depositKes ? "Quote sent with a link to pay the deposit by M-Pesa or card." : "Quote sent.";
  });
}
