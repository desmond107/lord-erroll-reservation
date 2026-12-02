"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function FindForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: fd.get("ref"), phone: fd.get("phone") }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setError(j.error || "We could not find that booking.");
      else router.push(j.url);
    } catch {
      setError("We could not reach the booking system. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="card mt-8 grid gap-5 p-6">
      <div className="field"><label htmlFor="ref">Reference</label><input id="ref" name="ref" className="input font-mono tracking-wider uppercase" placeholder="LE-ABC234" required maxLength={12} autoCapitalize="characters" autoComplete="off" /></div>
      <div className="field"><label htmlFor="phone">Phone number</label><input id="phone" name="phone" type="tel" inputMode="tel" className="input" placeholder="+254 712 345 678" required autoComplete="tel" /></div>
      {error && <p role="alert" className="err">{error}</p>}
      <button className="btn btn-green" disabled={busy}>{busy ? "Looking…" : "Find my booking"}</button>
    </form>
  );
}
