# The Lord Erroll — Reservations

Online reservations for The Lord Erroll Gourmet Restaurant, 89 Ruaka Road, Nairobi: a festive landing page, a step-by-step table booking flow with M-Pesa deposits, large group and event enquiries with quotes, digital gift cards, a link-in-bio page, and a staff dashboard.

Next.js 15 (App Router) · React 19 · Tailwind 4 · Prisma 6 · PostgreSQL.

## Run it locally

```bash
createdb lord_erroll_reservations
cp .env.example .env          # for local work set DATABASE_URL, APP_URL=http://localhost:3231,
                              # ADMIN_2FA=optional, PAYMENTS_SIMULATE=1, UPLOAD_DIR=./storage/uploads
npm install
npm run db:deploy             # create the tables
npm run db:seed               # sample content + three dev staff logins
npm run dev                   # http://localhost:3231
```

Dev staff logins (created by the seed, never in production): `owner@`, `manager@` and `host@dev.lord-erroll.local`, password `LordErroll-dev-2026`. Sign in at `/admin`.

With `PAYMENTS_SIMULATE=1` and no M-Pesa keys, the payment panel shows a **simulator** in place of a real phone prompt: pay, cancel, wrong PIN, no balance, phone unreachable. Emails and texts are not sent without provider keys; they are logged under **Admin → Messages sent** and readable at `/api/dev/outbox`.

## Tests

Both run against the dev server.

| Command | What it does |
| --- | --- |
| `npm test` | 100 checks through the HTTP API: availability, validation, the full deposit flow, wrong PIN / wrong number / timeout, duplicate and late payments, expired holds, simultaneous bookings for the last seats, a slot filling during checkout, cancellation, refunds, forfeits, enquiries, gift cards, reminders, rate limits. |
| `npm run e2e` | 46 checks in Chrome: a guest on a phone books, pays, enquires and buys a gift card; staff sign in, seat, reschedule, cancel, refund, quote, redeem and export; role restrictions. Screenshots land in `e2e-output/`. |
| `npm run typecheck`, `npm run lint`, `npm run build` | Static checks and the production build. |

Each suite deletes what it creates (`@test.lord-erroll.local` addresses).

## What is where

```
src/app/(site)/         landing, /book wizard, /booking/[ref], /enquire, /enquiry/[ref], /gift-cards, /christmas-menu, /find, legal
src/app/links/          the link-in-bio page
src/app/admin/          staff dashboard (sign-in, 2FA, and every screen under (app)/)
src/app/api/            JSON API, payment callbacks, scheduler, CSV export
src/lib/availability.ts capacity, time slots and the locked seat allocation
src/lib/bookings.ts     create / hold / expire / cancel / reschedule
src/lib/pricing.ts      server-side prices; src/lib/deposit.ts the deposit rule
src/lib/payments/       core.ts (the pluggable payment layer), mpesa.ts (Daraja), paystack.ts
src/lib/messages.ts     every email and text, in one file
src/lib/tick.ts         the five-minute scheduled job
prisma/schema.prisma    the data model
```

### How double booking is prevented

Capacity is counted in seats per section per service. Seats are taken inside a database transaction that first takes a Postgres advisory lock for that date and service, so two guests can never be given the same last seats, however many servers are running. An unpaid booking holds its seats only until its hold runs out (15 minutes by default).

### How payments are kept honest

- A booking is confirmed only by `confirmPayment`, which is called only with a result the provider has verified (the M-Pesa callback re-checked with Safaricom's STK Query; the Paystack webhook signature plus a verify call). The browser can never confirm a booking.
- `confirmPayment` is idempotent and row-locked: repeated callbacks do nothing.
- A provider transaction id is unique in the database, so one payment can never confirm two bookings.
- Money that arrives twice, or after the table has gone, is never lost: the payment is kept and flagged under **Payments → Needs attention** for a refund.

To add another provider, see the comment at the top of `src/lib/payments/core.ts`.

## Before going live

**The seed contains placeholders that the restaurant must confirm or replace in the admin.** The dashboard's "Before you go live" card tracks the important ones.

| Placeholder | Where to change it |
| --- | --- |
| Christmas menu dishes and the KES 8,500 price | Admin → Christmas menu (then untick "sample") |
| The three festive offers | Admin → Offers |
| Drinks package, cake and décor prices | Admin → Christmas menu → extras |
| Table counts and seats per section; the four section descriptions | Admin → Tables and times |
| Service times (lunch 12:00–14:30, tea 15:00–16:30, dinner 18:30–21:00 last seating) and footer opening hours | Admin → Tables and times; Settings |
| Deposit rule (KES 1,000 per guest), hold time, online limit of 14 | Admin → Settings |
| Cancellation policy wording (48 hours) | Admin → Settings — have it reviewed |
| Digital menu, feedback and social links (empty, so hidden) | Admin → Settings |
| Privacy notice and booking terms | `src/app/(site)/privacy` and `/terms` — have them reviewed |

**Photography.** The gallery uses the restaurant's own photos of the verandah, dining rooms, Highlander Bar and lawn. There are no food or event photos yet; upload them under Admin → Photos (areas "Food" and "Events" appear in the gallery filter once they have photos). The seating-area cards are text-only until a photo is chosen for each section.

Deployment, provider setup and the scheduler are in [docs/DEPLOY.md](docs/DEPLOY.md). The day-to-day guide for staff is [docs/ADMIN-GUIDE.md](docs/ADMIN-GUIDE.md).

## Known limits

- **M-Pesa refunds are recorded, not sent.** Daraja reversals need separate initiator credentials, so staff send the money from the till or business portal and the system records it and notifies the guest. Paystack refunds are sent automatically.
- **SMS cannot carry a logo.** The crest is in every email, the confirmation page and the PDF. On WhatsApp it appears if the approved template has an image header (`WHATSAPP_HEADER_IMAGE`).
- **Guests change bookings by contacting the restaurant**; they can cancel online themselves. Staff reschedule in the dashboard.
- A party too large for any single section is accepted while total seats allow and shown as "Unassigned" for the host to split.
# lord-erroll-reservation
