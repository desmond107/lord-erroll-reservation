import type { Metadata } from "next";
import Image from "next/image";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { GoldRule } from "@/components/brand";
import { EnquiryForm } from "./EnquiryForm";

export const metadata: Metadata = {
  title: "Large Group and Events Enquiry",
  description: "Plan a large party, conference, wedding or year-end corporate event at The Lord Erroll, Nairobi. Tell us about your event and our events team will prepare a quote.",
};

const TYPE: Record<string, string> = { corporate: "Conference or meeting", wedding: "Wedding or reception", "office-party": "End-of-year office party", birthday: "Birthday or anniversary" };

export default async function EnquirePage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const { booking } = await getSettings();
  return (
    <>
      <section className="on-dark relative isolate overflow-hidden">
        <Image src="/images/dining-hall.jpg" alt="" fill priority sizes="100vw" quality={60} className="-z-20 object-cover" />
        <div className="absolute inset-0 -z-10 bg-[#06170f]/80" />
        <div className="mx-auto max-w-3xl px-5 py-16 text-center sm:py-24">
          <p className="eyebrow">Large groups and events</p>
          <h1 className="display mt-4 text-[2.4rem] sm:text-[3.4rem]">Let us host your occasion</h1>
          <GoldRule className="mt-6" />
          <p className="mx-auto mt-6 max-w-xl leading-relaxed text-on-dark/90">For parties of {booking.onlineMaxGuests + 1} or more, conferences, weddings and year-end corporate events. Tell us what you have in mind and our events team will reply within one working day with ideas and a quote.</p>
        </div>
      </section>
      <div className="bg-ivory px-4 py-12 sm:px-6 sm:py-16">
        <div className="mx-auto max-w-3xl">
          <EnquiryForm initialType={TYPE[type ?? ""] ?? ""} />
          <p className="mt-8 text-center text-sm text-ink-soft">Prefer to talk it through? Call <a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a> or <a className="link-gold" href={SITE.whatsappHref} rel="noopener">message us on WhatsApp</a>.</p>
        </div>
      </div>
    </>
  );
}
