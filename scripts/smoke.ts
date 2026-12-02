/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * End-to-end checks of the booking, payment, enquiry and gift-card engine, through the
 * real HTTP API of a running dev server (npm run dev) with the M-Pesa simulator on.
 *
 *   npm test
 *
 * Covers the edge cases that matter with money and tables: double booking under load,
 * a slot filling during checkout, wrong PINs and numbers, timeouts, duplicate and late
 * payments, expired holds, cancellations and refunds. Everything it creates uses the
 * @test.lord-erroll.local address and is deleted at the end.
 */
import { PrismaClient } from "@prisma/client";
import { addDaysStr, todayStr } from "../src/lib/dates";
import { runTick } from "../src/lib/tick";
import { redeemGiftCard } from "../src/lib/giftcards";
import { refundPayment, forfeitPayment } from "../src/lib/payments/core";
import { rescheduleBooking } from "../src/lib/bookings";

const BASE = process.env.APP_URL || "http://localhost:3231";
const prisma = new PrismaClient();
const EMAIL = "guest@test.lord-erroll.local";
let passed = 0;
let failed = 0;
const fails: string[] = [];

function check(name: string, cond: unknown, detail?: unknown) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    fails.push(name);
    console.log(`  ✗ ${name}${detail !== undefined ? `\n      ${JSON.stringify(detail)}` : ""}`);
  }
}
const section = (s: string) => console.log(`\n${s}`);

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: BASE, ...headers }, body: JSON.stringify(body) });
  return { status: r.status, json: (await r.json().catch(() => ({}))) as Record<string, any> };
}
async function get(path: string) {
  const r = await fetch(BASE + path, { redirect: "manual" });
  return { status: r.status, headers: r.headers, text: await r.text() };
}
const resetLimits = () => prisma.rateBucket.deleteMany();

let phoneSeq = 0;
const phone = () => `07${String(10000000 + ++phoneSeq).padStart(8, "0")}`;
function booking(over: Record<string, unknown> = {}) {
  return { occasion: "christmas", date: D1, serviceKey: "dinner", time: "19:00", guests: 4, sectionPref: "none", menuMode: "SET_MENU", guestDetails: [], addOns: [], name: "Test Guest", phone: phone(), email: EMAIL, requests: "", acceptPolicy: true, ...over };
}
const start = (ref: string, token: string, over: Record<string, unknown> = {}) => post("/api/payments/start", { purpose: "BOOKING", ref, token, method: "MPESA", ...over });
const sim = (paymentId: string, outcome = "success", extra: Record<string, unknown> = {}) => post("/api/dev/simulate-mpesa", { paymentId, outcome, ...extra });
const status = async (paymentId: string, token: string) => JSON.parse((await get(`/api/payments/${paymentId}/status?t=${token}`)).text);

// Dates well ahead, so the tests never collide with real bookings.
const today = todayStr();
const D1 = addDaysStr(today, 61);
const D2 = addDaysStr(today, 62);
const D3 = addDaysStr(today, 63);
const D4 = addDaysStr(today, 64);

async function cleanup() {
  const bs = await prisma.booking.findMany({ where: { email: EMAIL }, select: { id: true, ref: true } });
  await prisma.notificationLog.deleteMany({ where: { ref: { in: bs.map((b) => b.ref) } } });
  const es = await prisma.enquiry.findMany({ where: { email: EMAIL }, select: { id: true } });
  const gs = await prisma.giftCard.findMany({ where: { purchaserEmail: EMAIL }, select: { id: true } });
  const pays = await prisma.payment.findMany({ where: { OR: [{ bookingId: { in: bs.map((b) => b.id) } }, { enquiryId: { in: es.map((e) => e.id) } }, { giftCardId: { in: gs.map((g) => g.id) } }] }, select: { id: true } });
  await prisma.refund.deleteMany({ where: { paymentId: { in: pays.map((p) => p.id) } } });
  await prisma.payment.deleteMany({ where: { id: { in: pays.map((p) => p.id) } } });
  await prisma.giftRedemption.deleteMany({ where: { cardId: { in: gs.map((g) => g.id) } } });
  await prisma.giftCard.deleteMany({ where: { id: { in: gs.map((g) => g.id) } } });
  await prisma.enquiry.deleteMany({ where: { id: { in: es.map((e) => e.id) } } });
  await prisma.booking.deleteMany({ where: { id: { in: bs.map((b) => b.id) } } });
  await prisma.specialDate.deleteMany({ where: { label: "TEST BLACKOUT" } });
  await resetLimits();
}

