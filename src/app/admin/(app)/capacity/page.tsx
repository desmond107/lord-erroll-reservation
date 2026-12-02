import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { fmtDateLong, fmtTime, todayStr } from "@/lib/dates";
import { PageTitle, Card } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { deleteSpecialDate, deleteTable, saveSection, saveService, saveSpecialDate, saveTable } from "./actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function Capacity() {
  await requireAdmin("capacity");
  const [sections, services, specials, photos] = await Promise.all([
    prisma.section.findMany({ orderBy: { sortOrder: "asc" }, include: { tables: { orderBy: { sortOrder: "asc" } } } }),
    prisma.service.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.specialDate.findMany({ where: { date: { gte: todayStr() } }, orderBy: { date: "asc" } }),
    prisma.photo.findMany({ orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } }),
  ]);
  const total = sections.filter((s) => s.active).reduce((n, s) => n + s.tables.filter((t) => t.active).reduce((m, t) => m + t.seats, 0), 0);
  return (
    <div className="max-w-5xl">
      <PageTitle title="Tables and times" sub={`${total} seats can be booked per service. A booking holds its seats for the whole service.`} />

      <h2 className="mb-3 font-serif text-2xl text-emerald">Sections and tables</h2>
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        {sections.map((s) => {
          const seats = s.tables.filter((t) => t.active).reduce((n, t) => n + t.seats, 0);
          return (
            <Card key={s.id} title={`${s.name} · ${seats} seats`} actions={<StatusBadge status={s.active ? "CONFIRMED" : "EXPIRED"} label={s.active ? "Bookable" : "Off"} />}>
              <ul className="flex flex-wrap gap-2">
                {s.tables.map((t) => (
                  <li key={t.id}>
                    <details className="relative">
                      <summary className={`chip ${t.active ? "" : "opacity-40"}`}>{t.name} · {t.seats}</summary>
                      <div className="absolute z-10 mt-1 w-64 border border-line-light bg-white p-4 shadow-xl">
                        <ActionForm action={saveTable} submit="Save" buttonClass="btn btn-green btn-sm">
                          <input type="hidden" name="id" value={t.id} />
                          <div className="grid grid-cols-2 gap-2"><label className="field block"><span className="label">Table</span><input name="name" required defaultValue={t.name} className="input" /></label><label className="field block"><span className="label">Seats</span><input name="seats" type="number" min={1} max={100} required defaultValue={t.seats} className="input" /></label></div>
                          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={t.active} className="h-4 w-4 accent-[var(--emerald)]" />In use</label>
                        </ActionForm>
                        <ActionForm action={deleteTable} submit="Remove table" buttonClass="link-gold text-sm text-bad" confirm={`Remove table ${t.name}?`}><input type="hidden" name="id" value={t.id} /></ActionForm>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
              <details className="mt-4"><summary className="link-gold cursor-pointer text-sm">Add a table</summary>
                <ActionForm action={saveTable} submit="Add table" buttonClass="btn btn-green btn-sm" className="mt-3"><input type="hidden" name="sectionId" value={s.id} /><input type="hidden" name="active" value="true" /><div className="grid grid-cols-2 gap-3"><label className="field block"><span className="label">Table name</span><input name="name" required maxLength={20} className="input" placeholder="W8" /></label><label className="field block"><span className="label">Seats</span><input name="seats" type="number" min={1} max={100} required className="input" /></label></div></ActionForm>
              </details>
              <details className="mt-2"><summary className="link-gold cursor-pointer text-sm">Edit section</summary>
                <ActionForm action={saveSection} submit="Save section" buttonClass="btn btn-green btn-sm" className="mt-3">
                  <input type="hidden" name="id" value={s.id} />
                  <div className="grid gap-3 sm:grid-cols-[1fr_5rem]"><label className="field block"><span className="label">Name</span><input name="name" required defaultValue={s.name} className="input" /></label><label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={s.sortOrder} className="input" /></label></div>
                  <label className="field mt-3 block"><span className="label">Description shown to guests</span><textarea name="blurb" maxLength={300} defaultValue={s.blurb} className="input" /></label>
                  <label className="field mt-3 block"><span className="label">Photo</span><select name="photoUrl" defaultValue={s.photoUrl ?? ""} className="input"><option value="">No photo</option>{photos.map((p) => <option key={p.url} value={p.url}>{p.alt}</option>)}</select></label>
                  <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={s.active} className="h-4 w-4 accent-[var(--emerald)]" />Guests can book this section</label>
                </ActionForm>
              </details>
            </Card>
          );
        })}
        <Card title="Add a section">
          <ActionForm action={saveSection} submit="Add section" buttonClass="btn btn-green btn-sm"><input type="hidden" name="active" value="true" /><div className="grid gap-3 sm:grid-cols-[1fr_5rem]"><label className="field block"><span className="label">Name</span><input name="name" required maxLength={60} className="input" placeholder="Garden" /></label><label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={sections.length} className="input" /></label></div><label className="field mt-3 block"><span className="label">Description</span><input name="blurb" maxLength={300} className="input" /></label></ActionForm>
        </Card>
      </div>

      <h2 className="mb-3 font-serif text-2xl text-emerald">Services and time slots</h2>
      <div className="mb-8 grid gap-4 lg:grid-cols-3">
        {services.map((s) => (
          <Card key={s.id} title={s.name} actions={<StatusBadge status={s.active ? "CONFIRMED" : "EXPIRED"} label={s.active ? "On" : "Off"} />}>
            <p className="mb-3 text-sm text-ink-soft">{fmtTime(s.startTime)} to {fmtTime(s.endTime)}, every {s.slotMinutes} min</p>
            <ActionForm action={saveService} submit="Save" buttonClass="btn btn-green btn-sm">
              <input type="hidden" name="id" value={s.id} />
              <label className="field block"><span className="label">Name</span><input name="name" required defaultValue={s.name} className="input" /></label>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="field block"><span className="label">First seating</span><input name="startTime" type="time" required defaultValue={s.startTime} className="input" /></label>
                <label className="field block"><span className="label">Last seating</span><input name="endTime" type="time" required defaultValue={s.endTime} className="input" /></label>
                <label className="field block"><span className="label">Slot (min)</span><input name="slotMinutes" type="number" min={5} max={240} required defaultValue={s.slotMinutes} className="input" /></label>
                <label className="field block"><span className="label">Max covers / slot</span><input name="maxCoversPerSlot" type="number" min={0} required defaultValue={s.maxCoversPerSlot} className="input" /></label>
              </div>
              <p className="hint">Max covers per slot paces arrivals for the kitchen. 0 means no limit.</p>
              <fieldset className="mt-3"><legend className="label">Days</legend><div className="flex flex-wrap gap-1.5">{DAYS.map((d, i) => <label key={d} className="chip !min-h-9 !px-2.5 text-xs"><input type="checkbox" name="days" value={i} defaultChecked={s.days.includes(i)} />{d}</label>)}</div></fieldset>
              <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={s.active} className="h-4 w-4 accent-[var(--emerald)]" />Open for bookings</label>
            </ActionForm>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 font-serif text-2xl text-emerald">Blackout and special dates</h2>
      <Card className="mb-4">
        {specials.length === 0 ? <p className="text-sm text-ink-soft">No upcoming blackout or special dates.</p> : (
          <ul className="divide-y divide-line-light">
            {specials.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><strong>{fmtDateLong(d.date)}</strong> · {d.label} <StatusBadge status={d.kind === "BLACKOUT" ? "CANCELLED" : "PENDING"} label={d.kind === "BLACKOUT" ? "Closed" : "Special"} /><div className="text-sm text-ink-soft">{[d.note, d.closedServices.length ? `Closed: ${d.closedServices.join(", ")}` : "", d.setMenuOnly ? "Set menu only" : ""].filter(Boolean).join(" · ")}</div></div>
                <ActionForm action={deleteSpecialDate} submit="Remove" buttonClass="btn btn-outline btn-sm" className="[&>button]:mt-0" confirm={`Remove ${d.label}?`}><input type="hidden" name="id" value={d.id} /></ActionForm>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Add or change a date">
        <ActionForm action={saveSpecialDate} submit="Save date">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="field block"><span className="label">Date</span><input name="date" type="date" required min={todayStr()} className="input" /></label>
            <label className="field block"><span className="label">Type</span><select name="kind" className="input"><option value="SPECIAL">Special date (open)</option><option value="BLACKOUT">Blackout (closed all day)</option></select></label>
            <label className="field block"><span className="label">Name</span><input name="label" required maxLength={60} className="input" placeholder="Christmas Eve / Private event" /></label>
            <label className="field block sm:col-span-3"><span className="label">Note shown to guests</span><input name="note" maxLength={300} className="input" placeholder="On Christmas Day we serve the Christmas menu only." /></label>
          </div>
          <fieldset className="mt-3"><legend className="label">Special dates only: services closed that day</legend><div className="flex flex-wrap gap-2">{services.map((s) => <label key={s.key} className="chip"><input type="checkbox" name="closedServices" value={s.key} />{s.name}</label>)}</div></fieldset>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="setMenuOnly" className="h-4 w-4 accent-[var(--emerald)]" />Set menu only on this date (no à la carte bookings)</label>
          <p className="hint">Saving a date that already exists replaces it.</p>
        </ActionForm>
      </Card>
    </div>
  );
}
