"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guarded, str, int, bool, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { getSettings, saveSetting } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { DIETARY } from "@/lib/site";

const done = () => {
  revalidatePath("/", "layout");
};

export async function saveMenuSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const cur = (await getSettings()).menu;
    const live = bool(fd, "live");
    const pricePerHeadKes = int(fd, "pricePerHeadKes", 0);
    if (live && pricePerHeadKes <= 0) throw new UserError("Set the price per guest before making the menu live.");
    if (live && (await prisma.menuDish.count({ where: { active: true } })) === 0) throw new UserError("Add at least one dish before making the menu live.");
    const next = { ...cur, live, title: str(fd, "title", 80) || "The Christmas Menu", intro: str(fd, "intro", 300), note: str(fd, "note", 400), pricePerHeadKes, sample: bool(fd, "sample") };
    await saveSetting("menu", next);
    await audit(u, "menu.settings", "Setting", "menu", { live, pricePerHeadKes });
    done();
    return live ? "Saved. The Christmas menu is LIVE on the site and in the booking flow." : "Saved. The Christmas menu is hidden from guests.";
  });
}

export async function saveCourse(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    const name = str(fd, "name", 60);
    if (!name) throw new UserError("Name the course.");
    const data = { name, sortOrder: int(fd, "sortOrder", 0, 999) };
    const row = id ? await prisma.menuCourse.update({ where: { id }, data }) : await prisma.menuCourse.create({ data });
    await audit(u, "menu.course", "MenuCourse", row.id, data);
    done();
  });
}

export async function deleteCourse(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    await prisma.menuCourse.delete({ where: { id } });
    await audit(u, "menu.course_delete", "MenuCourse", id);
    done();
    return "Course and its dishes removed.";
  });
}

export async function saveDish(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    const name = str(fd, "name", 100);
    if (!name) throw new UserError("Name the dish.");
    const tags = DIETARY.map((d) => d.key).filter((k) => fd.getAll("tags").includes(k));
    const data = { name, description: str(fd, "description", 300), tags, supplementKes: int(fd, "supplementKes", 0), sortOrder: int(fd, "sortOrder", 0, 999), active: bool(fd, "active") };
    const row = id ? await prisma.menuDish.update({ where: { id }, data }) : await prisma.menuDish.create({ data: { ...data, courseId: str(fd, "courseId") } });
    await audit(u, "menu.dish", "MenuDish", row.id, { name });
    done();
  });
}

export async function deleteDish(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    await prisma.menuDish.delete({ where: { id } });
    await audit(u, "menu.dish_delete", "MenuDish", id);
    done();
    return "Dish removed.";
  });
}

export async function saveAddOn(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    const name = str(fd, "name", 100);
    if (!name) throw new UserError("Name the add-on.");
    const kind = str(fd, "kind");
    const unit = str(fd, "unit");
    if (!["DRINKS", "CAKE", "EXTRA"].includes(kind) || !["PER_GUEST", "PER_ITEM"].includes(unit)) throw new UserError("Choose a type and how it is priced.");
    const data = { name, description: str(fd, "description", 300), kind: kind as never, unit: unit as never, priceKes: int(fd, "priceKes", 0), sortOrder: int(fd, "sortOrder", 0, 999), active: bool(fd, "active") };
    const row = id ? await prisma.addOn.update({ where: { id }, data }) : await prisma.addOn.create({ data });
    await audit(u, "menu.addon", "AddOn", row.id, { name });
    done();
  });
}

export async function deleteAddOn(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("content", async (u) => {
    const id = str(fd, "id");
    await prisma.addOn.delete({ where: { id } });
    await audit(u, "menu.addon_delete", "AddOn", id);
    done();
    return "Removed.";
  });
}
