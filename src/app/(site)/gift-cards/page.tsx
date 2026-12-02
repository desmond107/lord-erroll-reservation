import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { GoldRule } from "@/components/brand";
import { GiftCardForm } from "./GiftCardForm";

export const metadata: Metadata = {
  title: "Gift Cards",
  description: "Send a Lord Erroll gift card by email or WhatsApp in moments. Choose an amount, add a personal note and pay by M-Pesa or card.",
};

export default async function GiftCardsPage() {
  const { giftCards } = await getSettings();
  return (
    <div className="bg-ivory px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-5xl">
        <div className="mx-auto max-w-2xl text-center">
          <p className="eyebrow">Gift cards</p>
          <h1 className="display mt-4 text-[2.4rem] text-emerald sm:text-[3.2rem]">The gift of a long lunch</h1>
          <GoldRule className="mt-6" />
          <p className="mt-6 leading-relaxed text-ink-soft">Delivered by email or WhatsApp within moments of payment, with your own message. Redeemable at the restaurant{giftCards.validMonths > 0 ? ` for ${giftCards.validMonths} months` : ""}, across as many visits as the balance allows.</p>
        </div>
        <GiftCardForm presets={giftCards.presets} minKes={giftCards.minKes} maxKes={giftCards.maxKes} />
      </div>
    </div>
  );
}
