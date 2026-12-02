import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { can, ROLE_LABELS, type Permission } from "@/lib/roles";
import { prisma } from "@/lib/db";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata = { title: "Reservations desk", robots: { index: false, follow: false } };

const NAV: { href: string; label: string; p: Permission }[] = [
  { href: "/admin", label: "Today", p: "bookings.view" },
  { href: "/admin/bookings", label: "Bookings", p: "bookings.view" },
  { href: "/admin/floor", label: "Floor sheet", p: "bookings.view" },
  { href: "/admin/enquiries", label: "Event enquiries", p: "enquiries" },
  { href: "/admin/gift-cards", label: "Gift cards", p: "giftcards.redeem" },
  { href: "/admin/payments", label: "Payments", p: "payments.view" },
  { href: "/admin/menu", label: "Christmas menu", p: "content" },
  { href: "/admin/offers", label: "Offers", p: "content" },
  { href: "/admin/photos", label: "Photos", p: "content" },
  { href: "/admin/capacity", label: "Tables and times", p: "capacity" },
  { href: "/admin/reports", label: "Reports", p: "reports" },
  { href: "/admin/messages", label: "Messages sent", p: "reports" },
  { href: "/admin/settings", label: "Settings", p: "settings" },
  { href: "/admin/team", label: "Team", p: "team" },
  { href: "/admin/audit", label: "Audit log", p: "audit" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getAdmin();
  if (!user) redirect("/admin/login");
  const [newEnquiries, attention] = await Promise.all([
    can(user, "enquiries") ? prisma.enquiry.count({ where: { status: "NEW" } }) : 0,
    can(user, "payments.view") ? prisma.payment.count({ where: { attention: { not: null } } }) : 0,
  ]);
  const items = NAV.filter((n) => can(user, n.p)).map((n) => ({ href: n.href, label: n.label, badge: n.href === "/admin/enquiries" ? newEnquiries : n.href === "/admin/payments" ? attention : undefined }));
  return (
    <div className="min-h-screen bg-paper lg:flex">
      <AdminNav items={items} user={{ name: user.name, role: ROLE_LABELS[user.role] }} />
      <main id="main" className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}
