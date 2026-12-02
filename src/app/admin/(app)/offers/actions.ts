"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guarded, str, int, bool, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { isDateStr } from "@/lib/dates";
import { savePhoto, deletePhotoFile } from "@/lib/uploads";
import { audit } from "@/lib/audit";

const AREAS = ["verandah", "garden", "dining", "bar", "food", "events"];

export async function saveOffer(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    const title = str(fd, "title", 100);
    const summary = str(fd, "summary", 400);
    if (!title || !summary) throw new UserError("Give the offer a title and a short description.");
    const validFrom = str(fd, "validFrom");
    const validTo = str(fd, "validTo");
    if ((validFrom && !isDateStr(validFrom)) || (validTo && !isDateStr(validTo))) throw new UserError("Check the dates.");
    if (validFrom && validTo && validFrom > validTo) throw new UserError("The offer ends before it starts.");
    const file = fd.get("image");
    let imageUrl = str(fd, "imageUrl", 200) || null;
    if (file instanceof File && file.size > 0) imageUrl = await savePhoto(file);
    if (imageUrl && !/^\/(images|media)\/[\w.-]+$/.test(imageUrl)) throw new UserError("Choose one of the listed photos, or upload a new one.");
    const data = { title, summary, priceLabel: str(fd, "priceLabel", 60), occasion: str(fd, "occasion", 40), imageUrl, validFrom: validFrom || null, validTo: validTo || null, active: bool(fd, "active"), sortOrder: int(fd, "sortOrder", 0, 999), sample: false };
    const row = id ? await prisma.offer.update({ where: { id }, data }) : await prisma.offer.create({ data });
    await audit(u, "offer.save", "Offer", row.id, { title, active: data.active });
    revalidatePath("/", "layout");
    return data.active ? "Saved. The offer is showing on the site." : "Saved. The offer is hidden.";
  });
}

export async function deleteOffer(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    if (await prisma.booking.count({ where: { offerId: id } })) {
      await prisma.offer.update({ where: { id }, data: { active: false } });
      revalidatePath("/", "layout");
      return "This offer has bookings, so it was hidden instead of deleted.";
    }
    await prisma.offer.delete({ where: { id } });
    await audit(u, "offer.delete", "Offer", id);
    revalidatePath("/", "layout");
    return "Offer deleted.";
  });
}

export async function uploadPhoto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const alt = str(fd, "alt", 160);
    const area = str(fd, "area");
    if (alt.length < 4) throw new UserError("Describe the photo in a few words. Screen readers read this aloud.");
    if (!AREAS.includes(area)) throw new UserError("Choose which part of the restaurant this shows.");
    const file = fd.get("file");
    if (!(file instanceof File)) throw new UserError("Choose a photo to upload.");
    const url = await savePhoto(file);
    const row = await prisma.photo.create({ data: { url, alt, area, inGallery: bool(fd, "inGallery"), sortOrder: await prisma.photo.count() } });
    await audit(u, "photo.upload", "Photo", row.id, { area });
    revalidatePath("/", "layout");
    return "Photo uploaded.";
  });
}

export async function savePhotoMeta(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async () => {
    const area = str(fd, "area");
    if (!AREAS.includes(area)) throw new UserError("Choose an area.");
    await prisma.photo.update({ where: { id: str(fd, "id") }, data: { alt: str(fd, "alt", 160), area, inGallery: bool(fd, "inGallery"), sortOrder: int(fd, "sortOrder", 0, 9999) } });
    revalidatePath("/", "layout");
  });
}

export async function deletePhoto(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    const p = await prisma.photo.delete({ where: { id } });
    const used = (await prisma.offer.count({ where: { imageUrl: p.url } })) + (await prisma.section.count({ where: { photoUrl: p.url } }));
    if (!used) await deletePhotoFile(p.url);
    await audit(u, "photo.delete", "Photo", id);
    revalidatePath("/", "layout");
    return "Photo removed from the gallery.";
  });
}
