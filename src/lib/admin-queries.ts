import "server-only";
import type { Prisma } from "@prisma/client";
import { isDateStr } from "./dates";

export type BookingFilters = { from?: string; to?: string; section?: string; status?: string; occasion?: string; q?: string };

/** The WHERE clause behind the bookings list, calendar and CSV export. */
export function bookingWhere(f: BookingFilters): Prisma.BookingWhereInput {
  const and: Prisma.BookingWhereInput[] = [];
  if (isDateStr(f.from)) and.push({ date: { gte: f.from } });
  if (isDateStr(f.to)) and.push({ date: { lte: f.to } });
  if (f.section === "none") and.push({ sectionId: null });
  else if (f.section) and.push({ section: { slug: f.section } });
  if (f.status === "active") and.push({ status: { in: ["PENDING_PAYMENT", "CONFIRMED", "SEATED"] } });
  else if (f.status) and.push({ status: f.status as never });
  if (f.occasion) and.push({ occasion: f.occasion });
  const q = f.q?.trim();
  if (q) and.push({ OR: [{ ref: { contains: q.toUpperCase() } }, { name: { contains: q, mode: "insensitive" } }, { phone: { contains: q.replace(/\D/g, "") || "~" } }, { email: { contains: q, mode: "insensitive" } }] });
  return { AND: and };
}

export function csv(rows: (string | number | null | undefined)[][]) {
  // Values starting with = + - @ are prefixed so spreadsheets never run them as formulas.
  const cell = (v: string | number | null | undefined) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
