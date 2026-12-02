import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { DIETARY } from "@/lib/site";
import { PageTitle, Card } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { deleteAddOn, deleteCourse, deleteDish, saveAddOn, saveCourse, saveDish, saveMenuSettings } from "./actions";

type Dish = { id: string; name: string; description: string; tags: string[]; supplementKes: number; sortOrder: number; active: boolean };

function DishForm({ d, courseId }: { d?: Dish; courseId: string }) {
  return (
    <ActionForm action={saveDish} submit={d ? "Save dish" : "Add dish"} buttonClass="btn btn-green btn-sm">
      {d ? <input type="hidden" name="id" value={d.id} /> : <input type="hidden" name="courseId" value={courseId} />}
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_5rem]">
        <label className="field block"><span className="label">Dish</span><input name="name" required maxLength={100} defaultValue={d?.name} className="input" /></label>
        <label className="field block"><span className="label">Supplement KES</span><input name="supplementKes" inputMode="numeric" defaultValue={d?.supplementKes ?? 0} className="input" /></label>
        <label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={d?.sortOrder ?? 0} className="input" /></label>
      </div>
      <label className="field mt-3 block"><span className="label">Description</span><input name="description" maxLength={300} defaultValue={d?.description} className="input" /></label>
      <fieldset className="mt-3"><legend className="label">Dietary tags</legend><div className="flex flex-wrap gap-2">{DIETARY.map((t) => <label key={t.key} className="chip"><input type="checkbox" name="tags" value={t.key} defaultChecked={d?.tags.includes(t.key)} />{t.label}</label>)}</div></fieldset>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={d?.active ?? true} className="h-4 w-4 accent-[var(--emerald)]" />Available</label>
    </ActionForm>
  );
}

