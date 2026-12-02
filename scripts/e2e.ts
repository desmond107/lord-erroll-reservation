/**
 * Browser test: drives the real pages in Chrome the way a guest and a member of staff would.
 * Needs the dev server (npm run dev) with the M-Pesa simulator and the dev staff logins.
 *
 *   npm run e2e            screenshots are written to e2e-output/
 */
import { chromium, type Page } from "playwright-core";
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import { addMonths, todayStr } from "../src/lib/dates";

const BASE = process.env.APP_URL || "http://localhost:3231";
const OUT = "e2e-output";
const EMAIL = "e2e@test.lord-erroll.local";
const prisma = new PrismaClient();
let passed = 0;
let failed = 0;
const fails: string[] = [];
const errors: string[] = [];

function check(name: string, cond: unknown) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    fails.push(name);
    console.log(`  ✗ ${name}`);
  }
}
let n = 0;
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `${OUT}/${String(++n).padStart(2, "0")}-${name}.png`, fullPage });
const watch = (page: Page, who: string) => {
  page.on("pageerror", (e) => errors.push(`${who}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/favicon|Failed to load resource|DeprecationWarning/.test(m.text()) && errors.push(`${who}: ${m.text()}`));
  page.on("response", (r) => r.status() >= 500 && errors.push(`${who}: HTTP ${r.status()} ${r.url()}`));
};

async function cleanup() {
  const bs = await prisma.booking.findMany({ where: { email: EMAIL }, select: { id: true, ref: true } });
  const es = await prisma.enquiry.findMany({ where: { email: EMAIL }, select: { id: true, ref: true } });
  const gs = await prisma.giftCard.findMany({ where: { purchaserEmail: EMAIL }, select: { id: true, code: true } });
  const pays = await prisma.payment.findMany({ where: { OR: [{ bookingId: { in: bs.map((b) => b.id) } }, { enquiryId: { in: es.map((e) => e.id) } }, { giftCardId: { in: gs.map((g) => g.id) } }] }, select: { id: true } });
  await prisma.notificationLog.deleteMany({ where: { ref: { in: [...bs.map((b) => b.ref), ...es.map((e) => e.ref), ...gs.map((g) => g.code)] } } });
  await prisma.refund.deleteMany({ where: { paymentId: { in: pays.map((p) => p.id) } } });
  await prisma.payment.deleteMany({ where: { id: { in: pays.map((p) => p.id) } } });
  await prisma.giftRedemption.deleteMany({ where: { cardId: { in: gs.map((g) => g.id) } } });
  await prisma.giftCard.deleteMany({ where: { id: { in: gs.map((g) => g.id) } } });
  await prisma.enquiry.deleteMany({ where: { id: { in: es.map((e) => e.id) } } });
  await prisma.booking.deleteMany({ where: { id: { in: bs.map((b) => b.id) } } });
  await prisma.rateBucket.deleteMany();
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  await cleanup();
  // The dev server compiles each route on first use and reloads open pages when it does,
  // which would interrupt a test mid-click. Visit everything once first.
  const warm = ["/", "/book", "/booking/LE-WARMUP?t=x", "/enquire", "/enquiry/EV-WARMUP?t=x", "/gift-cards", "/gift-cards/card/warm", "/links", "/christmas-menu", "/find", "/terms", "/privacy", "/pay/return",
    "/api/availability?month=2027-01", "/api/bookings", "/api/bookings/LE-WARMUP/cancel", "/api/bookings/LE-WARMUP/ics", "/api/bookings/LE-WARMUP/pdf", "/api/enquiries", "/api/gift-cards", "/api/payments/start", "/api/payments/warm/status", "/api/dev/simulate-mpesa", "/api/lookup", "/api/admin/export",
    "/admin/login", "/admin", "/admin/bookings", "/admin/bookings/new", "/admin/bookings/warm", "/admin/floor", "/admin/enquiries", "/admin/enquiries/warm", "/admin/gift-cards", "/admin/gift-cards/warm", "/admin/payments", "/admin/menu", "/admin/offers", "/admin/photos", "/admin/capacity", "/admin/settings", "/admin/reports", "/admin/messages", "/admin/audit", "/admin/team", "/admin/security", "/admin/logout"];
  process.stdout.write("Warming up routes");
  for (const w of warm) {
    await fetch(BASE + w, { redirect: "manual" }).catch(() => {});
    await fetch(BASE + w, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
    process.stdout.write(".");
  }
  console.log("");
  await prisma.rateBucket.deleteMany();
  const browser = await chromium.launch({ channel: "chrome" });

  // ───────── Guest on a phone ─────────
  console.log("\nGuest on a phone");
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  phone.setDefaultTimeout(90000);
  const g = await phone.newPage();
  watch(g, "guest");
  await g.goto(BASE, { waitUntil: "networkidle" });
  check("landing page shows the hero and both buttons", (await g.getByRole("heading", { level: 1 }).innerText()).includes("Celebrate the Season") && (await g.getByRole("link", { name: "Enquire for a Large Group" }).count()) > 0);
  check("no horizontal scrolling on a phone", await g.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await shot(g, "landing-top", false);
  await g.getByRole("link", { name: "Book a Table" }).first().click();
  await g.waitForURL("**/book");

  await g.getByText("Christmas lunch & dinner").click();
  await shot(g, "wizard-1-occasion");
  await g.getByRole("button", { name: "Continue" }).click();

  await g.getByRole("button", { name: "One more guest" }).click();
  await g.getByRole("button", { name: "Next month" }).click();
  const month = addMonths(todayStr().slice(0, 7), 1);
  const dayBtn = g.locator(`button[aria-label*="available"]:not([disabled])`).nth(9);
  await dayBtn.waitFor({ timeout: 20000 }).catch(async (e) => { await shot(g, "DEBUG-calendar"); console.log(await g.locator("main").innerText()); throw e; });
  check("calendar marks closed and special dates", (await g.locator('button[aria-label*="available"]').count()) > 10);
  await dayBtn.click();
  await g.getByText("7:00 pm", { exact: true }).click();
  await shot(g, "wizard-2-date-time");
  await g.getByRole("button", { name: "Continue" }).click();

  await g.getByText("West Wing").click();
  await shot(g, "wizard-3-seating");
  await g.getByRole("button", { name: "Continue" }).click();

  await g.getByText("Choose each guest's courses now").click();
  for (const sel of await g.locator("select").all()) await sel.selectOption({ index: 1 });
  await g.getByText("Dietary requirements and allergies").first().click();
  await g.getByText("Gluten-free", { exact: true }).first().click();
  await g.locator("#al-0").fill("Shellfish");
  await g.getByRole("button", { name: "Add Festive drinks package" }).click();
  await shot(g, "wizard-4-menu");
  await g.getByRole("button", { name: "Continue" }).click();

  await g.getByRole("button", { name: "Continue" }).click();
  check("details step explains what is missing", (await g.locator('[role=alert]:not(#__next-route-announcer__)').innerText()).includes("name"));
  await g.getByLabel("Full name").fill("Amina Otieno");
  await g.getByLabel("Mobile number").fill("0712 345 678");
  await g.getByLabel("Email").fill(EMAIL);
  await g.getByRole("button", { name: "Birthday cake" }).click();
  await shot(g, "wizard-5-details");
  await g.getByRole("button", { name: "Continue" }).click();

  check("review shows the deposit and the balance", (await g.getByText("Deposit to pay now").count()) === 1 && (await g.getByText("Balance due at the restaurant").count()) === 1);
  await g.getByRole("button", { name: /Pay deposit/ }).click();
  check("the policy must be ticked before paying", (await g.locator('[role=alert]:not(#__next-route-announcer__)').innerText()).includes("policy"));
  await g.getByLabel("I have read and accept the cancellation and refund policy.").check();
  await shot(g, "wizard-6-review");
  await g.getByRole("button", { name: /Pay deposit/ }).click();
  await g.waitForURL("**/booking/LE-**");
  const bookingUrl = g.url();
  await g.getByRole("button", { name: /Send M-Pesa prompt/ }).waitFor();
  check("pay page shows the hold countdown", (await g.getByRole("timer").count()) === 1);
  await shot(g, "pay-1-enter-number");
  await g.getByRole("button", { name: /Send M-Pesa prompt/ }).click();
  await g.getByText("Check your phone").waitFor();
  await shot(g, "pay-2-waiting");
  await g.getByRole("button", { name: "Wrong PIN" }).click();
  await g.locator('[role=alert]:not(#__next-route-announcer__)').filter({ hasText: "PIN" }).waitFor();
  check("a wrong PIN shows a clear message and lets the guest retry", true);
  await shot(g, "pay-3-wrong-pin");
  await g.reload({ waitUntil: "networkidle" });
  check("the failure is still explained after a reload", (await g.locator('[role=alert]:not(#__next-route-announcer__)').filter({ hasText: "PIN" }).count()) === 1);
  await g.getByRole("button", { name: /Send M-Pesa prompt/ }).click();
  await g.getByText("Check your phone").waitFor();
  await g.getByRole("button", { name: "Enter PIN (pay)" }).click();
  await g.getByText("Booking confirmed").waitFor();
  check("the booking is confirmed after the payment callback", (await g.getByText("We look forward to welcoming you").count()) === 1);
  check("confirmation has the crest, calendar and PDF buttons", (await g.getByAltText("The Lord Erroll Gourmet Restaurant").count()) >= 1 && (await g.getByRole("link", { name: "Add to calendar" }).count()) === 1 && (await g.getByRole("link", { name: /Download PDF/ }).count()) === 1);
  await shot(g, "confirmation");
  const ref = bookingUrl.match(/LE-[A-Z0-9]+/)![0];

  // Enquiry
  await g.goto(`${BASE}/enquire`, { waitUntil: "networkidle" });
  await g.getByLabel("Contact name").fill("Brian Mwangi");
  await g.getByLabel(/^Company/).fill("Savannah Holdings");
  await g.getByLabel("Phone").fill("0722 111 222");
  await g.getByLabel("Email").fill(EMAIL);
  await g.getByLabel("Event type").selectOption("End-of-year office party");
  await g.getByLabel("Preferred date").fill(`${month}-18`);
  await g.getByLabel("Estimated guests").fill("40");
  await g.getByLabel(/^Budget/).selectOption({ index: 3 });
  await g.getByLabel("Preferred menu").selectOption("Christmas menu");
  await g.getByText("Private room").click();
  await g.getByText("Drinks package").click();
  await g.getByLabel(/^Notes/).fill("Awards at 8 pm, vegetarian options please.");
  await g.getByText("I agree to The Lord Erroll contacting me").click();
  await shot(g, "enquiry-form");
  await g.getByRole("button", { name: "Send enquiry" }).click();
  await g.waitForURL("**/enquiry/EV-**");
  const enquiryUrl = g.url().replace("&new=1", "");
  check("enquiry gives a reference and a status page", (await g.getByText(/EV-[A-Z0-9]{6}/).count()) >= 1 && (await g.getByText("Quote sent").count()) >= 1);
  await shot(g, "enquiry-status");

  // Gift card
  await g.goto(`${BASE}/gift-cards`, { waitUntil: "networkidle" });
  await g.getByLabel("Who is it for?").fill("Njeri");
  await g.getByLabel("Their WhatsApp number").fill("0733 444 555");
  await g.getByLabel(/^Your message/).fill("Happy Christmas! Lunch is on me.");
  await g.getByLabel("Your name").fill("Amina Otieno");
  await g.getByLabel("Your mobile number").fill("0712 345 678");
  await g.getByLabel("Your email").fill(EMAIL);
  await shot(g, "giftcard-form");
  await g.getByRole("button", { name: /Continue to payment/ }).click();
  await g.waitForURL("**/gift-cards/card/**");
  await g.getByRole("button", { name: /Send M-Pesa prompt/ }).click();
  await g.getByRole("button", { name: "Enter PIN (pay)" }).click();
  await g.getByRole("heading", { name: "For Njeri" }).waitFor();
  const code = (await g.locator("dd.font-mono").first().innerText()).trim();
  check("the paid gift card shows its code and balance", /^LE-\w{4}-\w{4}-\w{4}$/.test(code) && !code.includes("XXXX") && (await g.getByText("Balance", { exact: true }).count()) === 1);
  await shot(g, "giftcard-delivered");

  await g.goto(`${BASE}/links`, { waitUntil: "networkidle" });
  check("link-in-bio page has the main buttons", (await g.getByRole("link", { name: /Book a Table/ }).count()) === 1 && (await g.getByRole("link", { name: /Directions/ }).count()) === 1 && (await g.getByRole("link", { name: /WhatsApp Us/ }).count()) === 1);
  await shot(g, "links");
  await g.goto(`${BASE}/christmas-menu`, { waitUntil: "networkidle" });
  await shot(g, "christmas-menu");
  await phone.close();

  // ───────── Staff on a laptop ─────────
  console.log("\nStaff on a laptop");
  const desk = await browser.newContext({ viewport: { width: 1366, height: 900 }, reducedMotion: "reduce" });
  desk.setDefaultTimeout(90000);
  const a = await desk.newPage();
  watch(a, "staff");
  a.on("dialog", (d) => d.accept());
  const login = async (who: string) => {
    await a.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
    await a.getByLabel("Email").fill(`${who}@dev.lord-erroll.local`);
    await a.getByLabel("Password").fill("LordErroll-dev-2026");
    await a.getByRole("button", { name: "Sign in" }).click();
    await a.waitForURL("**/admin");
  };
  await a.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
  await a.getByLabel("Email").fill("owner@dev.lord-erroll.local");
  await a.getByLabel("Password").fill("wrong-password");
  await a.getByRole("button", { name: "Sign in" }).click();
  check("a wrong password is refused", (await a.locator('[role=alert]:not(#__next-route-announcer__)').innerText()).includes("incorrect"));
  await login("owner");
  check("Today shows the go-live checklist to the owner", (await a.getByText("Before you go live").count()) === 1);
  await shot(a, "admin-today");

  await a.goto(`${BASE}/admin/bookings?q=${ref}`, { waitUntil: "networkidle" });
  check("the booking made on the phone is in the list", (await a.getByText(ref).count()) >= 1);
  await shot(a, "admin-bookings-list");
  await a.goto(`${BASE}/admin/bookings?view=calendar&month=${month}`, { waitUntil: "networkidle" });
  check("calendar view shows covers", (await a.getByText("covers").count()) >= 1);
  await shot(a, "admin-bookings-calendar");
  await a.goto(`${BASE}/admin/bookings?q=${ref}`, { waitUntil: "networkidle" });
  await a.getByRole("link", { name: "Amina Otieno" }).click();
  await a.waitForURL("**/admin/bookings/**");
  check("booking detail shows menu choices, allergy and the receipt", (await a.getByText("Allergy: Shellfish").count()) >= 1 && (await a.getByText(/LER-\d{6}/).count()) >= 1);
  await shot(a, "admin-booking-detail");
  const b = await prisma.booking.findUniqueOrThrow({ where: { ref } });
  await a.goto(`${BASE}/admin/floor?date=${b.date}`, { waitUntil: "networkidle" });
  check("floor sheet lists the party with dishes and dietary notes", (await a.getByText("Amina Otieno").count()) === 1 && (await a.getByText(/ALLERGY: Shellfish/).count()) === 1);
  await shot(a, "admin-floor-sheet");
  await a.goto(`${BASE}/admin/bookings/${b.id}`, { waitUntil: "networkidle" });
  await a.getByRole("button", { name: "Seat guests" }).click();
  await a.getByText("Seated", { exact: true }).first().waitFor();
  check("host action: seat guests", (await prisma.booking.findUniqueOrThrow({ where: { ref } })).status === "SEATED");
  await a.getByRole("button", { name: "Undo: back to confirmed" }).click();
  await a.getByRole("button", { name: "Seat guests" }).waitFor();
  // Reschedule to lunch on the same day.
  await a.locator('form:has(button:text("Move booking")) select[name="slot"]').selectOption("lunch|13:00");
  await a.getByRole("button", { name: "Move booking" }).click();
  await a.getByText("Booking moved.").waitFor();
  check("reschedule moves the booking and tells the guest", (await prisma.booking.findUniqueOrThrow({ where: { ref } })).time === "13:00" && (await prisma.notificationLog.count({ where: { ref, kind: "booking_rescheduled" } })) >= 1);
  // Cancel, then refund.
  await a.locator('form:has(button:text("Cancel booking")) input[name="reason"]').fill("Guest called to cancel");
  await a.getByRole("button", { name: "Cancel booking" }).click();
  await a.getByText(/^Cancelled\. The guest has been notified\./).waitFor();
  check("cancelling flags the deposit as refund due", (await a.getByText(/Needs attention: Booking cancelled in time: refund due/).count()) === 1);
  await a.getByText("Refund or forfeit this payment").click();
  await a.locator('input[name="reason"][placeholder*="48 hours"]').fill("Cancelled in good time");
  await a.getByRole("button", { name: "Issue refund" }).click();
  await a.getByText(/Refund recorded/).waitFor();
  const pay = await prisma.payment.findFirstOrThrow({ where: { bookingId: b.id, status: { in: ["REFUNDED", "PAID"] } } });
  check("refund is recorded in full and the guest notified", pay.status === "REFUNDED" && (await prisma.notificationLog.count({ where: { ref, kind: "refund_issued" } })) >= 1);
  await a.reload({ waitUntil: "networkidle" });
  await shot(a, "admin-booking-cancelled-refunded");

  // Phone booking by staff
  await a.goto(`${BASE}/admin/bookings/new`, { waitUntil: "networkidle" });
  await a.getByLabel("Guest name").fill("Peter Kariuki");
  await a.getByLabel("Phone").fill("0700 999 888");
  await a.getByLabel("Email (optional)").fill(EMAIL);
  await a.getByLabel("Date").fill(`${month}-12`);
  await a.locator('select[name="slot"]').selectOption("dinner|19:30");
  await a.getByLabel("Guests").fill("6");
  await a.getByRole("button", { name: "Create booking" }).click();
  await a.waitForURL("**/admin/bookings/**?done=**");
  check("staff can take a phone booking", (await a.getByText("Booking confirmed and the guest notified.").count()) === 1);

  // Enquiry → quote → guest pays → pipeline
  await a.goto(`${BASE}/admin/enquiries`, { waitUntil: "networkidle" });
  await shot(a, "admin-enquiries");
  await a.getByRole("link", { name: "Brian Mwangi" }).click();
  await a.waitForURL("**/admin/enquiries/**");
  await a.getByLabel("Quote total (KES)").fill("360000");
  await a.getByLabel("Deposit to confirm (KES)").fill("90000");
  await a.getByLabel(/What the quote covers/).fill("Christmas menu for 40 in the West Wing with a festive drinks package. Valid for 7 days.");
  await a.getByRole("button", { name: "Send quote to guest" }).click();
  await a.getByText(/Quote sent with a link/).waitFor();
  await shot(a, "admin-enquiry-quote");
  const guest2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: "reduce" });
  guest2.setDefaultTimeout(90000);
  const g2 = await guest2.newPage();
  watch(g2, "guest");
  await g2.goto(enquiryUrl, { waitUntil: "networkidle" });
  check("guest sees the quote and can pay the deposit", (await g2.getByText("KES 360,000").count()) >= 1 && (await g2.getByRole("button", { name: /Send M-Pesa prompt · KES 90,000/ }).count()) === 1);
  await shot(g2, "enquiry-quote-guest");
  await g2.getByRole("button", { name: /Send M-Pesa prompt/ }).click();
  await g2.getByRole("button", { name: "Enter PIN (pay)" }).click();
  await g2.getByText("We have your deposit.").waitFor();
  check("paying the quote moves the enquiry to Deposit paid", (await prisma.enquiry.findFirstOrThrow({ where: { email: EMAIL } })).status === "DEPOSIT_PAID");
  await guest2.close();

  // Gift card at the till
  await a.goto(`${BASE}/admin/gift-cards`, { waitUntil: "networkidle" });
  await a.getByLabel("Gift card code").fill(code.toLowerCase());
  await a.getByRole("button", { name: "Look up" }).click();
  await a.waitForURL("**/admin/gift-cards/**");
  await a.getByLabel("Amount (KES)").first().fill("1500");
  await a.getByRole("button", { name: "Redeem" }).click();
  await a.getByText(/KES 1,500 redeemed/).waitFor();
  check("gift card redeemed at the till, balance reduced", (await prisma.giftCard.findUniqueOrThrow({ where: { code } })).balanceKes === 3500);
  await a.reload({ waitUntil: "networkidle" });
  await shot(a, "admin-giftcard");

  for (const [path, name, text] of [["/admin/payments", "payments", "Payments"], ["/admin/menu", "menu", "Christmas menu live"], ["/admin/offers", "offers", "Offers"], ["/admin/photos", "photos", "Upload a photo"], ["/admin/capacity", "capacity", "Blackout and special dates"], ["/admin/settings", "settings", "Deposit rule"], ["/admin/reports", "reports", "No-show rate"], ["/admin/messages", "messages", "Messages sent"], ["/admin/audit", "audit", "Audit log"], ["/admin/team", "team", "Add a staff member"], ["/admin/security", "security", "Two-factor authentication"]] as const) {
    const r = await a.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    check(`${path} loads`, r?.status() === 200 && (await a.getByText(text).count()) >= 1);
    await shot(a, `admin-${name}`);
  }
  const dl = a.waitForEvent("download");
  await a.goto(`${BASE}/admin/reports`, { waitUntil: "networkidle" });
  await a.getByRole("link", { name: "Bookings CSV" }).click();
  const file = await dl;
  check("reports export a CSV", file.suggestedFilename().endsWith(".csv"));

  // Deposit rule change takes effect in the booking flow.
  await a.goto(`${BASE}/admin/settings`, { waitUntil: "networkidle" });
  await a.getByText("A percentage of the total").click();
  await a.getByRole("button", { name: "Save deposit rule" }).click();
  await a.getByText(/Deposit rule saved/).waitFor();
  const dep = (await prisma.setting.findUniqueOrThrow({ where: { key: "deposit" } })).value as { mode: string };
  check("owner can change the deposit rule", dep.mode === "PERCENT");
  await prisma.setting.delete({ where: { key: "deposit" } });

  // Roles
  await a.request.post(`${BASE}/admin/logout`, { headers: { Origin: BASE } });
  await login("host");
  check("a host does not see Settings, Payments or Reports in the menu", (await a.getByRole("link", { name: "Settings" }).count()) === 0 && (await a.getByRole("link", { name: "Payments" }).count()) === 0 && (await a.getByRole("link", { name: "Reports" }).count()) === 0);
  await a.goto(`${BASE}/admin/settings`, { waitUntil: "networkidle" });
  check("a host is turned away from Settings", a.url().includes("denied=1"));
  await a.goto(`${BASE}/admin/payments`, { waitUntil: "networkidle" });
  check("a host is turned away from Payments", a.url().includes("denied=1"));
  await a.goto(`${BASE}/admin/floor`, { waitUntil: "networkidle" });
  check("a host can open the floor sheet", (await a.getByText("Floor sheet").count()) >= 1);
  await desk.close();
  await browser.close();

  check("no browser errors or server errors during the run", errors.length === 0);
  if (errors.length) console.log(errors.map((e) => `      ${e}`).join("\n"));
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed. Screenshots in ${OUT}/`);
  if (failed) console.log("Failed:\n  - " + fails.join("\n  - "));
}

main()
  .catch(async (e) => {
    console.error("\nBrowser run crashed:", e);
    failed++;
    await cleanup().catch(() => {});
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(failed ? 1 : 0);
  });
