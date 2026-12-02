import type { Metadata } from "next";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy notice", description: "How The Lord Erroll Gourmet Restaurant collects, uses and protects your personal data when you book, enquire or buy a gift card." };

export default async function Privacy() {
  const { privacy } = await getSettings();
  return (
    <article className="prose-le mx-auto max-w-2xl px-5 py-14 sm:py-20">
      <p className="eyebrow">Kenya Data Protection Act, 2019</p>
      <h1 className="display mt-3 mb-8 text-[2.5rem] text-emerald">Privacy notice</h1>
      <p>{SITE.name} (&ldquo;we&rdquo;) is the data controller for the personal data you give us through this website. This notice explains what we collect, why, and the choices you have.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Reservations:</strong> your name, phone number, email address, the details of your booking, your menu choices, and any dietary requirements, allergies or accessibility needs you tell us about.</li>
        <li><strong>Event enquiries:</strong> your contact details, company, and what you tell us about your event.</li>
        <li><strong>Gift cards:</strong> your contact details and the name and email or phone number of the person receiving the gift.</li>
        <li><strong>Payments:</strong> the amount, the M-Pesa number or email used, and the transaction reference. We never see or store your M-Pesa PIN or card details; these are handled by Safaricom and Paystack.</li>
      </ul>
      <h2>Why we use it, and our lawful basis</h2>
      <ul>
        <li>To make, confirm, change and honour your booking, and to take and refund deposits (performance of a contract).</li>
        <li>To send you confirmations, reminders and a thank-you message about your visit (performance of a contract and our legitimate interest in running the restaurant well).</li>
        <li>To keep you safe at the table: allergy and dietary information is health-related data, which we use only to prepare your meal, on the basis of the consent you give by telling us.</li>
        <li>To keep financial records required by law.</li>
      </ul>
      <p>We do not sell your data, and we do not use it for marketing unless you separately ask to hear from us.</p>
      <h2>Who we share it with</h2>
      <p>Only the service providers who help us run this service, and only what each needs: Safaricom (M-Pesa) and Paystack for payments, and our email, SMS and WhatsApp delivery providers for messages. Some of these providers process data outside Kenya; where they do, we rely on appropriate contractual safeguards.</p>
      <h2>How long we keep it</h2>
      <p>We erase your contact details and requests from booking and enquiry records {privacy.retentionMonths} months after your visit. Payment records are kept for as long as tax law requires.</p>
      <h2>Security</h2>
      <p>The site is served over HTTPS. Access to bookings is restricted to authorised staff with individual accounts, and staff actions are logged. Booking pages are protected by a private link sent only to you.</p>
      <h2>Your rights</h2>
      <p>You may ask us for a copy of your data, to correct it, to delete it, or to stop using it, and you may withdraw consent at any time. Write to <a href={`mailto:${SITE.email}?subject=Data%20request`}>{SITE.email}</a> or call <a href={SITE.phoneHref}>{SITE.phone}</a>; we will respond within the period the law allows. If you are not satisfied, you can complain to the Office of the Data Protection Commissioner (odpc.go.ke).</p>
      <h2>Cookies</h2>
      <p>This site does not use advertising or tracking cookies. Your booking in progress is kept in your own browser until you finish, and staff accounts use a sign-in cookie.</p>
    </article>
  );
}
