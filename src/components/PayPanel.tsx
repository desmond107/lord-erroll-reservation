"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { kes } from "@/lib/format";

type Method = { key: "MPESA" | "PAYSTACK"; label: string; hint: string };
type Props = {
  purpose: "BOOKING" | "ENQUIRY" | "GIFT_CARD";
  payRef: string;
  token: string;
  amountKes: number;
  defaultPhone: string;
  methods: Method[];
  /** When the table hold runs out (bookings only). */
  holdExpiresAt?: string | null;
  /** A payment already in flight, so a reload carries on waiting instead of sending a second prompt. */
  pending?: { id: string; phone: string | null; simulated: boolean } | null;
  lastFailure?: string | null;
  paidLabel?: string;
};

const pretty = (p: string) => (/^254\d{9}$/.test(p) ? `0${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}` : p);

/**
 * Takes a deposit. M-Pesa sends a prompt to the phone and then watches for the result;
 * Paystack hands over to its secure page. The panel never marks anything as paid itself:
 * it only reports what the server has confirmed.
 */
export function PayPanel(p: Props) {
  const router = useRouter();
  const [method, setMethod] = useState<Method["key"]>(p.methods[0]?.key ?? "MPESA");
  const [phone, setPhone] = useState(pretty(p.defaultPhone));
  const [phase, setPhase] = useState<"idle" | "starting" | "waiting" | "paid" | "review">(p.pending ? "waiting" : "idle");
  const [pay, setPay] = useState<{ id: string; phone: string | null; simulated: boolean } | null>(p.pending ?? null);
  const [error, setError] = useState<string | null>(p.lastFailure ?? null);
  const [left, setLeft] = useState<number | null>(null);
  const [waited, setWaited] = useState(0);
  const statusRef = useRef<HTMLDivElement>(null);

  // Hold countdown.
  useEffect(() => {
    if (!p.holdExpiresAt) return;
    const end = new Date(p.holdExpiresAt).getTime();
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [p.holdExpiresAt]);
  const expired = left === 0 && phase !== "waiting" && phase !== "paid";
  useEffect(() => {
    if (expired) router.refresh();
  }, [expired, router]);

  // Watch a payment until the server says how it ended.
  const poll = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/payments/${id}/status?t=${encodeURIComponent(p.token)}`);
      if (!r.ok) return;
      const j = (await r.json()) as { status: string; reason: string | null; attention: boolean };
      if (j.status === "PAID") {
        setPhase(j.attention ? "review" : "paid");
        router.refresh();
      } else if (j.status === "FAILED") {
        setPhase("idle");
        setPay(null);
        setError(j.reason || "The payment did not go through. Nothing was charged. Please try again.");
        requestAnimationFrame(() => statusRef.current?.focus());
      }
    } catch {
      // Offline for a moment: keep waiting, the next poll will catch up.
    }
  }, [p.token, router]);
  useEffect(() => {
    if (phase !== "waiting" || !pay) return;
    setWaited(0);
    const t = setInterval(() => {
      setWaited((w) => w + 3);
      poll(pay.id);
    }, 3000);
    return () => clearInterval(t);
  }, [phase, pay, poll]);

  async function start() {
    setError(null);
    if (method === "MPESA" && phone.replace(/\D/g, "").length < 9) return setError("Enter the M-Pesa number to send the prompt to, for example 0712 345 678.");
    setPhase("starting");
    try {
      const r = await fetch("/api/payments/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose: p.purpose, ref: p.payRef, token: p.token, method, phone: method === "MPESA" ? phone : undefined }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setPhase("idle");
        setError(j.error || "We could not start the payment. Please try again.");
        if (j.code === "hold_expired" || j.code === "already_paid") router.refresh();
        return;
      }
      if (j.redirectUrl) {
        window.location.assign(j.redirectUrl);
        return;
      }
      setPay({ id: j.paymentId, phone: j.phone ?? null, simulated: !!j.simulated });
      setPhase("waiting");
      requestAnimationFrame(() => statusRef.current?.focus());
    } catch {
      setPhase("idle");
      setError("We could not reach the payment service. Check your connection and try again; nothing has been charged.");
    }
  }

  async function simulate(outcome: string) {
    if (!pay) return;
    await fetch("/api/dev/simulate-mpesa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: pay.id, outcome }) });
    poll(pay.id);
  }

  if (phase === "paid") {
    return <div ref={statusRef} tabIndex={-1} role="status" className="notice notice-ok">{p.paidLabel ?? "Payment received. Thank you."} Updating your page…</div>;
  }
  if (phase === "review") {
    return <div role="status" className="notice">We have received your payment. Our team will be in touch shortly to confirm the details.</div>;
  }
  if (expired) {
    return <div role="alert" className="notice notice-bad">The hold on your table has ended, so we have released it. Nothing has been charged.</div>;
  }

  return (
    <div className="card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl text-emerald">Pay {kes(p.amountKes)}</h2>
        {left !== null && left > 0 && (
          <div className={`text-sm font-semibold ${left < 120 ? "text-bad" : "text-ink-soft"}`} role="timer" aria-live="off">
            Table held for <span className="font-mono">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
          </div>
        )}
      </div>

      {phase === "waiting" && pay ? (
        <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" className="mt-5 outline-none">
          <div className="flex items-start gap-4">
            <span className="relative mt-1.5 flex h-4 w-4 shrink-0"><span className="pulse-ring absolute inset-0 rounded-full bg-emerald-bright" /><span className="relative h-4 w-4 rounded-full bg-emerald" /></span>
            <div>
              <p className="font-semibold">Check your phone{pay.phone ? ` (${pretty(pay.phone)})` : ""}.</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">An M-Pesa prompt is on its way. Enter your M-Pesa PIN to pay {kes(p.amountKes)} to The Lord Erroll. This page updates by itself; please keep it open.</p>
              {waited >= 45 && <p className="mt-2 text-sm text-ink-soft">Still waiting. If no prompt has arrived, the number may be wrong or the phone may be offline.</p>}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => { setPhase("idle"); setPay(null); }}>Use a different number or method</button>
          </div>
          {pay.simulated && (
            <div className="mt-5 border border-dashed border-warn p-4 text-sm">
              <div className="font-semibold text-warn">Test mode: M-Pesa simulator</div>
              <p className="mt-1 text-ink-soft">No real prompt was sent. Choose what the phone does:</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-green btn-sm" onClick={() => simulate("success")}>Enter PIN (pay)</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => simulate("cancel")}>Cancel prompt</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => simulate("wrongpin")}>Wrong PIN</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => simulate("insufficient")}>No balance</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => simulate("unreachable")}>Phone unreachable</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form className="mt-5 grid gap-5" onSubmit={(e) => { e.preventDefault(); start(); }}>
          {error && <div ref={statusRef} tabIndex={-1} role="alert" className="notice notice-bad text-bad outline-none">{error}</div>}
          {p.methods.length === 0 && <p role="alert" className="notice notice-bad">Online payment is not available at the moment. Please call us to secure your booking.</p>}
          {p.methods.length > 1 && (
            <fieldset>
              <legend className="label">Pay with</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {p.methods.map((m) => (
                  <label key={m.key} className="choice">
                    <input type="radio" name="method" checked={method === m.key} onChange={() => setMethod(m.key)} />
                    <span className="block font-semibold">{m.label}</span>
                    <span className="block text-sm text-ink-soft">{m.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {method === "MPESA" && p.methods.some((m) => m.key === "MPESA") && (
            <div className="field">
              <label htmlFor="mpesa-phone">M-Pesa number</label>
              <input id="mpesa-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" maxLength={20} aria-describedby="mpesa-hint" />
              <p id="mpesa-hint" className="hint">We will send a payment prompt to this Safaricom number. Have the phone unlocked and nearby.</p>
            </div>
          )}
          {p.methods.length > 0 && (
            <button className="btn btn-gold w-full sm:w-auto sm:justify-self-start" disabled={phase === "starting"} aria-busy={phase === "starting"}>
              {phase === "starting" ? "One moment…" : method === "MPESA" ? `Send M-Pesa prompt · ${kes(p.amountKes)}` : `Pay ${kes(p.amountKes)} securely`}
            </button>
          )}
          <p className="text-xs text-ink-soft">Payments are processed by Safaricom M-Pesa{p.methods.some((m) => m.key === "PAYSTACK") ? " and Paystack" : ""}. We never see or store your PIN or card details.</p>
        </form>
      )}
    </div>
  );
}
