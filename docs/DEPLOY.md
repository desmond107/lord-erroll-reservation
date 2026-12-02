# Deploying The Lord Erroll reservations

The app is a standard Next.js server with a PostgreSQL database. It needs HTTPS, one persistent folder for uploaded photos, and something to call the scheduler every five minutes.

## 1. Server

Any Node 20+ host works (a VPS with Docker, Render, Railway, Fly). A `Dockerfile` is included.

```bash
docker build -t le-reservations .
docker run -d --env-file .env -p 3000:3000 -v /var/lib/le-reservations/uploads:/var/lib/le-reservations/uploads le-reservations
```

The container runs `prisma migrate deploy` on start. Put it behind a reverse proxy that terminates TLS (Caddy, nginx, or the platform's own) and forwards `X-Forwarded-For` and `X-Forwarded-Host`. The app sends HSTS, a nonce-based Content-Security-Policy and the usual hardening headers itself.

First run:

```bash
npm run db:seed -- --production                                # structure only: sample menu NOT live, sample offers hidden, no staff
npm run admin:create -- owner@lord-erroll.com "Owner Name" OWNER   # prints a one-time password
```

Sign in at `/admin`, change the password and set up two-factor under Security (required when `ADMIN_2FA=required`). Add managers and hosts under Team.

## 2. Environment

Copy `.env.example` and fill it in. `APP_URL` must be the public https address: it is used in payment callbacks, emails, texts and share previews. Generate `AUTH_SECRET`, `CRON_SECRET` and `MPESA_CALLBACK_SECRET` with the commands in the file. Keep `PAYMENTS_SIMULATE` at `0`.

## 3. M-Pesa (Daraja STK Push)

1. On the Daraja portal, create an app with **Lipa na M-Pesa Online** and go live with the restaurant's Paybill or Till.
2. Set `MPESA_ENV=production`, the consumer key and secret, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, and `MPESA_TRANSACTION_TYPE` (`CustomerPayBillOnline` for a Paybill, `CustomerBuyGoodsOnline` for a Till, with `MPESA_PARTY_B` if the till number differs from the shortcode).
3. The callback URL is built automatically: `<APP_URL>/api/payments/mpesa/callback/<MPESA_CALLBACK_SECRET>`. It must be reachable from the internet over https. Optionally list Safaricom's callback IPs in `MPESA_ALLOWED_IPS`.
4. Test with a real KES 1 deposit: temporarily set the deposit to "flat KES 1" in Settings, book, pay, and confirm the booking flips to Confirmed and a receipt appears. Then refund it by hand and restore the rule.

To rehearse first, use `MPESA_ENV=sandbox` with Daraja's sandbox credentials.

## 4. Paystack (optional alternative: card and M-Pesa)

Set `PAYSTACK_SECRET_KEY` and, in the Paystack dashboard, set the webhook URL to `<APP_URL>/api/payments/paystack/webhook`. Guests are then offered both methods. Refunds of Paystack payments are sent automatically from the dashboard.

## 5. Email, SMS and WhatsApp

- **Email:** a Resend API key and a verified sending domain (`EMAIL_FROM`).
- **SMS:** Africa's Talking (`AT_USERNAME`, `AT_API_KEY`, and a registered `AT_SENDER_ID` such as `LORDERROLL`) or Twilio.
- **WhatsApp:** Meta Cloud API. Create and get approval for a template named as in `WHATSAPP_TEMPLATE` (default `reservation_notice`), category Utility, with one body variable `{{1}}`, for example: `The Lord Erroll: {{1}}`. For the crest on WhatsApp messages give the template an image header and set `WHATSAPP_HEADER_IMAGE` to `<APP_URL>/brand/logo-full.png`. When WhatsApp is configured, guest texts go by WhatsApp; otherwise by SMS.

Who receives staff alerts is set in Admin → Settings → Staff alerts.

## 6. The scheduler (required)

Every five minutes, call:

```
POST <APP_URL>/api/cron/tick        Authorization: Bearer <CRON_SECRET>
```

It releases unpaid holds, settles payments nobody is watching, sends the 48-hour and same-day reminders and the thank-you message, completes seated bookings, and erases guest details after the retention period. Every part is safe to repeat.

```cron
*/5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://book.lord-erroll.com/api/cron/tick >/dev/null
```

Without it, holds still stop counting against availability when they expire and payments still confirm while the guest's page is open, but reminders will not go out.

## 7. Backups

`npm run backup` writes a compressed database dump and the uploaded photos to `BACKUP_DIR` and keeps 30 days. Run it nightly from cron and copy the folder off the server.

## 8. Go-live checklist

- [ ] `APP_URL` is the https address; `/api/health` returns `{"ok":true}`
- [ ] Owner account created; two-factor on; dev logins do not exist (`--production` seed)
- [ ] M-Pesa live and tested with a real payment; `PAYMENTS_SIMULATE=0`
- [ ] Email and SMS or WhatsApp sending (book a test table and check Admin → Messages sent shows "Sent")
- [ ] Scheduler running (an unpaid test booking is released after the hold time)
- [ ] Everything in the README's "Before going live" table confirmed by the restaurant
- [ ] The Today page shows no "Before you go live" items
- [ ] Privacy notice and cancellation policy reviewed; the restaurant is registered with the ODPC as a data controller if required
- [ ] Nightly backup scheduled and a restore tried once
- [ ] Share `/links` in the Instagram and WhatsApp bios; paste the site URL into WhatsApp to check the preview card

## Data protection notes (Kenya DPA 2019)

- Collected: name, phone, email, booking details, dietary and allergy notes (health-related, used only to prepare the meal), payment references. No card numbers or PINs ever reach this server.
- Guest pages are opened with an unguessable private link; lookups by reference and phone are rate limited.
- Staff access is by individual account with roles, optional or required two-factor, lock-out after failed sign-ins, and an audit log of every change, refund and export.
- Message logs store masked recipients. Guest contact details are erased automatically after the retention period set in Settings (24 months by default); payment records are kept for tax law.
- Data requests come to reservations@lord-erroll.com; a booking can be found by reference and its details edited or cleared in the dashboard.
