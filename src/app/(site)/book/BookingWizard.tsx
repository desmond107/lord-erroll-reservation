"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { OCCASIONS, GUEST_DIETS, SITE, BOOKING_STEPS as STEPS, dietaryMark } from "@/lib/site";
import { addMonths, dayOfWeek, daysInMonth, fmtDateLong, fmtMonth, fmtTime, todayStr } from "@/lib/dates";
import { depositFor, type DepositRule } from "@/lib/deposit";
import { kes, plural } from "@/lib/format";
import { Stepper } from "@/components/Stepper";
import { MenuList } from "@/components/MenuList";

type Course = { id: string; name: string; note: string; dishes: { id: string; name: string; description: string; tags: string[]; supplementKes: number }[] };
type AddOn = { id: string; name: string; description: string; kind: string; unit: string; priceKes: number };
type Props = {
  initialOccasion: string | null;
  offer: { id: string; title: string } | null;
  menu: { live: boolean; title: string; intro: string; pricePerHeadKes: number; note: string };
  deposit: DepositRule;
  booking: { onlineMaxGuests: number; holdMinutes: number };
  policy: { text: string; version: string; freeCancelHours: number };
  digitalMenuUrl: string;
  sections: { slug: string; name: string; blurb: string }[];
  courses: Course[];
  addOns: AddOn[];
};

type MonthDay = { date: string; state: "open" | "full" | "closed" | "past"; label: string };
type Day = {
  date: string; bookable: boolean; closed: boolean; label: string; note: string; setMenuOnly: boolean;
  services: { key: string; name: string; open: boolean; seatsLeft: number; slots: { time: string; ok: boolean; reason?: string }[]; sections: { slug: string; name: string; left: number; ok: boolean }[] }[];
};
type Guest = { choices: Record<string, string>; dietary: string[]; allergies: string };
type State = {
  step: number;
  occasion: string | null;
  guests: number;
  date: string | null;
  serviceKey: string | null;
  time: string | null;
  sectionPref: string;
  menuMode: "SET_MENU" | "PER_GUEST" | "A_LA_CARTE" | null;
  guestDetails: Guest[];
  addOns: Record<string, number>;
  name: string;
  phone: string;
  email: string;
  requests: string;
  accept: boolean;
};

const STORE = "le-booking-v1";
const REQUEST_CHIPS = ["Birthday cake", "Table decorations", "High chair", "Wheelchair access", "Quiet table"];
const blankGuest = (): Guest => ({ choices: {}, dietary: [], allergies: "" });

