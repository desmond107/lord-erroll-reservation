import type { Metadata } from "next";
import { FindForm } from "./FindForm";

export const metadata: Metadata = { title: "Find my booking", description: "Look up your Lord Erroll reservation or event enquiry with your reference and phone number." };

export default function FindPage() {
  return (
    <div className="bg-ivory min-h-[70vh] px-4 py-16 sm:py-24">
      <div className="mx-auto max-w-md">
        <p className="eyebrow">Your reservation</p>
        <h1 className="display mt-3 text-[2.4rem] text-emerald">Find my booking</h1>
        <p className="mt-3 text-ink-soft">Enter the reference from your confirmation (it starts with LE- or EV-) and the phone number you booked with.</p>
        <FindForm />
      </div>
    </div>
  );
}