export default async function MenuAdmin() {
  await requireAdmin("content");
  const [{ menu }, courses, addOns] = await Promise.all([getSettings(), prisma.menuCourse.findMany({ orderBy: { sortOrder: "asc" }, include: { dishes: { orderBy: { sortOrder: "asc" } } } }), prisma.addOn.findMany({ orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] })]);
  return (
    <div className="max-w-4xl">
      <PageTitle title="Christmas menu" sub={<span className="flex items-center gap-2">Status: <StatusBadge status={menu.live ? "CONFIRMED" : "EXPIRED"} label={menu.live ? "Christmas menu live" : "Not live"} />{menu.sample && <StatusBadge status="PENDING" label="Sample content" />}</span>} actions={<Link href="/christmas-menu" target="_blank" className="btn btn-outline btn-sm">View on the site</Link>} />
      <Card title="Menu settings" className="mb-6">
        <ActionForm action={saveMenuSettings} submit="Save">
          <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <label className="field block"><span className="label">Title</span><input name="title" required maxLength={80} defaultValue={menu.title} className="input" /></label>
            <label className="field block"><span className="label">Price per guest (KES)</span><input name="pricePerHeadKes" inputMode="numeric" required defaultValue={menu.pricePerHeadKes} className="input" /></label>
          </div>
          <label className="field mt-3 block"><span className="label">Introduction</span><input name="intro" maxLength={300} defaultValue={menu.intro} className="input" /></label>
          <label className="field mt-3 block"><span className="label">Footnote (allergens, changes)</span><input name="note" maxLength={400} defaultValue={menu.note} className="input" /></label>
          <label className="mt-4 flex items-start gap-3"><input type="checkbox" name="live" defaultChecked={menu.live} className="mt-0.5 h-5 w-5 accent-[var(--emerald)]" /><span><strong>Christmas menu live.</strong> <span className="text-sm text-ink-soft">When ticked, guests see the menu on the site and can choose it when booking. Untick to take it down; bookings then offer à la carte only.</span></span></label>
          <label className="mt-3 flex items-start gap-3"><input type="checkbox" name="sample" defaultChecked={menu.sample} className="mt-0.5 h-5 w-5 accent-[var(--emerald)]" /><span><strong>This is still sample content.</strong> <span className="text-sm text-ink-soft">Untick once the kitchen has confirmed the dishes and the price. It clears the reminder on the Today page.</span></span></label>
        </ActionForm>
      </Card>

      {courses.map((c) => (
        <Card key={c.id} title={c.name} className="mb-6" actions={<ActionForm action={deleteCourse} submit="Delete course" buttonClass="link-gold text-sm text-bad" className="[&>button]:mt-0" confirm={`Delete "${c.name}" and all its dishes?`}><input type="hidden" name="id" value={c.id} /></ActionForm>}>
          <details className="mb-3">
            <summary className="link-gold cursor-pointer text-sm">Rename or reorder this course</summary>
            <ActionForm action={saveCourse} submit="Save course" buttonClass="btn btn-outline btn-sm" className="mt-3"><input type="hidden" name="id" value={c.id} /><div className="grid gap-3 sm:grid-cols-[1fr_6rem]"><label className="field block"><span className="label">Course</span><input name="name" required defaultValue={c.name} className="input" /></label><label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={c.sortOrder} className="input" /></label></div></ActionForm>
          </details>
          <ul className="divide-y divide-line-light border-y border-line-light">
            {c.dishes.map((d) => (
              <li key={d.id}>
                <details>
                  <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 py-3"><span><strong className={d.active ? "" : "text-ink-soft line-through"}>{d.name}</strong> {d.tags.map((t) => <span key={t} className="tag ml-1">{DIETARY.find((x) => x.key === t)?.mark}</span>)}<span className="block text-sm text-ink-soft">{d.description}</span></span><span className="text-sm text-ink-soft">{d.supplementKes ? `+ KES ${d.supplementKes.toLocaleString()}` : ""}{d.active ? "" : " · off"}</span></summary>
                  <div className="bg-paper p-4"><DishForm d={d} courseId={c.id} /><ActionForm action={deleteDish} submit="Delete dish" buttonClass="link-gold text-sm text-bad" confirm={`Delete "${d.name}"?`}><input type="hidden" name="id" value={d.id} /></ActionForm></div>
                </details>
              </li>
            ))}
          </ul>
          <details className="mt-3"><summary className="link-gold cursor-pointer text-sm">Add a dish to {c.name.toLowerCase()}</summary><div className="mt-3 bg-paper p-4"><DishForm courseId={c.id} /></div></details>
        </Card>
      ))}
      <Card title="Add a course" className="mb-6">
        <ActionForm action={saveCourse} submit="Add course" buttonClass="btn btn-green btn-sm"><div className="grid gap-3 sm:grid-cols-[1fr_6rem]"><label className="field block"><span className="label">Course</span><input name="name" required maxLength={60} className="input" placeholder="Cheese course" /></label><label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={courses.length} className="input" /></label></div></ActionForm>
      </Card>

      <Card title="Drinks packages, cakes and extras">
        <ul className="divide-y divide-line-light border-y border-line-light">
          {[...addOns, null].map((a) => (
            <li key={a?.id ?? "new"}>
              <details>
                <summary className="flex cursor-pointer items-baseline justify-between gap-2 py-3">{a ? <><span><strong className={a.active ? "" : "text-ink-soft line-through"}>{a.name}</strong><span className="block text-sm text-ink-soft">{a.description}</span></span><span className="text-sm whitespace-nowrap">KES {a.priceKes.toLocaleString()} {a.unit === "PER_GUEST" ? "pp" : "each"}</span></> : <span className="link-gold text-sm">Add an extra</span>}</summary>
                <div className="bg-paper p-4">
                  <ActionForm action={saveAddOn} submit={a ? "Save" : "Add"} buttonClass="btn btn-green btn-sm">
                    {a && <input type="hidden" name="id" value={a.id} />}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="field block sm:col-span-2"><span className="label">Name</span><input name="name" required maxLength={100} defaultValue={a?.name} className="input" /></label>
                      <label className="field block sm:col-span-2"><span className="label">Description</span><input name="description" maxLength={300} defaultValue={a?.description} className="input" /></label>
                      <label className="field block"><span className="label">Type</span><select name="kind" defaultValue={a?.kind ?? "EXTRA"} className="input"><option value="DRINKS">Drinks</option><option value="CAKE">Cake</option><option value="EXTRA">Extra</option></select></label>
                      <label className="field block"><span className="label">Priced</span><select name="unit" defaultValue={a?.unit ?? "PER_ITEM"} className="input"><option value="PER_ITEM">Each</option><option value="PER_GUEST">Per guest</option></select></label>
                      <label className="field block"><span className="label">Price (KES)</span><input name="priceKes" inputMode="numeric" required defaultValue={a?.priceKes} className="input" /></label>
                      <label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={a?.sortOrder ?? addOns.length} className="input" /></label>
                    </div>
                    <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={a?.active ?? true} className="h-4 w-4 accent-[var(--emerald)]" />Available to book</label>
                  </ActionForm>
                  {a && <ActionForm action={deleteAddOn} submit="Delete" buttonClass="link-gold text-sm text-bad" confirm={`Delete "${a.name}"?`}><input type="hidden" name="id" value={a.id} /></ActionForm>}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
