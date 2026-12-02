import "server-only";
import { prisma } from "./db";
import { todayStr } from "./dates";

/** Offers that are switched on and within their dates. */
export async function liveOffers() {
  const today = todayStr();
  const rows = await prisma.offer.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return rows.filter((o) => (!o.validFrom || o.validFrom <= today) && (!o.validTo || o.validTo >= today));
}

export async function galleryPhotos() {
  return prisma.photo.findMany({ where: { inGallery: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
}

export async function bookableAddOns() {
  return prisma.addOn.findMany({ where: { active: true }, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] });
}
