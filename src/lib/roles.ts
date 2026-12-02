import type { AdminRole } from "@prisma/client";

/**
 * Role permissions. Enforced on the server in every admin page, action and route
 * (requireAdmin / assertAdmin); the navigation just hides what a role can't open.
 */
export type Permission =
  | "bookings.view" // today, lists, calendar, floor sheet
  | "bookings.manage" // create, edit, reschedule, cancel, seat, no-show
  | "giftcards.redeem"
  | "enquiries"
  | "giftcards.manage"
  | "payments.view"
  | "payments.refund" // refunds, forfeits, manual payments
  | "content" // offers, Christmas menu, photos
  | "capacity" // sections, tables, services, special dates
  | "reports"
  | "settings" // deposit rules, policy, links
  | "team"
  | "audit";

const HOST: Permission[] = ["bookings.view", "bookings.manage", "giftcards.redeem"];
const MANAGER: Permission[] = [...HOST, "enquiries", "giftcards.manage", "payments.view", "payments.refund", "content", "capacity", "reports"];
const MATRIX: Record<AdminRole, Permission[]> = {
  HOST,
  MANAGER,
  OWNER: [...MANAGER, "settings", "team", "audit"],
};

export function can(user: { role: AdminRole } | null | undefined, p: Permission) {
  return !!user && MATRIX[user.role].includes(p);
}

export const ROLE_LABELS: Record<AdminRole, string> = { OWNER: "Owner", MANAGER: "Manager", HOST: "Host" };

export const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  OWNER: "Everything, including deposit rules, the cancellation policy, staff accounts and the audit log.",
  MANAGER: "Bookings, enquiries, quotes, refunds, gift cards, menu, offers, photos, capacity and reports.",
  HOST: "Today's bookings, the floor sheet, seating guests, phone bookings and redeeming gift cards.",
};

/** The first page a role lands on. */
export function homeFor(_role: AdminRole) {
  return "/admin";
}
