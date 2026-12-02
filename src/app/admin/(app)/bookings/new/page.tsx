import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { todayStr } from "@/lib/dates";
import { OCCASIONS } from "@/lib/site";
import { PageTitle, Card } from "@/components/admin/ui";
import { ActionForm } from "@/components/ActionForm";
import { SlotSelect } from "@/components/admin/SlotSelect";
import { staffBooking } from "../actions";

export default async function NewBooking() {
  await requireAdmin("bookings.manage");
  const [services, sections, settings] = await Promise.all([prisma.service.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }), prisma.section.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }), getSettings()]);
  return (
    <div className="max-w-3xl">
      <PageTitle title="New booking" sub="For bookings taken by phone, WhatsApp or in person. Capacity is checked when you save." actions={<Link href="/admin/bookings" className="btn btn-outline btn-sm">Back</Link>} />
      <Card>
        <ActionForm action={staffBooking} submit="Create booking">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field block"><span className="label">Guest name</span><input name="name" required maxLength={80} className="input" /></label>
            <label className="field block"><span className="label">Phone</span><input name="phone" type="tel" required className="input" placeholder="+254 712 345 678" /></label>
            <label className="field block"><span className="label">Email (optional)</span><input name="email" type="email" maxLength={160} className="input" /></label>
            <label className="field block"><span className="label">Occasion</span><select name="occasion" className="input" defaultValue="family">{OCCASIONS.map((o) => <option key={o.slug} value={o.slug}>{o.short}</option>)}</select></label>
            <label className="field block"><span className="label">Date</span><input name="date" type="date" required min={todayStr()} defaultValue={todayStr()} className="input" /></label>
            <div className="field"><label htmlFor="slot">Time</label><SlotSelect services={services} /></div>
            <label className="field block"><span className="label">Guests</span><input name="guests" type="number" min={1} max={500} required defaultValue={2} className="input" /></label>
            <label className="field block"><span className="label">Seating</span><select name="sectionPref" className="input" defaultValue="none"><option value="none">No preference (best fit)</option>{sections.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}</select></label>
            <label className="field block sm:col-span-2"><span className="label">Menu</span><select name="menuMode" className="input" defaultValue="A_LA_CARTE"><option value="A_LA_CARTE">À la carte</option>{settings.menu.live && <option value="SET_MENU">{settings.menu.title} for the whole party</option>}</select></label>
            <label className="field block sm:col-span-2"><span className="label">Requests and notes</span><textarea name="requests" maxLength={1000} className="input" /></label>
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm"><input type="checkbox" name="deposit" className="mt-0.5 h-5 w-5 accent-[var(--emerald)]" /><span><strong>Require the deposit.</strong> The booking is held for 24 hours and the guest is sent a link to pay by M-Pesa or card. Leave unticked to confirm the booking straight away with no deposit.</span></label>
        </ActionForm>
      </Card>
    </div>
  );
}
