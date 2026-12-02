import Image from "next/image";
import { requireAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { PageTitle, Card } from "@/components/admin/ui";
import { ActionForm } from "@/components/ActionForm";
import { deletePhoto, savePhotoMeta, uploadPhoto } from "../offers/actions";

const AREAS: [string, string][] = [["verandah", "Verandah"], ["garden", "Garden"], ["dining", "Dining rooms"], ["bar", "Highlander Bar"], ["food", "Food"], ["events", "Events"]];

export default async function Photos() {
  await requireAdmin("content");
  const photos = await prisma.photo.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="max-w-5xl">
      <PageTitle title="Photos" sub="The gallery on the landing page. Uploaded photos can also be used on offers and seating areas." />
      <Card title="Upload a photo" className="mb-6">
        <ActionForm action={uploadPhoto} submit="Upload">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field block"><span className="label">Photo (JPG, PNG or WebP, up to 15 MB)</span><input name="file" type="file" required accept="image/jpeg,image/png,image/webp" className="input !py-2 text-sm" /></label>
            <label className="field block"><span className="label">Shows</span><select name="area" className="input" defaultValue="food">{AREAS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="field block sm:col-span-2"><span className="label">Describe the photo (for guests using screen readers)</span><input name="alt" required minLength={4} maxLength={160} className="input" placeholder="Roast turkey carved at the table" /></label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="inGallery" defaultChecked className="h-4 w-4 accent-[var(--emerald)]" />Show in the gallery</label>
          <p className="hint">Photos are resized for phones automatically, and location data is removed.</p>
        </ActionForm>
      </Card>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((p) => (
          <li key={p.id} className="border border-line-light bg-white">
            <div className="relative aspect-[4/3]"><Image src={p.url} alt={p.alt} fill sizes="(min-width:1024px) 320px, 50vw" quality={60} className={`object-cover ${p.inGallery ? "" : "opacity-40"}`} /></div>
            <div className="p-4">
              <ActionForm action={savePhotoMeta} submit="Save" buttonClass="btn btn-outline btn-sm">
                <input type="hidden" name="id" value={p.id} />
                <label className="field block"><span className="label">Description</span><input name="alt" defaultValue={p.alt} maxLength={160} className="input" /></label>
                <div className="mt-3 grid grid-cols-[1fr_5rem] gap-3">
                  <label className="field block"><span className="label">Shows</span><select name="area" defaultValue={p.area} className="input">{AREAS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                  <label className="field block"><span className="label">Order</span><input name="sortOrder" inputMode="numeric" defaultValue={p.sortOrder} className="input" /></label>
                </div>
                <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="inGallery" defaultChecked={p.inGallery} className="h-4 w-4 accent-[var(--emerald)]" />In the gallery</label>
              </ActionForm>
              <ActionForm action={deletePhoto} submit="Delete" buttonClass="link-gold text-sm text-bad" confirm="Delete this photo?"><input type="hidden" name="id" value={p.id} /></ActionForm>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
