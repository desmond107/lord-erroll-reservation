"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { BUDGETS, EVENT_SERVICES, EVENT_TYPES, MENU_PREFS } from "@/lib/site";
import { todayStr } from "@/lib/dates";

export function EnquiryForm({ initialType }: { initialType: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errRef = useRef<HTMLParagraphElement>(null);
  const today = todayStr();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactName: fd.get("contactName"), company: fd.get("company"), phone: fd.get("phone"), email: fd.get("email"), eventType: fd.get("eventType"),
          preferredDate: fd.get("preferredDate"), altDate: fd.get("altDate") || "", guests: Number(fd.get("guests")), budget: fd.get("budget") || "", menuPref: fd.get("menuPref") || "",
          services: fd.getAll("services"), notes: fd.get("notes") || "", consent: fd.get("consent") === "on", website: fd.get("website"),
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(j.error || "We could not send your enquiry. Please try again.");
        requestAnimationFrame(() => errRef.current?.focus());
      } else router.push(`/enquiry/${j.ref}?t=${j.token}&new=1`);
    } catch {
      setError("We could not reach the restaurant. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card grid gap-6 p-6 sm:p-9" noValidate={false}>
      <h2 className="font-serif text-[1.8rem] text-emerald">Large Group and Events Enquiry</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="field"><label htmlFor="contactName">Contact name</label><input id="contactName" name="contactName" className="input" required maxLength={80} autoComplete="name" /></div>
        <div className="field"><label htmlFor="company">Company <span className="font-normal tracking-normal normal-case">(optional)</span></label><input id="company" name="company" className="input" maxLength={120} autoComplete="organization" /></div>
        <div className="field"><label htmlFor="phone">Phone</label><input id="phone" name="phone" type="tel" inputMode="tel" className="input" required placeholder="+254 712 345 678" autoComplete="tel" /></div>
        <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" className="input" required maxLength={160} autoComplete="email" /></div>
      </div>
      <div className="hairline" />
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="field sm:col-span-2"><label htmlFor="eventType">Event type</label><select id="eventType" name="eventType" className="input" required defaultValue={initialType}><option value="" disabled>Choose…</option>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div className="field"><label htmlFor="preferredDate">Preferred date</label><input id="preferredDate" name="preferredDate" type="date" className="input" required min={today} /></div>
        <div className="field"><label htmlFor="altDate">Alternative date <span className="font-normal tracking-normal normal-case">(optional)</span></label><input id="altDate" name="altDate" type="date" className="input" min={today} /></div>
        <div className="field"><label htmlFor="guests">Estimated guests</label><input id="guests" name="guests" type="number" inputMode="numeric" min={1} max={5000} className="input" required /></div>
        <div className="field"><label htmlFor="budget">Budget range <span className="font-normal tracking-normal normal-case">(optional)</span></label><select id="budget" name="budget" className="input" defaultValue=""><option value="">Prefer not to say</option>{BUDGETS.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div className="field sm:col-span-2"><label htmlFor="menuPref">Preferred menu</label><select id="menuPref" name="menuPref" className="input" defaultValue=""><option value="">Choose…</option>{MENU_PREFS.map((t) => <option key={t}>{t}</option>)}</select></div>
      </div>
      <fieldset>
        <legend className="label">Services needed</legend>
        <div className="flex flex-wrap gap-2">{EVENT_SERVICES.map((sv) => <label key={sv} className="chip"><input type="checkbox" name="services" value={sv} />{sv}</label>)}</div>
      </fieldset>
      <div className="field"><label htmlFor="notes">Notes <span className="font-normal tracking-normal normal-case">(optional)</span></label><textarea id="notes" name="notes" className="input" maxLength={2000} placeholder="Timings, the feel you are after, anything we should know." /></div>
      {/* Honeypot: hidden from people, tempting to bots. */}
      <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--emerald)]" />
        <span>I agree to The Lord Erroll contacting me about this enquiry. See our <Link href="/privacy" target="_blank" className="link-gold">privacy notice</Link>.</span>
      </label>
      {error && <p ref={errRef} tabIndex={-1} role="alert" className="notice notice-bad text-bad outline-none">{error}</p>}
      <button className="btn btn-green sm:justify-self-start" disabled={busy} aria-busy={busy}>{busy ? "Sending…" : "Send enquiry"}</button>
    </form>
  );
}
