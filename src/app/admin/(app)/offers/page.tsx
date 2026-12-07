import Image from "next/image";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { OCCASIONS } from "@/lib/site";
import { PageTitle, Card } from "@/components/admin/ui";
import { StatusBadge } from "@/components/brand";
import { ActionForm } from "@/components/ActionForm";
import { deleteOffer, saveOffer } from "./actions";

export default async function Offers() {
  await requireAdmin("content");
  const [offers, photos] = await Promise.all([prisma.offer.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], include: { _count: { select: { bookings: true } } } }), prisma.photo.findMany({ orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } })]);
  const form = (o?: (typeof offers)[number]) => (
    <ActionForm action={saveOffer} submit={o ? "Save offer" : "Add offer"}>
      {o && <input type="hidden" name="id" value={o.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="field block"><span className="label">Title</span><input name="title" required maxLength={100} defaultValue={o?.title} className="input" /></label>
        <label className="field block"><span className="label">Price line</span><input name="priceLabel" maxLength={60} defaultValue={o?.priceLabel} className="input" placeholder="KES 8,500 per guest" /></label>
        <label className="field block sm:col-span-2"><span className="label">Description</span><textarea name="summary" required maxLength={400} defaultValue={o?.summary} className="input" /></label>
        <label className="field block"><span className="label">Shows from (optional)</span><input name="validFrom" type="date" defaultValue={o?.validFrom ?? ""} className="input" /></label>
        <label className="field block"><span className="label">Shows until (optional)</span><input name="validTo" type="date" defaultValue={o?.validTo ?? ""} className="input" /></label>
        <label className="field block"><span className="label">&quot;Book this offer&quot; starts with</span><select name="occasion" defaultValue={o?.occasion ?? ""} className="input"><option value="">Guest chooses the occasion</option>{OCCASIONS.map((x) => <option key={x.slug} value={x.slug}>{x.short}</option>)}</select></label>
        <label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={o?.sortOrder ?? offers.length} className="input" /></label>
        <label className="field block"><span className="label">Photo</span><select name="imageUrl" defaultValue={o?.imageUrl ?? ""} className="input"><option value="">No photo</option>{photos.map((p) => <option key={p.url} value={p.url}>{p.alt}</option>)}{o?.imageUrl && !photos.some((p) => p.url === o.imageUrl) && <option value={o.imageUrl}>Current photo</option>}</select></label>
        <label className="field block"><span className="label">…or upload a new photo</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="input !py-2 text-sm" /></label>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={o?.active ?? true} className="h-4 w-4 accent-[var(--emerald)]" />Show on the site</label>
    </ActionForm>
  );
  return (
    <div className="max-w-4xl">
      <PageTitle title="Offers" sub="The festive offers on the landing page. Each has a 'Book this offer' button." />
      <div className="space-y-4">
        {offers.map((o) => (
          <Card key={o.id}>
            <details>
              <summary className="flex cursor-pointer items-center gap-4">
                {o.imageUrl ? <Image src={o.imageUrl} alt="" width={96} height={64} className="h-16 w-24 object-cover" /> : <div className="h-16 w-24 bg-cream" />}
                <span className="flex-1"><strong className="font-serif text-xl text-emerald">{o.title}</strong><span className="block text-sm text-ink-soft">{o.priceLabel} · {o._count.bookings} booking{o._count.bookings === 1 ? "" : "s"}</span></span>
                <span className="flex gap-2">{o.sample && <StatusBadge status="PENDING" label="Sample" />}<StatusBadge status={o.active ? "CONFIRMED" : "EXPIRED"} label={o.active ? "Showing" : "Hidden"} /></span>
              </summary>
              <div className="mt-5 border-t border-line-light pt-5">
                {o.sample && <p className="notice mb-4">This is sample content. Saving it marks it as confirmed by you.</p>}
                {form(o)}
                <ActionForm action={deleteOffer} submit="Delete offer" buttonClass="link-gold text-sm text-bad" confirm={`Delete "${o.title}"?`}><input type="hidden" name="id" value={o.id} /></ActionForm>
              </div>
            </details>
          </Card>
        ))}
        <Card title="Add an offer">{form()}</Card>
      </div>
    </div>
  );
}