export function BookingWizard(p: Props) {
  const router = useRouter();
  const [s, setS] = useState<State>({
    step: p.initialOccasion ? 1 : 0, occasion: p.initialOccasion, guests: 2, date: null, serviceKey: null, time: null, sectionPref: "none",
    menuMode: null, guestDetails: [], addOns: {}, name: "", phone: "", email: "", requests: "", accept: false,
  });
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const set = useCallback((patch: Partial<State>) => {
    setS((x) => ({ ...x, ...patch }));
    // Any change to the form clears the last complaint; moving between steps keeps its own message.
    if (!("step" in patch)) setError(null);
  }, []);

  // Keep the guest's progress if the page reloads (slow connections, a phone call mid-way).
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || "null") as State | null;
      if (saved && typeof saved.step === "number" && !p.initialOccasion) setS({ ...saved, accept: false, step: Math.min(saved.step, 5) });
      else if (saved && p.initialOccasion) setS({ ...saved, accept: false, occasion: p.initialOccasion, step: Math.max(1, Math.min(saved.step, 5)) });
    } catch {}
    setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (restored) sessionStorage.setItem(STORE, JSON.stringify(s));
  }, [s, restored]);

  const go = useCallback((step: number) => {
    setError(null);
    set({ step });
    requestAnimationFrame(() => {
      headRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  }, [set]);

  // ── Availability ──
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [days, setDays] = useState<MonthDay[] | null>(null);
  const [day, setDay] = useState<Day | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const loadMonth = useCallback(async (ym: string, guests: number) => {
    setDays(null);
    setLoadErr(null);
    try {
      const r = await fetch(`/api/availability?month=${ym}&guests=${guests}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setDays(j.days);
    } catch (e) {
      setLoadErr(e instanceof Error && e.message ? e.message : "We could not load the calendar. Check your connection and try again.");
    }
  }, []);
  const loadDay = useCallback(async (date: string, guests: number) => {
    try {
      const r = await fetch(`/api/availability?date=${date}&guests=${guests}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setDay(j);
      return j as Day;
    } catch (e) {
      setLoadErr(e instanceof Error && e.message ? e.message : "We could not load the times for that date. Please try again.");
      return null;
    }
  }, []);

  useEffect(() => {
    if (s.step === 1) loadMonth(month, s.guests);
  }, [s.step, month, s.guests, loadMonth]);
  useEffect(() => {
    if (restored && s.date && s.step >= 1 && s.step <= 5) loadDay(s.date, s.guests);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, s.date, s.guests]);
  // A time that stops being available (party size changed, slot filled) is cleared, never silently kept.
  useEffect(() => {
    if (!day || day.date !== s.date || !s.time) return;
    const svc = day.services.find((x) => x.key === s.serviceKey);
    if (!svc?.slots.find((x) => x.time === s.time)?.ok) set({ time: null, serviceKey: null });
  }, [day, s.date, s.time, s.serviceKey, set]);

  // ── Derived ──
  const service = day?.services.find((x) => x.key === s.serviceKey) ?? null;
  const setMenuOnly = !!day?.setMenuOnly && day.date === s.date;
  // A course with a single dish needs no choosing: every guest has it.
  const fixedChoices = useMemo(() => Object.fromEntries(p.courses.filter((c) => c.dishes.length === 1).map((c) => [c.id, c.dishes[0].id])), [p.courses]);
  const guestList = useMemo(() => Array.from({ length: s.guests }, (_, i) => { const g = s.guestDetails[i] ?? blankGuest(); return { ...g, choices: { ...g.choices, ...fixedChoices } }; }), [s.guests, s.guestDetails, fixedChoices]);
  const setGuest = (i: number, patch: Partial<Guest>) => {
    const next = guestList.map((g, j) => (j === i ? { ...g, ...patch } : g));
    set({ guestDetails: next });
  };

  const priced = useMemo(() => {
    const setMenu = s.menuMode === "SET_MENU" || s.menuMode === "PER_GUEST";
    const menuKes = setMenu ? p.menu.pricePerHeadKes * s.guests : 0;
    let supplementsKes = 0;
    if (s.menuMode === "PER_GUEST") for (const g of guestList) for (const c of p.courses) supplementsKes += c.dishes.find((d) => d.id === g.choices[c.id])?.supplementKes ?? 0;
    const lines = p.addOns.filter((a) => s.addOns[a.id] > 0).map((a) => ({ ...a, qty: s.addOns[a.id], totalKes: s.addOns[a.id] * a.priceKes }));
    const addOnsKes = lines.reduce((n, a) => n + a.totalKes, 0);
    const totalKes = menuKes + supplementsKes + addOnsKes;
    const dep = depositFor(p.deposit, { guests: s.guests, totalKes, alaCarte: s.menuMode === "A_LA_CARTE" });
    return { menuKes, supplementsKes, lines, addOnsKes, totalKes, ...dep };
  }, [s.menuMode, s.guests, s.addOns, guestList, p.menu.pricePerHeadKes, p.courses, p.addOns, p.deposit]);

  // ── Step validation ──
  function validate(step: number): string | null {
    if (step === 0 && !s.occasion) return "Please choose your occasion.";
    if (step === 1) {
      if (!s.date) return "Please choose a date.";
      if (!s.time || !s.serviceKey) return "Please choose a time.";
    }
    if (step === 3) {
      if (!s.menuMode) return "Please choose how you would like to dine.";
      if (s.menuMode === "A_LA_CARTE" && setMenuOnly) return "On this date we are serving the set menu only.";
      if (s.menuMode === "PER_GUEST") {
        for (let i = 0; i < guestList.length; i++) for (const c of p.courses) if (c.dishes.length && !guestList[i].choices[c.id]) return `Please choose a ${c.name.toLowerCase()} for guest ${i + 1}.`;
      }
    }
    if (step === 4) {
      if (s.name.trim().length < 2) return "Please tell us your name.";
      const digits = s.phone.replace(/\D/g, "");
      if (digits.length < 9) return "Please enter your phone number, for example +254 712 345 678.";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email.trim())) return "Please enter a valid email address, so we can send your confirmation.";
    }
    if (step === 5 && !s.accept) return "Please accept the cancellation and refund policy to continue.";
    return null;
  }
  const next = () => {
    const e = validate(s.step);
    if (e) return setError(e);
    go(s.step + 1);
  };

  async function submit() {
    const e = validate(5);
    if (e) return setError(e);
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasion: s.occasion, date: s.date, serviceKey: s.serviceKey, time: s.time, guests: s.guests, sectionPref: s.sectionPref, menuMode: s.menuMode,
          guestDetails: guestList.map((g) => ({ choices: s.menuMode === "PER_GUEST" ? g.choices : {}, dietary: g.dietary, allergies: g.allergies })),
          addOns: Object.entries(s.addOns).filter(([id, q]) => q > 0 && p.addOns.some((a) => a.id === id)).map(([id, qty]) => ({ id, qty })),
          offerId: p.offer?.id ?? null, name: s.name, phone: s.phone, email: s.email, requests: s.requests, acceptPolicy: s.accept,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        // Someone else took the table while this guest was checking out: send them back with the calendar refreshed.
        if (["slot_full", "closed", "bad_time", "too_soon", "bad_date"].includes(j.code)) {
          set({ time: null, serviceKey: null });
          if (s.date) await loadDay(s.date, s.guests);
          go(1);
        } else if (j.code === "section_full") {
          if (s.date) await loadDay(s.date, s.guests);
          set({ sectionPref: "none" });
          go(2);
        } else if (["menu_offline", "set_menu_only", "choice_missing", "addon_gone"].includes(j.code)) {
          go(3);
          router.refresh();
        }
        setError(j.error || "We could not complete your booking. Please try again.");
        return;
      }
      sessionStorage.removeItem(STORE);
      router.push(`/booking/${j.ref}?t=${j.token}`);
    } catch {
      setError("We could not reach the restaurant's booking system. Check your connection and try again; nothing has been charged.");
    } finally {
      setBusy(false);
    }
  }

  const occasion = OCCASIONS.find((o) => o.slug === s.occasion);

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 pb-28 sm:px-6 sm:pt-12">
      <Stepper steps={STEPS} current={s.step} onJump={(i) => i < s.step && go(i)} />
      {p.offer && <p className="notice mt-6">You are booking: <strong>{p.offer.title}</strong></p>}

      <div key={s.step} className="step-in mt-8">
        <h1 ref={headRef} tabIndex={-1} className="display text-[2rem] text-emerald outline-none sm:text-[2.5rem]">
          {["What are we celebrating?", "When would you like to join us?", "Where would you like to sit?", "How would you like to dine?", "Your details", "Review and pay your deposit"][s.step]}
        </h1>

        {error && <p role="alert" className="notice notice-bad mt-5 text-bad">{error}</p>}

        {/* ── 1. Occasion ── */}
        {s.step === 0 && (
          <fieldset className="mt-6">
            <legend className="sr-only">Occasion</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {OCCASIONS.map((o) => (
                <label key={o.slug} className="choice">
                  <input type="radio" name="occasion" checked={s.occasion === o.slug} onChange={() => set({ occasion: o.slug })} />
                  <span className="block font-serif text-[1.35rem] leading-tight text-emerald">{o.name}</span>
                  <span className="mt-1 block text-sm text-ink-soft">{o.line}</span>
                </label>
              ))}
            </div>
            {(s.occasion === "corporate" || s.occasion === "wedding") && (
              <p className="notice mt-5">Planning a {s.occasion === "wedding" ? "wedding or reception" : "conference or corporate event"}? Our events team can put together a quote. <Link className="link-gold" href={`/enquire?type=${s.occasion}`}>Send an enquiry</Link>, or carry on here to book a table for up to {p.booking.onlineMaxGuests}.</p>
            )}
          </fieldset>
        )}

        {/* ── 2. Date, time, guests ── */}
        {s.step === 1 && (
          <div className="mt-6 space-y-8">
            <div>
              <div className="label" id="guests-label">Number of guests</div>
              <div className="flex items-center gap-3" role="group" aria-labelledby="guests-label">
                <button type="button" className="btn btn-outline btn-sm !min-h-12 !px-5 !text-lg" onClick={() => set({ guests: Math.max(1, s.guests - 1) })} disabled={s.guests <= 1} aria-label="One guest fewer">−</button>
                <output className="min-w-16 text-center font-serif text-[2.2rem] leading-none text-emerald" aria-live="polite">{s.guests}</output>
                <button type="button" className="btn btn-outline btn-sm !min-h-12 !px-5 !text-lg" onClick={() => set({ guests: Math.min(p.booking.onlineMaxGuests, s.guests + 1) })} disabled={s.guests >= p.booking.onlineMaxGuests} aria-label="One more guest">+</button>
              </div>
              <p className="hint">More than {p.booking.onlineMaxGuests} guests? <Link className="link-gold" href="/enquire">Enquire for a large group</Link> and our events team will arrange everything.</p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= todayStr().slice(0, 7)} aria-label="Previous month">←</button>
                <h2 className="font-serif text-2xl text-emerald" aria-live="polite">{fmtMonth(month)}</h2>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month">→</button>
              </div>
              <Calendar month={month} days={days} selected={s.date} onPick={(d) => { setDay(null); set({ date: d, time: null, serviceKey: null }); setError(null); }} />
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-soft" aria-hidden="true">
                <span><i className="mr-1.5 inline-block h-3 w-3 border border-emerald bg-white align-[-2px]" />Available</span>
                <span><i className="mr-1.5 inline-block h-3 w-3 bg-crimson/15 align-[-2px]" />Fully booked</span>
                <span><i className="mr-1.5 inline-block h-3 w-3 bg-[repeating-linear-gradient(45deg,#e2d6bc,#e2d6bc_2px,transparent_2px,transparent_5px)] align-[-2px]" />Closed</span>
                <span><i className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-gold align-[1px]" />Special date</span>
              </div>
              {loadErr && <p role="alert" className="err">{loadErr} <button type="button" className="link-gold" onClick={() => loadMonth(month, s.guests)}>Try again</button></p>}
            </div>

            {s.date && (
              <div aria-live="polite">
                <h2 className="font-serif text-2xl text-emerald">{fmtDateLong(s.date)}</h2>
                {!day || day.date !== s.date ? (
                  <p className="mt-3 text-ink-soft">Checking times…</p>
                ) : (
                  <>
                    {day.label && <p className="notice mt-3"><strong>{day.label}.</strong> {day.note}</p>}
                    {!day.bookable && <p className="notice notice-bad mt-3">{day.closed ? "We are closed on this date." : `We have no tables left for ${plural(s.guests, "guest")} on this date.`} Please choose another day, or call us on <a className="link-gold" href={SITE.phoneHref}>{SITE.phone}</a>.</p>}
                    {day.services.filter((x) => x.open).map((svc) => (
                      <fieldset key={svc.key} className="mt-5">
                        <legend className="label">{svc.name}{svc.slots.every((x) => !x.ok) ? " · fully booked" : ""}</legend>
                        <div className="flex flex-wrap gap-2">
                          {svc.slots.map((slot) => (
                            <label key={slot.time} className="chip" title={slot.ok ? undefined : slot.reason === "past" ? "No longer available" : "Fully booked"}>
                              <input type="radio" name="time" disabled={!slot.ok} checked={s.serviceKey === svc.key && s.time === slot.time} onChange={() => { set({ serviceKey: svc.key, time: slot.time }); setError(null); }} />
                              {fmtTime(slot.time)}{!slot.ok && <span className="sr-only"> (not available)</span>}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── 3. Seating ── */}
        {s.step === 2 && (
          <fieldset className="mt-6">
            <legend className="text-ink-soft">For {plural(s.guests, "guest")} at {service?.name.toLowerCase()} on {s.date && fmtDateLong(s.date)}. Seating preferences are subject to availability.</legend>
            <div className="mt-5 grid gap-3">
              <label className="choice">
                <input type="radio" name="section" checked={s.sectionPref === "none"} onChange={() => set({ sectionPref: "none" })} />
                <span className="block font-serif text-[1.35rem] text-emerald">No preference</span>
                <span className="mt-1 block text-sm text-ink-soft">Let our host choose the best table for your party.</span>
              </label>
              {p.sections.map((sec) => {
                const a = service?.sections.find((x) => x.slug === sec.slug);
                const ok = a ? a.ok : true;
                return (
                  <label key={sec.slug} className="choice">
                    <input type="radio" name="section" disabled={!ok} checked={s.sectionPref === sec.slug} onChange={() => set({ sectionPref: sec.slug })} />
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-serif text-[1.35rem] text-emerald">{sec.name}</span>
                      <span className={`text-xs font-semibold tracking-wider uppercase ${ok ? "text-ok" : "text-bad"}`}>{ok ? (a && a.left - s.guests < 6 ? "Last few seats" : "Available") : "Fully booked"}</span>
                    </span>
                    <span className="mt-1 block text-sm text-ink-soft">{sec.blurb}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        {/* ── 4. Menu ── */}
        {s.step === 3 && (
          <div className="mt-6 space-y-8">
            {setMenuOnly && <p className="notice"><strong>{day?.label}.</strong> {day?.note}</p>}
            {!p.menu.live && <p className="notice">Our Christmas menu is being finalised. You can book à la carte today and we will share the festive menu as soon as it is ready.</p>}
            <fieldset>
              <legend className="sr-only">How would you like to dine?</legend>
              <div className="grid gap-3">
                {p.menu.live && (
                  <>
                    <label className="choice">
                      <input type="radio" name="mode" checked={s.menuMode === "SET_MENU"} onChange={() => set({ menuMode: "SET_MENU" })} />
                      <span className="flex items-baseline justify-between gap-3"><span className="font-serif text-[1.35rem] text-emerald">{p.menu.title} for the whole party</span><span className="text-sm font-semibold whitespace-nowrap">{kes(p.menu.pricePerHeadKes)} pp</span></span>
                      <span className="mt-1 block text-sm text-ink-soft">Everyone enjoys the set menu and chooses their dishes at the table.</span>
                    </label>
                    <label className="choice">
                      <input type="radio" name="mode" checked={s.menuMode === "PER_GUEST"} onChange={() => set({ menuMode: "PER_GUEST" })} />
                      <span className="flex items-baseline justify-between gap-3"><span className="font-serif text-[1.35rem] text-emerald">Choose each guest&apos;s courses now</span><span className="text-sm font-semibold whitespace-nowrap">{kes(p.menu.pricePerHeadKes)} pp</span></span>
                      <span className="mt-1 block text-sm text-ink-soft">Pick a starter, main and dessert for each guest, so the kitchen is ready for you.</span>
                    </label>
                  </>
                )}
                <label className="choice">
                  <input type="radio" name="mode" disabled={setMenuOnly} checked={s.menuMode === "A_LA_CARTE"} onChange={() => set({ menuMode: "A_LA_CARTE" })} />
                  <span className="block font-serif text-[1.35rem] text-emerald">À la carte</span>
                  <span className="mt-1 block text-sm text-ink-soft">{setMenuOnly ? "Not available on this date." : "Order from our full menu on the day."}</span>
                </label>
              </div>
              {s.menuMode === "A_LA_CARTE" && p.digitalMenuUrl && <p className="mt-3 text-sm"><a className="link-gold" href={p.digitalMenuUrl} target="_blank" rel="noopener">Browse the digital menu<span className="sr-only"> (opens in a new tab)</span> ↗</a></p>}
            </fieldset>

            {p.menu.live && s.menuMode !== "A_LA_CARTE" && (
              <details className="card" open={s.menuMode === "SET_MENU"}>
                <summary className="cursor-pointer px-5 py-4 font-serif text-xl text-emerald">{p.menu.title} · {kes(p.menu.pricePerHeadKes)} per guest</summary>
                <div className="border-t border-line-light px-5 py-5">
                  {p.menu.intro && <p className="mb-4 text-sm text-ink-soft italic">{p.menu.intro}</p>}
                  <MenuList courses={p.courses} />
                  {p.menu.note && <p className="mt-4 text-xs text-ink-soft">{p.menu.note}</p>}
                </div>
              </details>
            )}

            {s.menuMode && (
              <section aria-labelledby="guests-h">
                <h2 id="guests-h" className="font-serif text-2xl text-emerald">{s.menuMode === "PER_GUEST" ? "Each guest's choices" : "Dietary requirements and allergies"}</h2>
                <p className="hint">{s.menuMode === "PER_GUEST" ? "Choose each course, and add any dietary needs." : "Optional. Tell us about anyone at the table we should take special care of."}</p>
                <div className="mt-4 space-y-3">
                  {guestList.map((g, i) => (
                    <GuestCard key={i} i={i} g={g} perGuest={s.menuMode === "PER_GUEST"} courses={p.courses} onChange={(patch) => setGuest(i, patch)} />
                  ))}
                </div>
              </section>
            )}

            {s.menuMode && p.addOns.length > 0 && (
              <section aria-labelledby="extras-h">
                <h2 id="extras-h" className="font-serif text-2xl text-emerald">Add something special</h2>
                <p className="hint">Optional drinks packages, cakes and extras.</p>
                <ul className="mt-4 space-y-3">
                  {p.addOns.map((a) => {
                    const q = s.addOns[a.id] ?? 0;
                    const setQ = (n: number) => set({ addOns: { ...s.addOns, [a.id]: Math.max(0, Math.min(200, n)) } });
                    return (
                      <li key={a.id} className={`card flex flex-wrap items-center justify-between gap-4 p-4 ${q > 0 ? "!border-emerald" : ""}`}>
                        <div className="min-w-0 flex-1 basis-56">
                          <div className="font-semibold">{a.name}</div>
                          <div className="text-sm text-ink-soft">{a.description}</div>
                          <div className="mt-1 text-sm">{kes(a.priceKes)} {a.unit === "PER_GUEST" ? "per guest" : "each"}</div>
                        </div>
                        {q === 0 ? (
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setQ(a.unit === "PER_GUEST" ? s.guests : 1)}>Add<span className="sr-only"> {a.name}</span></button>
                        ) : (
                          <div className="flex items-center gap-2" role="group" aria-label={`Quantity of ${a.name}`}>
                            <button type="button" className="btn btn-outline btn-sm !px-3" onClick={() => setQ(q - 1)} aria-label="One fewer">−</button>
                            <output className="min-w-8 text-center font-semibold" aria-live="polite">{q}</output>
                            <button type="button" className="btn btn-outline btn-sm !px-3" onClick={() => setQ(q + 1)} aria-label="One more">+</button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}

        {/* ── 5. Details ── */}
        {s.step === 4 && (
          <div className="mt-6 grid gap-5">
            <div className="field"><label htmlFor="name">Full name</label><input id="name" className="input" autoComplete="name" value={s.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} required /></div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="field"><label htmlFor="phone">Mobile number</label><input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="+254 712 345 678" value={s.phone} onChange={(e) => set({ phone: e.target.value })} maxLength={24} required aria-describedby="phone-hint" /><p id="phone-hint" className="hint">We will send your confirmation here, and it is the number we will try for M-Pesa.</p></div>
              <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" inputMode="email" autoComplete="email" value={s.email} onChange={(e) => set({ email: e.target.value })} maxLength={160} required /></div>
            </div>
            <div className="field">
              <label htmlFor="requests">Special requests <span className="font-normal tracking-normal normal-case">(optional)</span></label>
              <div className="mb-2 flex flex-wrap gap-2">
                {REQUEST_CHIPS.map((c) => (
                  <button key={c} type="button" className="chip" aria-pressed={s.requests.includes(c)} onClick={() => set({ requests: s.requests.includes(c) ? s.requests.replace(new RegExp(`(^|\\. )${c}\\.?`), "$1").trim() : `${s.requests ? `${s.requests.replace(/\.?\s*$/, "")}. ` : ""}${c}.` })}>{c}</button>
                ))}
              </div>
              <textarea id="requests" className="input" value={s.requests} onChange={(e) => set({ requests: e.target.value })} maxLength={1000} placeholder="A birthday cake message, decorations, high chairs, accessibility needs…" />
            </div>
            <p className="text-xs leading-relaxed text-ink-soft">We use your details only to manage this reservation and to contact you about it. See our <Link href="/privacy" className="link-gold" target="_blank">privacy notice</Link>.</p>
          </div>
        )}

        {/* ── 6. Review ── */}
        {s.step === 5 && (
          <div className="mt-6 space-y-6">
            <div className="card p-6">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-[0.95rem]">
                <dt className="text-ink-soft">Occasion</dt><dd>{occasion?.short}</dd>
                <dt className="text-ink-soft">When</dt><dd><strong>{s.date && fmtDateLong(s.date)}</strong> at <strong>{s.time && fmtTime(s.time)}</strong></dd>
                <dt className="text-ink-soft">Party</dt><dd>{plural(s.guests, "guest")}</dd>
                <dt className="text-ink-soft">Seating</dt><dd>{p.sections.find((x) => x.slug === s.sectionPref)?.name ?? "No preference"}</dd>
                <dt className="text-ink-soft">Name</dt><dd>{s.name}<br /><span className="text-ink-soft">{s.phone} · {s.email}</span></dd>
                {s.requests && (<><dt className="text-ink-soft">Requests</dt><dd>{s.requests}</dd></>)}
              </dl>
              <button type="button" className="link-gold mt-4 text-sm" onClick={() => go(1)}>Change details</button>
            </div>

            <div className="card p-6">
              <h2 className="font-serif text-2xl text-emerald">Your order</h2>
              <table className="mt-3 w-full text-[0.95rem]">
                <tbody>
                  {s.menuMode === "A_LA_CARTE" ? (
                    <tr><td className="py-1.5">À la carte, ordered at the table</td><td className="py-1.5 text-right text-ink-soft">Paid on the day</td></tr>
                  ) : (
                    <tr><td className="py-1.5">{p.menu.title} × {s.guests}</td><td className="py-1.5 text-right">{kes(priced.menuKes)}</td></tr>
                  )}
                  {priced.supplementsKes > 0 && <tr><td className="py-1.5">Dish supplements</td><td className="py-1.5 text-right">{kes(priced.supplementsKes)}</td></tr>}
                  {priced.lines.map((a) => <tr key={a.id}><td className="py-1.5">{a.name} × {a.qty}</td><td className="py-1.5 text-right">{kes(a.totalKes)}</td></tr>)}
                  {priced.totalKes > 0 && <tr className="border-t border-line-light"><td className="pt-3 font-semibold">Estimated total</td><td className="pt-3 text-right font-semibold">{kes(priced.totalKes)}</td></tr>}
                </tbody>
              </table>
              {s.menuMode === "PER_GUEST" && (
                <ul className="mt-4 space-y-1 border-t border-line-light pt-4 text-sm text-ink-soft">
                  {guestList.map((g, i) => <li key={i}><strong className="text-ink">Guest {i + 1}:</strong> {p.courses.map((c) => c.dishes.find((d) => d.id === g.choices[c.id])?.name).filter(Boolean).join(" · ")}{g.dietary.length ? ` · ${g.dietary.join(", ")}` : ""}{g.allergies ? ` · Allergies: ${g.allergies}` : ""}</li>)}
                </ul>
              )}
              {s.menuMode !== "PER_GUEST" && guestList.some((g) => g.dietary.length || g.allergies) && (
                <ul className="mt-4 space-y-1 border-t border-line-light pt-4 text-sm text-ink-soft">
                  {guestList.map((g, i) => (g.dietary.length || g.allergies ? <li key={i}><strong className="text-ink">Guest {i + 1}:</strong> {[...g.dietary, g.allergies ? `Allergies: ${g.allergies}` : ""].filter(Boolean).join(", ")}</li> : null))}
                </ul>
              )}
            </div>

            <div className="on-dark gold-frame p-6">
              <div className="flex items-baseline justify-between gap-4"><span className="eyebrow">Deposit to pay now</span><span className="font-serif text-[1.9rem] leading-none whitespace-nowrap text-gold-light sm:text-[2.2rem]">{kes(priced.depositKes)}</span></div>
              <p className="mt-2 text-sm text-on-dark-soft">{priced.rule}. Deducted from your bill on the day.</p>
              {priced.totalKes > 0 && <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-line-dark pt-4 text-[0.95rem]"><span>Balance due at the restaurant</span><span className="font-semibold">{kes(Math.max(0, priced.totalKes - priced.depositKes))}</span></div>}
            </div>

            <div className="card p-6">
              <h2 className="font-serif text-2xl text-emerald">Cancellation and refund policy</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">{p.policy.text.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul>
              <label className="mt-5 flex cursor-pointer items-start gap-3 text-[0.95rem]">
                <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[var(--emerald)]" checked={s.accept} onChange={(e) => { set({ accept: e.target.checked }); setError(null); }} />
                <span>I have read and accept the cancellation and refund policy.</span>
              </label>
            </div>
            <p className="text-sm text-ink-soft">{priced.depositKes > 0 ? `When you continue we will hold your table for ${p.booking.holdMinutes} minutes while you pay. Your booking is confirmed as soon as the payment goes through.` : "No deposit is needed for this booking. It will be confirmed straight away."}</p>
          </div>
        )}
      </div>

      {/* ── Sticky action bar ── */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line-light bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {s.step > 0 ? <button type="button" className="btn btn-outline" onClick={() => go(s.step - 1)} disabled={busy}>Back</button> : <Link href="/" className="btn btn-outline">Cancel</Link>}
          <div className="hidden text-right text-xs text-ink-soft sm:block">
            {s.date && s.time && s.step > 1 ? <>{fmtDateLong(s.date)} · {fmtTime(s.time)} · {plural(s.guests, "guest")}</> : null}
          </div>
          {s.step < 5 ? (
            <button type="button" className="btn btn-green" onClick={next}>Continue</button>
          ) : (
            <button type="button" className="btn btn-gold" onClick={submit} disabled={busy} aria-busy={busy}>{busy ? "Holding your table…" : priced.depositKes > 0 ? `Pay deposit · ${kes(priced.depositKes)}` : "Confirm booking"}</button>
          )}
        </div>
      </div>
    </div>
  );
}

function Calendar({ month, days, selected, onPick }: { month: string; days: MonthDay[] | null; selected: string | null; onPick: (d: string) => void }) {
  const lead = dayOfWeek(`${month}-01`);
  const n = daysInMonth(month);
  const cells = Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const info = new Map((days ?? []).map((d) => [d.date, d]));
  return (
    <div className="mt-4" role="group" aria-label={`Choose a date in ${fmtMonth(month)}`} aria-busy={!days}>
      <div className="grid grid-cols-7 text-center text-[0.65rem] font-bold tracking-wider text-ink-soft uppercase" aria-hidden="true">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-2">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
        {cells.map((date) => {
          const d = info.get(date);
          const state = d?.state ?? "past";
          const open = state === "open";
          const sel = selected === date;
          const what = !days ? "loading" : open ? "available" : state === "full" ? "fully booked" : state === "closed" ? "closed" : "not available";
          return (
            <button
              key={date}
              type="button"
              disabled={!open}
              aria-pressed={sel}
              aria-label={`${fmtDateLong(date)}${d?.label ? `, ${d.label}` : ""}, ${what}`}
              onClick={() => onPick(date)}
              className={`relative flex aspect-square flex-col items-center justify-center border text-[0.95rem] transition-colors ${
                sel ? "border-emerald bg-emerald font-semibold text-gold-light" : open ? "border-line-light bg-white hover:border-emerald" : state === "full" ? "border-transparent bg-crimson/10 text-ink-soft line-through" : state === "closed" ? "border-transparent bg-[repeating-linear-gradient(45deg,#e2d6bc,#e2d6bc_2px,transparent_2px,transparent_6px)] text-ink-soft" : "border-transparent text-ink-soft/50"
              } ${!days ? "animate-pulse" : ""}`}
            >
              {Number(date.slice(8))}
              {d?.label && <span className={`absolute bottom-1.5 h-1.5 w-1.5 rounded-full ${sel ? "bg-gold-light" : "bg-gold"}`} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GuestCard({ i, g, perGuest, courses, onChange }: { i: number; g: Guest; perGuest: boolean; courses: Course[]; onChange: (p: Partial<Guest>) => void }) {
  const has = g.dietary.length > 0 || !!g.allergies;
  const diet = (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label={`Dietary requirements for guest ${i + 1}`}>
        {GUEST_DIETS.map((d) => (
          <label key={d} className="chip">
            <input type="checkbox" checked={g.dietary.includes(d)} onChange={(e) => onChange({ dietary: e.target.checked ? [...g.dietary, d] : g.dietary.filter((x) => x !== d) })} />
            {d}
          </label>
        ))}
      </div>
      <div className="field"><label htmlFor={`al-${i}`}>Allergies</label><input id={`al-${i}`} className="input" value={g.allergies} onChange={(e) => onChange({ allergies: e.target.value })} maxLength={200} placeholder="For example shellfish, peanuts" /></div>
    </div>
  );
  if (!perGuest) {
    return (
      <details className="card" open={has}>
        <summary className="flex cursor-pointer items-center justify-between px-4 py-3"><span className="font-semibold">Guest {i + 1}</span><span className="text-sm text-ink-soft">{has ? [...g.dietary, g.allergies].filter(Boolean).join(", ") : "No requirements"}</span></summary>
        <div className="border-t border-line-light p-4">{diet}</div>
      </details>
    );
  }
  return (
    <div className="card p-4">
      <div className="font-semibold">Guest {i + 1}</div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {courses.filter((c) => c.dishes.length > 1).map((c) => (
          <div key={c.id} className="field">
            <label htmlFor={`c-${i}-${c.id}`}>{c.name}</label>
            <select id={`c-${i}-${c.id}`} className="input" value={g.choices[c.id] ?? ""} onChange={(e) => onChange({ choices: { ...g.choices, [c.id]: e.target.value } })}>
              <option value="">Choose…</option>
              {c.dishes.map((d) => <option key={d.id} value={d.id}>{d.name}{d.tags.length ? ` (${d.tags.map(dietaryMark).join(", ")})` : ""}{d.supplementKes ? ` +${kes(d.supplementKes)}` : ""}</option>)}
            </select>
          </div>
        ))}
      </div>
      <details className="mt-3" open={has}>
        <summary className="link-gold cursor-pointer text-sm">Dietary requirements and allergies{has ? `: ${[...g.dietary, g.allergies].filter(Boolean).join(", ")}` : ""}</summary>
        <div className="mt-3">{diet}</div>
      </details>
    </div>
  );
}
