import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { settlePaystack } from "@/lib/payments/core";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

/** Where Paystack sends the guest back. The payment is verified with Paystack here, not trusted from the URL. */
export default async function PayReturn({ searchParams }: { searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const q = await searchParams;
  const reference = String(q.reference || q.trxref || "").slice(0, 80);
  const pay = reference ? await settlePaystack(reference).catch(() => null) : null;
  if (pay) {
    const full = await prisma.payment.findUnique({ where: { id: pay.id }, include: { booking: true, enquiry: true, giftCard: true } });
    if (full?.booking) redirect(`/booking/${full.booking.ref}?t=${full.booking.token}`);
    if (full?.enquiry) redirect(`/enquiry/${full.enquiry.ref}?t=${full.enquiry.token}`);
    if (full?.giftCard) redirect(`/gift-cards/card/${full.giftCard.token}`);
  }
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="display text-[2.2rem] text-emerald">We could not find that payment</h1>
      <p className="mt-4 text-ink-soft">If you have just paid, please use the link in your email or text message to see your booking, or call us on <a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a>.</p>
      <Link href="/find" className="btn btn-green mt-8">Find my booking</Link>
    </div>
  );
}