async function main() {
  const health = await get("/api/health").catch(() => null);
  if (!health || health.status !== 200) throw new Error(`The dev server is not answering at ${BASE}. Start it with "npm run dev" and try again.`);
  await cleanup();
  const settings0 = await prisma.setting.findMany();
  const staff = await prisma.adminUser.findFirstOrThrow({ where: { role: "OWNER" } });
  const actor = { id: staff.id, email: staff.email };

  section("Availability");
  const day = JSON.parse((await get(`/api/availability?date=${D1}&guests=4`)).text);
  check("a normal day is bookable with lunch, tea and dinner", day.bookable && day.services.length === 3, day);
  const capacity = day.services[0].seatsLeft as number;
  check("sections report seats left", day.services[2].sections.every((s: any) => s.left > 0));
  const month = JSON.parse((await get(`/api/availability?month=${D1.slice(0, 7)}&guests=4`)).text);
  check("month view marks the day open", month.days.find((d: any) => d.date === D1)?.state === "open");
  await prisma.specialDate.create({ data: { date: D4, kind: "BLACKOUT", label: "TEST BLACKOUT", closedServices: [] } });
  const closed = JSON.parse((await get(`/api/availability?date=${D4}&guests=2`)).text);
  check("a blackout date is closed and has no slots", closed.closed && !closed.bookable);
  const monthC = JSON.parse((await get(`/api/availability?month=${D4.slice(0, 7)}&guests=2`)).text);
  check("month view marks the blackout closed", monthC.days.find((d: any) => d.date === D4)?.state === "closed");
  check("booking a blackout date is refused", (await post("/api/bookings", booking({ date: D4 }))).json.code === "closed");
  check("yesterday cannot be booked", (await post("/api/bookings", booking({ date: addDaysStr(today, -1) }))).status === 409);

  section("Validation and security");
  check("a cross-site POST is blocked", (await post("/api/bookings", booking(), { Origin: "https://evil.example" })).status === 403);
  check("the policy must be accepted", (await post("/api/bookings", booking({ acceptPolicy: false }))).json.code === "policy");
  check("a bad phone number is refused", (await post("/api/bookings", booking({ phone: "12345" }))).json.code === "bad_phone");
  check("a party over the online limit is sent to enquiries", (await post("/api/bookings", booking({ guests: 40 }))).json.code === "too_large");
  check("a time outside the service is refused", (await post("/api/bookings", booking({ time: "03:15" }))).json.code === "bad_time");
  const home = await get("/");
  check("security headers are set", !!home.headers.get("content-security-policy") && home.headers.get("x-frame-options") === "DENY" && home.headers.get("x-content-type-options") === "nosniff");
  check("landing page has Open Graph tags", /property="og:image"/.test(home.text) && /og:title/.test(home.text));
  check("the admin redirects to sign-in", (await get("/admin")).status === 307);
  check("the CSV export needs a staff session", (await get("/api/admin/export?type=bookings")).status === 401);
  check("the scheduler endpoint needs its secret", (await get("/api/cron/tick")).status === 401);
  await resetLimits();

  section("Happy path: hold → M-Pesa → confirmed");
  const b1 = (await post("/api/bookings", booking({ sectionPref: "east-wing", guestDetails: [{ dietary: ["Vegan"], allergies: "peanuts" }] }))).json;
  check("booking is held as pending payment", b1.status === "PENDING_PAYMENT" && b1.depositKes > 0 && b1.holdExpiresAt, b1);
  const row1 = await prisma.booking.findUniqueOrThrow({ where: { ref: b1.ref }, include: { section: true } });
  check("the deposit is worked out on the server", row1.totalKes > 0 && row1.depositKes === b1.depositKes);
  check("the requested section was allocated", row1.section?.slug === "east-wing");
  const after = JSON.parse((await get(`/api/availability?date=${D1}&guests=4`)).text);
  check("held seats are taken out of availability", after.services.find((s: any) => s.key === "dinner").seatsLeft === capacity - 4);
  check("the wrong token cannot see the booking", (await get(`/booking/${b1.ref}?t=nope`)).status === 404);
  check("the wrong token cannot get the PDF", (await get(`/api/bookings/${b1.ref}/pdf?t=nope`)).status === 404);
  check("a non-Safaricom number is refused for M-Pesa", (await start(b1.ref, b1.token, { phone: "+44 7700 900123" })).json.code === "bad_mpesa_number");
  const p1 = (await start(b1.ref, b1.token, { phone: "0712 345 678" })).json;
  check("STK prompt is sent", !!p1.paymentId && p1.phone === "254712345678", p1);
  const p1b = (await start(b1.ref, b1.token, { phone: "0712345678" })).json;
  check("a second tap does not send a second prompt", p1b.paymentId === p1.paymentId && p1b.reused === true, p1b);
  check("status is pending until the callback", (await status(p1.paymentId, b1.token)).status === "PENDING");
  check("booking is still unconfirmed before the callback", (await prisma.booking.findUniqueOrThrow({ where: { ref: b1.ref } })).status === "PENDING_PAYMENT");
  check("another guest's token cannot read the payment", (await get(`/api/payments/${p1.paymentId}/status?t=wrong`)).status === 404);
  check("callback with the wrong amount is rejected", (await sim(p1.paymentId, "success", { amount: 1 })).json.ok === false);
  const p1c = (await start(b1.ref, b1.token, { phone: "0712345678" })).json;
  check("payment succeeds on callback", (await sim(p1c.paymentId)).json.message === "Confirmed");
  const st1 = await status(p1c.paymentId, b1.token);
  check("payment is PAID with a receipt", st1.status === "PAID" && /^LER-\d{6}$/.test(st1.receiptNo), st1);
  check("booking is confirmed automatically", st1.bookingStatus === "CONFIRMED");
  check("a repeated callback changes nothing", (await sim(p1c.paymentId)).json.message === "Already processed" && (await prisma.payment.count({ where: { bookingId: row1.id, status: "PAID" } })) === 1);
  check("paying again is refused", (await start(b1.ref, b1.token)).json.code === "already_paid");
  const page1 = await get(`/booking/${b1.ref}?t=${b1.token}`);
  check("confirmation page shows the reference and calendar button", page1.status === 200 && page1.text.includes(b1.ref) && page1.text.includes("Add to calendar"));
  const pdf = await fetch(`${BASE}/api/bookings/${b1.ref}/pdf?t=${b1.token}`);
  check("PDF confirmation downloads", pdf.status === 200 && pdf.headers.get("content-type") === "application/pdf" && (await pdf.arrayBuffer()).byteLength > 20000);
  const ics = await get(`/api/bookings/${b1.ref}/ics?t=${b1.token}`);
  check("calendar file is valid", ics.text.includes("BEGIN:VEVENT") && ics.text.includes(`UID:${b1.ref}`));
  const outbox = JSON.parse((await get("/api/dev/outbox")).text) as { channel: string; kind: string; text: string }[];
  const mine = outbox.filter((m) => m.text.includes(b1.ref));
  check("guest got 'booking received' by email and text", mine.some((m) => m.kind === "booking_received" && m.channel === "EMAIL") && mine.some((m) => m.kind === "booking_received" && m.channel !== "EMAIL"));
  check("guest got 'payment confirmed' by email and text", mine.some((m) => m.kind === "booking_confirmed" && m.channel === "EMAIL") && mine.some((m) => m.kind === "booking_confirmed" && m.channel !== "EMAIL"));
  await resetLimits();

  section("Failed payments and retries");
  const b2 = (await post("/api/bookings", booking())).json;
  const p2 = (await start(b2.ref, b2.token, { phone: "0711111111" })).json;
  await sim(p2.paymentId, "wrongpin");
  const st2 = await status(p2.paymentId, b2.token);
  check("a wrong PIN fails with a clear message", st2.status === "FAILED" && /PIN/.test(st2.reason), st2);
  check("the booking stays on hold after a failure", (await prisma.booking.findUniqueOrThrow({ where: { ref: b2.ref } })).status === "PENDING_PAYMENT");
  const p2b = (await start(b2.ref, b2.token, { phone: "0711111111" })).json;
  await sim(p2b.paymentId, "cancel");
  check("a cancelled prompt explains itself", /cancelled/.test((await status(p2b.paymentId, b2.token)).reason));
  const p2c = (await start(b2.ref, b2.token, { phone: "0711111111" })).json;
  await sim(p2c.paymentId, "insufficient");
  check("insufficient balance explains itself", /balance/.test((await status(p2c.paymentId, b2.token)).reason));
  // Wrong number: the guest corrects it. The first prompt is abandoned, the second pays.
  const wrong = (await start(b2.ref, b2.token, { phone: "0722222222" })).json;
  const right = (await start(b2.ref, b2.token, { phone: "0733333333" })).json;
  check("correcting the number sends a new prompt", wrong.paymentId !== right.paymentId && right.phone === "254733333333");
  check("the abandoned prompt is closed", (await status(wrong.paymentId, b2.token)).status === "FAILED");
  await sim(right.paymentId);
  check("the corrected number confirms the booking", (await prisma.booking.findUniqueOrThrow({ where: { ref: b2.ref } })).status === "CONFIRMED");
  // …and then the wrong number's owner pays the abandoned prompt after all.
  await sim(wrong.paymentId);
  const dup = await prisma.payment.findUniqueOrThrow({ where: { id: wrong.paymentId } });
  check("a late duplicate payment is kept and flagged for refund", dup.status === "PAID" && /Duplicate/.test(dup.attention ?? ""), dup.attention);
  check("the booking was not confirmed twice", (await prisma.payment.count({ where: { bookingId: dup.bookingId!, status: "PAID", attention: null } })) === 1);
  // Timeout: nobody answers the prompt.
  const b3 = (await post("/api/bookings", booking())).json;
  const p3 = (await start(b3.ref, b3.token, { phone: "0744444444" })).json;
  await prisma.payment.update({ where: { id: p3.paymentId }, data: { createdAt: new Date(Date.now() - 4 * 60 * 1000) } });
  const st3 = await status(p3.paymentId, b3.token);
  check("an unanswered prompt times out", st3.status === "FAILED" && /in time/.test(st3.reason), st3);
  await sim(p3.paymentId);
  check("a payment that lands after the timeout still confirms", (await prisma.booking.findUniqueOrThrow({ where: { ref: b3.ref } })).status === "CONFIRMED");
  await resetLimits();

  section("Holds, expiry and money that arrives late");
  const b4 = (await post("/api/bookings", booking({ date: D2 }))).json;
  await prisma.booking.update({ where: { ref: b4.ref }, data: { holdExpiresAt: new Date(Date.now() - 60 * 1000) } });
  check("paying after the hold ran out is refused", (await start(b4.ref, b4.token)).json.code === "hold_expired");
  const freed = JSON.parse((await get(`/api/availability?date=${D2}&guests=4`)).text);
  check("an expired hold frees its seats at once", freed.services.find((s: any) => s.key === "dinner").seatsLeft === capacity);
  await runTick();
  check("the sweep marks it released", (await prisma.booking.findUniqueOrThrow({ where: { ref: b4.ref } })).status === "EXPIRED");
  check("the guest is told the hold ended", (await prisma.notificationLog.count({ where: { kind: "hold_expired", ref: b4.ref } })) >= 1);
  // Late money, table still free → revive and confirm.
  const b5 = (await post("/api/bookings", booking({ date: D2 }))).json;
  const p5 = (await start(b5.ref, b5.token, { phone: "0755555555" })).json;
  await prisma.booking.update({ where: { ref: b5.ref }, data: { holdExpiresAt: new Date(Date.now() - 10 * 60 * 1000), status: "EXPIRED" } });
  await sim(p5.paymentId);
  const r5 = await prisma.booking.findUniqueOrThrow({ where: { ref: b5.ref } });
  check("money after expiry re-takes the table when it is still free", r5.status === "CONFIRMED");
  await resetLimits();

  section("Double booking under load");
  // Bar side has limited seats. Fire more parties at it at once than it can hold.
  const bar = (await prisma.section.findUniqueOrThrow({ where: { slug: "bar-side" }, include: { tables: { where: { active: true } } } })).tables.reduce((n, t) => n + t.seats, 0);
  const tries = Math.floor(bar / 6) + 4;
  const results = await Promise.all(Array.from({ length: tries }, () => post("/api/bookings", booking({ date: D3, guests: 6, sectionPref: "bar-side" }))));
  const ok = results.filter((r) => r.status === 200).length;
  const full = results.filter((r) => r.json.code === "section_full").length;
  check(`${tries} simultaneous parties of 6 into ${bar} seats: exactly ${Math.floor(bar / 6)} get in`, ok === Math.floor(bar / 6) && full === tries - ok, { ok, full, codes: results.map((r) => r.json.code ?? r.status) });
  const used = await prisma.booking.aggregate({ where: { date: D3, section: { slug: "bar-side" }, email: EMAIL }, _sum: { guests: true } });
  check("the section is never over capacity", (used._sum.guests ?? 0) <= bar, used);
  await resetLimits();
  // Fill the whole dinner service, then try to check out one more: "the slot filled during checkout".
  const left = JSON.parse((await get(`/api/availability?date=${D3}&guests=1`)).text).services.find((s: any) => s.key === "dinner").seatsLeft as number;
  await prisma.booking.create({ data: { ref: "LE-FILLER", token: "filler-token", status: "CONFIRMED", occasion: "family", date: D3, serviceKey: "dinner", time: "19:00", startsAt: new Date(`${D3}T19:00:00+03:00`), guests: left - 2, menuMode: "A_LA_CARTE", menu: { title: "À la carte", pricePerHeadKes: 0, guests: [] }, addOns: [], name: "Filler", phone: "254700000000", email: EMAIL, totalKes: 0, depositKes: 0 } });
  const squeeze = await post("/api/bookings", booking({ date: D3, guests: 4 }));
  check("a slot that filled during checkout is refused with a clear message", squeeze.status === 409 && squeeze.json.code === "slot_full" && /just been taken/.test(squeeze.json.error), squeeze.json);
  const fits = await post("/api/bookings", booking({ date: D3, guests: 2 }));
  check("the last two seats can still be booked", fits.status === 200);
  const dinnerNow = JSON.parse((await get(`/api/availability?date=${D3}&guests=2`)).text).services.find((s: any) => s.key === "dinner");
  check("dinner now shows every time as fully booked", dinnerNow.seatsLeft === 0 && dinnerNow.slots.every((x: any) => !x.ok && x.reason === "full"), dinnerNow.seatsLeft);
  // Late money when the table has gone → flagged, never silently double booked.
  await prisma.booking.update({ where: { ref: fits.json.ref }, data: { status: "EXPIRED", holdExpiresAt: new Date(Date.now() - 1000) } });
  const taker = await post("/api/bookings", booking({ date: D3, guests: 2 }));
  check("released seats are immediately bookable by someone else", taker.status === 200);
  const latePay = await prisma.payment.create({ data: { purpose: "BOOKING", bookingId: (await prisma.booking.findUniqueOrThrow({ where: { ref: fits.json.ref } })).id, method: "MPESA", amountKes: fits.json.depositKes, phone: "254766666666", providerRef: `SIM-late-${Date.now()}` } });
  await sim(latePay.id);
  const late = await prisma.payment.findUniqueOrThrow({ where: { id: latePay.id }, include: { booking: true } });
  check("money for a table that has since gone is flagged, not double booked", late.status === "PAID" && /taken/.test(late.attention ?? "") && late.booking?.status === "EXPIRED", late.attention);
  await resetLimits();

  section("Cancellation, refunds and forfeits");
  const cancel = await post(`/api/bookings/${b1.ref}/cancel`, { token: b1.token });
  check("guest cancels well ahead: full refund promised", cancel.status === 200 && cancel.json.refundable === true, cancel.json);
  const pay1 = await prisma.payment.findUniqueOrThrow({ where: { id: p1c.paymentId } });
  check("the deposit is flagged 'refund due' for staff", /refund due/.test(pay1.attention ?? ""));
  check("cancelling releases the seats", JSON.parse((await get(`/api/availability?date=${D1}&guests=1`)).text).services.find((s: any) => s.key === "dinner").seatsLeft === capacity - 8);
  check("cancelling twice is refused", (await post(`/api/bookings/${b1.ref}/cancel`, { token: b1.token })).status === 409);
  check("cancelling with the wrong token is refused", (await post(`/api/bookings/${b2.ref}/cancel`, { token: "x" })).status === 404);
  await refundPayment(pay1.id, 1000, "Partial refund test", actor);
  check("partial refund is recorded", (await prisma.payment.findUniqueOrThrow({ where: { id: pay1.id } })).status === "PARTIALLY_REFUNDED");
  await refundPayment(pay1.id, pay1.amountKes - 1000, "Remainder", actor);
  const refunded = await prisma.payment.findUniqueOrThrow({ where: { id: pay1.id } });
  check("full refund closes the payment and clears the flag", refunded.status === "REFUNDED" && refunded.attention === null);
  check("refunding more than was paid is refused", await refundPayment(pay1.id, 1, "Too much", actor).then(() => false, () => true));
  // Late cancellation: inside the free-cancellation window.
  const b6 = (await post("/api/bookings", booking({ date: D2, time: "12:30", serviceKey: "lunch" }))).json;
  const p6 = (await start(b6.ref, b6.token, { phone: "0777777777" })).json;
  await sim(p6.paymentId);
  await prisma.booking.update({ where: { ref: b6.ref }, data: { startsAt: new Date(Date.now() + 5 * 3600 * 1000) } });
  const lateCancel = await post(`/api/bookings/${b6.ref}/cancel`, { token: b6.token });
  check("guest cancels late: told the deposit is not refundable", lateCancel.json.refundable === false && /not refundable/.test(lateCancel.json.note), lateCancel.json);
  await forfeitPayment(p6.paymentId, "Late cancellation", actor);
  check("staff can mark the deposit as forfeited", !!(await prisma.payment.findUniqueOrThrow({ where: { id: p6.paymentId } })).forfeitedAt);
  check("a forfeited deposit cannot be forfeited twice by mistake", await forfeitPayment(p6.paymentId, "Again", actor).then(() => false, () => true));
  // Reschedule keeps the deposit and re-checks capacity.
  const moved = await rescheduleBooking((await prisma.booking.findUniqueOrThrow({ where: { ref: b2.ref } })).id, { date: D2, serviceKey: "lunch", time: "13:00", guests: 5, sectionPref: "west-wing" }, actor);
  check("staff can reschedule a confirmed booking", moved.date === D2 && moved.time === "13:00" && moved.guests === 5 && moved.status === "CONFIRMED");
  check("rescheduling onto a blackout date is refused", await rescheduleBooking(moved.id, { date: D4, serviceKey: "lunch", time: "13:00", guests: 5, sectionPref: "none" }, actor).then(() => false, () => true));
  await resetLimits();

  section("Large group enquiries");
  const enq = await post("/api/enquiries", { contactName: "Wanjiru Kamau", company: "Acme Ltd", phone: "0712000111", email: EMAIL, eventType: "End-of-year office party", preferredDate: D2, altDate: D3, guests: 45, budget: "KES 250,000 – 500,000", menuPref: "Christmas menu", services: ["Private room", "AV and projector"], notes: "Awards at 8pm", consent: true });
  check("enquiry is accepted with a reference", enq.status === 200 && /^EV-/.test(enq.json.ref), enq.json);
  check("enquiry without consent is refused", (await post("/api/enquiries", { contactName: "X Y", phone: "0712000111", email: EMAIL, eventType: "Other celebration", preferredDate: D2, guests: 20, consent: false })).status === 400);
  const bot = await post("/api/enquiries", { contactName: "Bot", phone: "0712000111", email: EMAIL, eventType: "Other celebration", preferredDate: D2, guests: 20, consent: true, website: "http://spam" });
  check("a bot filling the hidden field creates nothing", bot.status === 200 && (await prisma.enquiry.count({ where: { contactName: "Bot" } })) === 0);
  const sp = await get(`/enquiry/${enq.json.ref}?t=${enq.json.token}`);
  check("guest status page shows the pipeline", sp.status === 200 && sp.text.includes("Quote sent") && sp.text.includes(enq.json.ref));
  check("the status page needs the token", (await get(`/enquiry/${enq.json.ref}?t=bad`)).status === 404);
  check("no deposit can be paid before a quote", (await post("/api/payments/start", { purpose: "ENQUIRY", ref: enq.json.ref, token: enq.json.token, method: "MPESA", phone: "0712000111" })).json.code === "not_payable");
  await prisma.enquiry.update({ where: { ref: enq.json.ref }, data: { status: "QUOTE_SENT", quoteKes: 380000, depositKes: 100000, quoteNote: "Christmas menu for 45", quoteSentAt: new Date() } });
  const ep = (await post("/api/payments/start", { purpose: "ENQUIRY", ref: enq.json.ref, token: enq.json.token, method: "MPESA", phone: "0712000111" })).json;
  await sim(ep.paymentId);
  check("paying the quote deposit moves the enquiry to 'Deposit paid'", (await prisma.enquiry.findUniqueOrThrow({ where: { ref: enq.json.ref } })).status === "DEPOSIT_PAID");
  await resetLimits();

  section("Gift cards");
  const gc = await post("/api/gift-cards", { amountKes: 5000, purchaserName: "Test Buyer", purchaserPhone: "0712000222", purchaserEmail: EMAIL, recipientName: "Lucky Friend", deliverVia: "WHATSAPP", recipientPhone: "0712000333", message: "Enjoy!" });
  check("gift card is created awaiting payment", gc.status === 200 && /^LE-\w{4}-\w{4}-\w{4}$/.test(gc.json.code), gc.json);
  check("an amount below the minimum is refused", (await post("/api/gift-cards", { amountKes: 5, purchaserName: "Test Buyer", purchaserPhone: "0712000222", purchaserEmail: EMAIL, recipientName: "Lucky Friend", deliverVia: "EMAIL", recipientEmail: EMAIL })).status === 400);
  const card0 = await prisma.giftCard.findUniqueOrThrow({ where: { code: gc.json.code } });
  check("an unpaid card cannot be redeemed", await redeemGiftCard(card0.id, 100, "", actor).then(() => false, () => true));
  check("the unpaid card page hides the code", !(await get(`/gift-cards/card/${gc.json.token}`)).text.includes(gc.json.code));
  const gp = (await post("/api/payments/start", { purpose: "GIFT_CARD", ref: "GIFT", token: gc.json.token, method: "MPESA", phone: "0712000222" })).json;
  await sim(gp.paymentId);
  const card = await prisma.giftCard.findUniqueOrThrow({ where: { code: gc.json.code } });
  check("payment activates the card with its full balance", card.status === "ACTIVE" && card.balanceKes === 5000 && !!card.expiresAt && !!card.deliveredAt);
  const ob = JSON.parse((await get("/api/dev/outbox")).text) as { kind: string; to: string; text: string }[];
  check("the card is delivered to the recipient and a copy to the buyer", ob.some((m) => m.kind === "giftcard_delivered" && m.to === "254712000333" && m.text.includes(card.code)) && ob.some((m) => m.kind === "giftcard_receipt"));
  check("the paid card page shows the code and balance", (await get(`/gift-cards/card/${gc.json.token}`)).text.includes(card.code));
  check("partial redemption leaves a balance", (await redeemGiftCard(card.id, 3200, "Bill 1", actor)) === 1800);
  check("spending more than the balance is refused", await redeemGiftCard(card.id, 2000, "", actor).then(() => false, () => true));
  const race = await Promise.allSettled([redeemGiftCard(card.id, 1800, "Till A", actor), redeemGiftCard(card.id, 1800, "Till B", actor)]);
  check("two tills cannot spend the same balance", race.filter((r) => r.status === "fulfilled").length === 1);
  check("a fully used card is marked redeemed", (await prisma.giftCard.findUniqueOrThrow({ where: { id: card.id } })).status === "REDEEMED");
  await resetLimits();

  section("Reminders and rate limits");
  const b7 = (await post("/api/bookings", booking({ date: D1, time: "20:00" }))).json;
  const p7 = (await start(b7.ref, b7.token, { phone: "0788888888" })).json;
  await sim(p7.paymentId);
  await prisma.booking.update({ where: { ref: b7.ref }, data: { startsAt: new Date(Date.now() + 40 * 3600 * 1000), createdAt: new Date(Date.now() - 24 * 3600 * 1000) } });
  const t1 = await runTick();
  const t2 = await runTick();
  check("the 48-hour reminder goes out once, not twice", t1.reminders48 === 1 && t2.reminders48 === 0, { t1, t2 });
  await prisma.booking.update({ where: { ref: b7.ref }, data: { status: "COMPLETED", startsAt: new Date(Date.now() - 20 * 3600 * 1000) } });
  const hour = new Date(Date.now() + 3 * 3600 * 1000).getUTCHours();
  const t3 = await runTick();
  check("the thank-you goes out the day after (daytime only)", hour >= 9 && hour < 20 ? t3.thankYous === 1 : t3.thankYous === 0, t3);
  await resetLimits();
  const find = await post("/api/lookup", { ref: b2.ref, phone: "0733 333 333" });
  check("find-my-booking needs the phone on the booking", find.status === 404);
  const found = await post("/api/lookup", { ref: b2.ref, phone: (await prisma.booking.findUniqueOrThrow({ where: { ref: b2.ref } })).phone });
  check("find-my-booking returns the private link", found.status === 200 && found.json.url.includes(b2.ref));
  let limited = false;
  for (let i = 0; i < 12; i++) if ((await post("/api/lookup", { ref: "LE-ZZZZZZ", phone: "0700000000" })).status === 429) limited = true;
  check("guessing references is rate limited", limited);

  await cleanup();
  check("settings were left untouched", JSON.stringify(await prisma.setting.findMany()) === JSON.stringify(settings0));
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) console.log("Failed:\n  - " + fails.join("\n  - "));
}

main()
  .catch(async (e) => {
    console.error("\nTest run crashed:", e);
    failed++;
    await cleanup().catch(() => {});
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(failed ? 1 : 0);
  });
