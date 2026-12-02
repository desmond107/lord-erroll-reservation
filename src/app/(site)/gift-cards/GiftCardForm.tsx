"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { GiftCardFace } from "@/components/GiftCardFace";
import { kes } from "@/lib/format";

export function GiftCardForm({ presets, minKes, maxKes }: { presets: number[]; minKes: number; maxKes: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState<number>(presets[1] ?? presets[0] ?? minKes);
  const [custom, setCustom] = useState("");
  const [via, setVia] = useState<"EMAIL" | "WHATSAPP">("WHATSAPP");
  const [to, setTo] = useState("");
  const [from, setFrom] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = custom ? Number(custom.replace(/\D/g, "")) || 0 : amount;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (value < minKes || value > maxKes) return setError(`Choose an amount from ${kes(minKes)} to ${kes(maxKes)}.`);
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/gift-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountKes: value, purchaserName: from, purchaserPhone: fd.get("purchaserPhone"), purchaserEmail: fd.get("purchaserEmail"), recipientName: to, deliverVia: via, recipientEmail: fd.get("recipientEmail") || "", recipientPhone: fd.get("recipientPhone") || "", message: fd.get("message") || "" }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error || "We could not create the gift card. Please try again.");
      else router.push(`/gift-cards/card/${j.token}`);
    } catch {
      setError("We could not reach the restaurant. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-12 grid items-start gap-10 lg:grid-cols-[1fr_1.15fr]">
      <div className="lg:sticky lg:top-28">
        <GiftCardFace amountKes={value || 0} to={to || undefined} from={from || undefined} className="mx-auto" />
        <p className="mt-4 text-center text-sm text-ink-soft" aria-live="polite">A preview of the card your recipient will receive.</p>
      </div>
      <form onSubmit={submit} className="card grid gap-6 p-6 sm:p-8">
        <fieldset>
          <legend className="label">Amount</legend>
          <div className="flex flex-wrap gap-2">
            {presets.map((a) => (
              <label key={a} className="chip"><input type="radio" name="preset" checked={!custom && amount === a} onChange={() => { setAmount(a); setCustom(""); }} />{kes(a)}</label>
            ))}
          </div>
          <div className="field mt-3"><label htmlFor="custom">Or another amount (KES)</label><input id="custom" className="input" inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={`${minKes.toLocaleString()} to ${maxKes.toLocaleString()}`} /></div>
        </fieldset>
        <div className="hairline" />
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="field sm:col-span-2"><label htmlFor="recipientName">Who is it for?</label><input id="recipientName" className="input" required maxLength={80} value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <fieldset className="sm:col-span-2">
            <legend className="label">Send it by</legend>
            <div className="flex gap-2">
              <label className="chip"><input type="radio" name="via" checked={via === "WHATSAPP"} onChange={() => setVia("WHATSAPP")} />WhatsApp</label>
              <label className="chip"><input type="radio" name="via" checked={via === "EMAIL"} onChange={() => setVia("EMAIL")} />Email</label>
            </div>
          </fieldset>
          {via === "WHATSAPP" ? (
            <div className="field sm:col-span-2"><label htmlFor="recipientPhone">Their WhatsApp number</label><input id="recipientPhone" name="recipientPhone" type="tel" inputMode="tel" className="input" required placeholder="+254 712 345 678" /></div>
          ) : (
            <div className="field sm:col-span-2"><label htmlFor="recipientEmail">Their email</label><input id="recipientEmail" name="recipientEmail" type="email" className="input" required maxLength={160} /></div>
          )}
          <div className="field sm:col-span-2"><label htmlFor="message">Your message <span className="font-normal tracking-normal normal-case">(optional)</span></label><textarea id="message" name="message" className="input" maxLength={300} placeholder="Happy Christmas! Lunch is on me." /></div>
        </div>
        <div className="hairline" />
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="field sm:col-span-2"><label htmlFor="purchaserName">Your name</label><input id="purchaserName" className="input" required maxLength={80} autoComplete="name" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field"><label htmlFor="purchaserPhone">Your mobile number</label><input id="purchaserPhone" name="purchaserPhone" type="tel" inputMode="tel" className="input" required placeholder="+254 712 345 678" autoComplete="tel" /></div>
          <div className="field"><label htmlFor="purchaserEmail">Your email</label><input id="purchaserEmail" name="purchaserEmail" type="email" className="input" required maxLength={160} autoComplete="email" /></div>
        </div>
        {error && <p role="alert" className="notice notice-bad text-bad">{error}</p>}
        <button className="btn btn-gold" disabled={busy} aria-busy={busy}>{busy ? "One moment…" : `Continue to payment · ${kes(value || 0)}`}</button>
        <p className="text-xs leading-relaxed text-ink-soft">We send you a copy of the card too. Gift cards are not refundable or exchangeable for cash. See our <Link className="link-gold" href="/terms" target="_blank">booking terms</Link> and <Link className="link-gold" href="/privacy" target="_blank">privacy notice</Link>.</p>
      </form>
    </div>
  );
}
