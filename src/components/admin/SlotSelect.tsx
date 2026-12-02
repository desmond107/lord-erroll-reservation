import { fmtTime, slotTimes } from "@/lib/dates";

type Svc = { key: string; name: string; startTime: string; endTime: string; slotMinutes: number };

/** Time picker for staff forms: every seating time, grouped by service. Posts "serviceKey|HH:MM". */
export function SlotSelect({ services, value, id = "slot" }: { services: Svc[]; value?: string; id?: string }) {
  return (
    <select id={id} name="slot" defaultValue={value ?? ""} required className="input">
      <option value="" disabled>Choose…</option>
      {services.map((s) => (
        <optgroup key={s.key} label={s.name}>
          {slotTimes(s.startTime, s.endTime, s.slotMinutes).map((t) => <option key={t} value={`${s.key}|${t}`}>{fmtTime(t)}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
