"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function CancelBooking({ bookingRef, token, hasDeposit, refundable, freeCancelHours }: { bookingRef: string; token: string; hasDeposit: boolean; refundable: boolean; freeCancelHours: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/bookings/${bookingRef}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error || "We could not cancel the booking. Please call us.");
      else router.refresh();
    } catch {
      setError("We could not reach the booking system. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!open) return <button type="button" className="link-gold mt-5 block text-sm" onClick={() => setOpen(true)}>Cancel this booking</button>;
  return (
    <div className="notice notice-bad mt-5" role="group" aria-label="Confirm cancellation">
      <p className="font-semibold">Cancel this booking?</p>
      <p className="mt-1 text-sm text-ink-soft">
        {!hasDeposit ? "No payment has been taken." : refundable ? `You are cancelling more than ${freeCancelHours} hours ahead, so your deposit will be refunded in full.` : `This is within ${freeCancelHours} hours of your booking, so under our policy the deposit is not refundable.`}
      </p>
      {error && <p role="alert" className="err">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn btn-red btn-sm" onClick={cancel} disabled={busy}>{busy ? "Cancelling…" : "Yes, cancel my booking"}</button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)} disabled={busy}>Keep my booking</button>
      </div>
    </div>
  );
}
