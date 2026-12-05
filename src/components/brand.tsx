import { HollyMark } from "./Festive";
import { FESTIVE } from "@/lib/site";
import Image from "next/image";
import Link from "next/link";

/** The Lord Erroll crest (shield, crown and two spoons), cut from the restaurant's logo. */
export function Crest({ size = 96, priority = false, className = "", alt = "The Lord Erroll crest" }: { size?: number; priority?: boolean; className?: string; alt?: string }) {
  return <Image src="/brand/crest.png" alt={alt} width={size} height={Math.round((size * 372) / 328)} priority={priority} className={className} sizes={`${size}px`} />;
}

/** The full logo: crest above "The Lord Erroll Gourmet Restaurant". For light backgrounds. */
export function LogoFull({ width = 180, priority = false, className = "" }: { width?: number; priority?: boolean; className?: string }) {
  return <Image src="/brand/logo-full.png" alt="The Lord Erroll Gourmet Restaurant" width={width} height={Math.round((width * 470) / 380)} priority={priority} className={className} sizes={`${width}px`} />;
}

/** Crest with the name set in the heading serif; works on light and dark surfaces. */
export function Lockup({ href = "/", size = 44, sub = "Gourmet Restaurant", priority = false }: { href?: string; size?: number; sub?: string; priority?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-3" aria-label="The Lord Erroll Gourmet Restaurant: home">
      <Crest size={size} priority={priority} alt="" />
      <span className="leading-none whitespace-nowrap">
        <span className="block font-serif text-[1.15rem] font-semibold tracking-wide sm:text-[1.35rem]">The Lord Erroll</span>
        <span className="eyebrow mt-1 block !text-[0.48rem] !tracking-[0.3em] sm:!text-[0.52rem]">{sub}</span>
      </span>
    </Link>
  );
}

export function GoldRule({ className = "" }: { className?: string }) {
  return (
    <div className={`rule-gold ${className}`} aria-hidden="true">
      <span />
    </div>
  );
}

export function SectionHead({ eyebrow, title, intro, className = "", id }: { eyebrow?: string; title: React.ReactNode; intro?: React.ReactNode; className?: string; id?: string }) {
  return (
    <div className={`mx-auto max-w-2xl text-center ${className}`}>
      {FESTIVE && <HollyMark className="mx-auto mb-4 h-7 w-16" />}
      {eyebrow && <div className="eyebrow mb-4">{eyebrow}</div>}
      <h2 id={id} className="display text-[2.2rem] sm:text-[2.9rem]">{title}</h2>
      <GoldRule className="mt-6" />
      {intro && <p className="mt-6 text-[1.02rem] leading-relaxed opacity-80">{intro}</p>}
    </div>
  );
}

const TONES: Record<string, string> = {
  CONFIRMED: "text-ok", PAID: "text-ok", ACTIVE: "text-ok", SEATED: "text-ok", COMPLETED: "text-ink-soft", DEPOSIT_PAID: "text-ok",
  PENDING_PAYMENT: "text-warn", PENDING: "text-warn", NEW: "text-crimson", CONTACTED: "text-warn", QUOTE_SENT: "text-warn", PARTIALLY_REFUNDED: "text-warn",
  CANCELLED: "text-bad", FAILED: "text-bad", NO_SHOW: "text-bad", EXPIRED: "text-ink-soft", REFUNDED: "text-ink-soft", REDEEMED: "text-ink-soft", VOID: "text-bad",
};
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <span className={`badge ${TONES[status] ?? "text-ink-soft"}`}>{label ?? status.replace(/_/g, " ").toLowerCase()}</span>;
}
