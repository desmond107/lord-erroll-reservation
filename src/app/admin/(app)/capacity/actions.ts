"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guarded, str, int, bool, type ActionResult } from "@/lib/admin-action";
import { UserError } from "@/lib/errors";
import { isDateStr, isTimeStr, todayStr, toMinutes } from "@/lib/dates";
import { audit } from "@/lib/audit";

const done = () => revalidatePath("/", "layout");

export async function saveSection(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("capacity", async (u) => {
    const id = str(fd, "id");
    const name = str(fd, "name", 60);
    if (!name) throw new UserError("Name the section.");
    const photoUrl = str(fd, "photoUrl", 200) || null;
    if (photoUrl && !/^\/(images|media)\/[\w.-]+$/.test(photoUrl)) throw new UserError("Choose one of the listed photos.");
    const data = { name, blurb: str(fd, "blurb", 300), photoUrl, active: bool(fd, "active"), sortOrder: int(fd, "sortOrder", 0, 99) };
    if (id) await prisma.section.update({ where: { id }, data });
    else {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
      if (await prisma.section.findUnique({ where: { slug } })) throw new UserError("A section with that name already exists.");
      await prisma.section.create({ data: { ...data, slug } });
    }
    await audit(u, "capacity.section", "Section", id || name, data);
    done();
  });
}

export async function saveTable(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("capacity", async (u) => {
    const id = str(fd, "id");
    const name = str(fd, "name", 20);
    if (!name) throw new UserError("Name the table.");
    const data = { name, seats: int(fd, "seats", 1, 100), active: bool(fd, "active") };
    if (id) await prisma.diningTable.update({ where: { id }, data });
    else await prisma.diningTable.create({ data: { ...data, sectionId: str(fd, "sectionId"), sortOrder: await prisma.diningTable.count({ where: { sectionId: str(fd, "sectionId") } }) } });
    await audit(u, "capacity.table", "DiningTable", id || name, data);
    done();
  });
}

export async function deleteTable(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("capacity", async (u) => {
    const id = str(fd, "id");
    if (await prisma.booking.count({ where: { tableId: id } })) {
      await prisma.diningTable.update({ where: { id }, data: { active: false } });
      done();
      return "This table has bookings on record, so it was switched off instead of deleted.";
    }
    await prisma.diningTable.delete({ where: { id } });
    await audit(u, "capacity.table_delete", "DiningTable", id);
    done();
    return "Table removed.";
  });
}

export async function saveService(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("capacity", async (u) => {
    const id = str(fd, "id");
    const startTime = str(fd, "startTime");
    const endTime = str(fd, "endTime");
    if (!isTimeStr(startTime) || !isTimeStr(endTime) || toMinutes(endTime) < toMinutes(startTime)) throw new UserError("The last seating must be after the first.");
    const days = fd.getAll("days").map(Number).filter((n) => n >= 0 && n <= 6);
    const data = { name: str(fd, "name", 40) || "Service", startTime, endTime, slotMinutes: int(fd, "slotMinutes", 5, 240), days, maxCoversPerSlot: int(fd, "maxCoversPerSlot", 0, 1000), active: bool(fd, "active") };
    await prisma.service.update({ where: { id }, data });
    await audit(u, "capacity.service", "Service", id, data);
    done();
  });
}

export async function saveSpecialDate(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("capacity", async (u) => {
    const date = str(fd, "date");
    if (!isDateStr(date)) throw new UserError("Choose a date.");
    const kind = str(fd, "kind") === "BLACKOUT" ? "BLACKOUT" : "SPECIAL";
    const label = str(fd, "label", 60);
    if (!label) throw new UserError(kind === "BLACKOUT" ? "Say why you are closed, for example \"Private event\"." : "Name the date, for example \"Christmas Eve\".");
    const data = { kind: kind as "BLACKOUT" | "SPECIAL", label, note: str(fd, "note", 300), closedServices: kind === "BLACKOUT" ? [] : fd.getAll("closedServices").map(String), setMenuOnly: kind === "SPECIAL" && bool(fd, "setMenuOnly") };
    await prisma.specialDate.upsert({ where: { date }, create: { date, ...data }, update: data });
    await audit(u, "capacity.special_date", "SpecialDate", date, data);
    done();
    if (kind === "BLACKOUT" && date >= todayStr()) {
      const n = await prisma.booking.count({ where: { date, status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } } });
      if (n) return `Saved. Note: ${n} booking${n === 1 ? " is" : "s are"} already on this date. Existing bookings are not cancelled automatically; contact those guests.`;
    }
    return "Saved.";
  });
}

export async function deleteSpecialDate(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return guarded("capacity", async (u) => {
    const id = str(fd, "id");
    await prisma.specialDate.delete({ where: { id } });
    await audit(u, "capacity.special_date_delete", "SpecialDate", id);
    done();
    return "Removed.";
  });
}
