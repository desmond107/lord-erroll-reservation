import { requireAdmin } from "@/lib/admin-auth";
import { getSettings } from "@/lib/settings";
import { emailConfigured, smsConfigured, whatsappConfigured } from "@/lib/notify";
import { mpesaConfigured, simulateEnabled } from "@/lib/payments/mpesa";
import { paystackConfigured } from "@/lib/payments/paystack";
import { depositFor } from "@/lib/deposit";
import { kes } from "@/lib/format";
import { prettyPhone } from "@/lib/phone";
import { PageTitle, Card } from "@/components/admin/ui";
import { ActionForm } from "@/components/ActionForm";
import { saveBookingRules, saveDeposit, saveGiftAndPrivacy, saveLinks, savePolicy, saveStaffAlerts } from "./actions";

const N = ({ name, label, value, hint }: { name: string; label: string; value: number; hint?: string }) => (
  <label className="field block"><span className="label">{label}</span><input name={name} inputMode="numeric" required defaultValue={value} className="input" />{hint && <span className="hint block">{hint}</span>}</label>
);

export default async function Settings() {
  await requireAdmin("settings");
  const s = await getSettings();
  const example = (guests: number, total: number) => depositFor(s.deposit, { guests, totalKes: total, alaCarte: false });
  const on = (ok: boolean, yes: string, no: string) => <li className="flex gap-2"><span className={ok ? "text-ok" : "text-warn"} aria-hidden="true">●</span><span>{ok ? yes : no}</span></li>;
  return (
    <div className="max-w-4xl space-y-6">
      <PageTitle title="Settings" sub="Deposit rules, booking limits, the cancellation policy and links. Owner only." />

      <Card title="Deposit rule">
        <ActionForm action={saveDeposit} submit="Save deposit rule">
          <fieldset><legend className="label">Work out the deposit as</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {([["PERCENT", "A percentage of the total"], ["PER_GUEST", "A fixed amount per guest"], ["FLAT", "A flat amount per booking"]] as const).map(([k, l]) => <label key={k} className="choice"><input type="radio" name="mode" value={k} defaultChecked={s.deposit.mode === k} /><span className="font-semibold">{l}</span></label>)}
            </div>
          </fieldset>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <N name="percent" label="Percentage (%)" value={s.deposit.percent} />
            <N name="perGuestKes" label="Per guest (KES)" value={s.deposit.perGuestKes} />
            <N name="flatKes" label="Flat per booking (KES)" value={s.deposit.flatKes} />
          </div>
          <div className="mt-4 grid gap-3 border-t border-line-light pt-4 sm:grid-cols-3">
            <N name="largeGroupFrom" label="Large group starts at (guests)" value={s.deposit.largeGroupFrom} />
            <N name="largeGroupFlatKes" label="Large group flat deposit (KES)" value={s.deposit.largeGroupFlatKes} hint="0 switches this off." />
            <N name="alaCartePerGuestKes" label="À la carte, per guest (KES)" value={s.deposit.alaCartePerGuestKes} hint="Used when there is no set-menu total. 0 means no deposit." />
          </div>
          <p className="hint">Right now: 4 guests on a KES 22,000 booking pay {kes(example(4, 22000).depositKes)}; 12 guests on KES 66,000 pay {kes(example(12, 66000).depositKes)}.</p>
        </ActionForm>
      </Card>

      <Card title="Booking rules">
        <ActionForm action={saveBookingRules} submit="Save">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <N name="holdMinutes" label="Hold while paying (min)" value={s.booking.holdMinutes} hint="Unpaid tables are released after this." />
            <N name="onlineMaxGuests" label="Largest online party" value={s.booking.onlineMaxGuests} hint="Bigger groups use the enquiry form." />
            <N name="minNoticeHours" label="Minimum notice (hours)" value={s.booking.minNoticeHours} />
            <N name="maxDaysAhead" label="Book up to (days ahead)" value={s.booking.maxDaysAhead} />
          </div>
        </ActionForm>
      </Card>

      <Card title="Cancellation and refund policy">
        <ActionForm action={savePolicy} submit="Save policy">
          <label className="field block"><span className="label">Policy shown to guests (one point per line)</span><textarea name="text" required defaultValue={s.policy.text} maxLength={3000} className="input !min-h-44" /></label>
          <div className="mt-3 max-w-xs"><N name="freeCancelHours" label="Full refund if cancelled at least (hours before)" value={s.policy.freeCancelHours} hint="Keep this in step with the wording above." /></div>
          <p className="hint">Current version: {s.policy.version}. Guests must tick to accept it before paying.</p>
        </ActionForm>
      </Card>

      <Card title="Links and opening hours">
        <ActionForm action={saveLinks} submit="Save">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field block"><span className="label">Digital menu link</span><input name="digitalMenuUrl" type="url" defaultValue={s.links.digitalMenuUrl} placeholder="https://" className="input" /></label>
            <label className="field block"><span className="label">Feedback link (in the thank-you message)</span><input name="feedbackUrl" type="url" defaultValue={s.links.feedbackUrl} placeholder="https://" className="input" /></label>
            <label className="field block"><span className="label">Instagram</span><input name="instagram" type="url" defaultValue={s.links.instagram} placeholder="https://instagram.com/…" className="input" /></label>
            <label className="field block"><span className="label">Facebook</span><input name="facebook" type="url" defaultValue={s.links.facebook} placeholder="https://facebook.com/…" className="input" /></label>
            <label className="field block"><span className="label">TikTok</span><input name="tiktok" type="url" defaultValue={s.links.tiktok} placeholder="https://tiktok.com/@…" className="input" /></label>
          </div>
          <label className="field mt-3 block"><span className="label">Opening hours in the footer (one line each)</span><textarea name="hours" defaultValue={s.hours.join("\n")} className="input" /></label>
          <p className="hint">Empty links are simply hidden on the site. The booking times themselves are set under Tables and times.</p>
        </ActionForm>
      </Card>

      <Card title="Staff alerts">
        <ActionForm action={saveStaffAlerts} submit="Save">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field block"><span className="label">Emails for new bookings and enquiries (one per line)</span><textarea name="alertEmails" defaultValue={s.staff.alertEmails.join("\n")} className="input" /></label>
            <label className="field block"><span className="label">Phones for SMS / WhatsApp alerts (one per line)</span><textarea name="alertPhones" defaultValue={s.staff.alertPhones.map(prettyPhone).join("\n")} className="input" /></label>
            <label className="field block"><span className="label">Events team email</span><input name="eventsEmail" type="email" defaultValue={s.staff.eventsEmail} className="input" /></label>
            <label className="field block"><span className="label">Events team WhatsApp</span><input name="eventsWhatsapp" defaultValue={s.staff.eventsWhatsapp ? prettyPhone(s.staff.eventsWhatsapp) : ""} className="input" /></label>
          </div>
        </ActionForm>
      </Card>

      <Card title="Gift cards and data retention">
        <ActionForm action={saveGiftAndPrivacy} submit="Save">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="field block lg:col-span-2"><span className="label">Preset amounts (KES, comma separated)</span><input name="presets" required defaultValue={s.giftCards.presets.join(", ")} className="input" /></label>
            <N name="minKes" label="Smallest (KES)" value={s.giftCards.minKes} />
            <N name="maxKes" label="Largest (KES)" value={s.giftCards.maxKes} />
            <N name="validMonths" label="Valid for (months)" value={s.giftCards.validMonths} hint="0 means cards never expire." />
            <N name="retentionMonths" label="Erase guest details after (months)" value={s.privacy.retentionMonths} hint="Kenya Data Protection Act: keep personal data only as long as needed. 0 keeps it indefinitely." />
          </div>
        </ActionForm>
      </Card>

      <Card title="Connections">
        <ul className="space-y-2 text-sm">
          {on(mpesaConfigured(), "M-Pesa Daraja (STK Push) is connected.", simulateEnabled() ? "M-Pesa is in TEST mode: payments are simulated and no money moves." : "M-Pesa Daraja is not connected.")}
          {on(paystackConfigured(), "Paystack (card and M-Pesa) is connected.", "Paystack is not connected, so guests are offered M-Pesa only.")}
          {on(emailConfigured(), "Email delivery is connected.", "Email is not connected: confirmations are logged, not sent.")}
          {on(smsConfigured(), "SMS is connected.", "SMS is not connected.")}
          {on(whatsappConfigured(), "WhatsApp is connected and used for guest messages.", "WhatsApp is not connected; text messages go by SMS.")}
        </ul>
        <p className="hint">These are set with secret keys on the server, not here. See docs/DEPLOY.md.</p>
      </Card>
    </div>
  );
}
