import "server-only";
import { prisma } from "./db";
import { UserError } from "./errors";
import type { Settings } from "./settings";

/** Prices are always worked out on the server from the live menu; the browser's sums are never trusted. */

export type GuestInput = { choices?: Record<string, string>; dietary?: string[]; allergies?: string };
export type MenuSnapshot = {
  title: string;
  pricePerHeadKes: number;
  guests: { label: string; choices: { course: string; dish: string; supplementKes: number }[]; dietary: string[]; allergies: string }[];
};
export type AddOnLine = { id: string; name: string; kind: string; unit: string; qty: number; unitKes: number; totalKes: number };
export type Priced = { menu: MenuSnapshot; addOns: AddOnLine[]; menuKes: number; supplementsKes: number; addOnsKes: number; totalKes: number };

export async function loadMenu() {
  return prisma.menuCourse.findMany({ orderBy: { sortOrder: "asc" }, include: { dishes: { where: { active: true }, orderBy: { sortOrder: "asc" } } } });
}

export async function priceBooking(
  input: { menuMode: "SET_MENU" | "PER_GUEST" | "A_LA_CARTE"; guests: number; guestDetails: GuestInput[]; addOns: { id: string; qty: number }[]; setMenuOnly?: boolean },
  settings: Settings,
): Promise<Priced> {
  const setMenu = input.menuMode !== "A_LA_CARTE";
  if (setMenu && !settings.menu.live) throw new UserError("The Christmas menu is not available at the moment. Please choose à la carte, or call us.", "menu_offline", 409);
  if (!setMenu && input.setMenuOnly) throw new UserError("On this date we are serving the set menu only. Please choose the set menu to continue.", "set_menu_only", 409);
  const courses = setMenu ? await loadMenu() : [];
  const guests: MenuSnapshot["guests"] = [];
  let supplementsKes = 0;
  for (let i = 0; i < input.guests; i++) {
    const g = input.guestDetails[i] ?? {};
    const choices: MenuSnapshot["guests"][number]["choices"] = [];
    if (input.menuMode === "PER_GUEST") {
      for (const c of courses) {
        if (!c.dishes.length) continue;
        const dish = c.dishes.find((d) => d.id === g.choices?.[c.id]);
        if (!dish) throw new UserError(`Please choose a ${c.name.toLowerCase()} for guest ${i + 1}. One of the dishes may have just changed.`, "choice_missing", 409);
        choices.push({ course: c.name, dish: dish.name, supplementKes: dish.supplementKes });
        supplementsKes += dish.supplementKes;
      }
    }
    guests.push({ label: `Guest ${i + 1}`, choices, dietary: (g.dietary ?? []).slice(0, 8).map((s) => String(s).slice(0, 30)), allergies: String(g.allergies ?? "").trim().slice(0, 200) });
  }
  const addOns: AddOnLine[] = [];
  if (input.addOns.length) {
    const rows = await prisma.addOn.findMany({ where: { id: { in: input.addOns.map((a) => a.id) }, active: true } });
    for (const a of input.addOns) {
      const row = rows.find((r) => r.id === a.id);
      if (!row) throw new UserError("One of the extras you chose is no longer available. Please review your extras.", "addon_gone", 409);
      const qty = Math.max(1, Math.min(200, Math.round(a.qty)));
      addOns.push({ id: row.id, name: row.name, kind: row.kind, unit: row.unit, qty, unitKes: row.priceKes, totalKes: qty * row.priceKes });
    }
  }
  const menuKes = setMenu ? settings.menu.pricePerHeadKes * input.guests : 0;
  const addOnsKes = addOns.reduce((n, a) => n + a.totalKes, 0);
  return { menu: { title: setMenu ? settings.menu.title : "À la carte", pricePerHeadKes: setMenu ? settings.menu.pricePerHeadKes : 0, guests }, addOns, menuKes, supplementsKes, addOnsKes, totalKes: menuKes + supplementsKes + addOnsKes };
}

export { depositFor } from "./deposit";
