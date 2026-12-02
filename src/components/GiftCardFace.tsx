import { Crest } from "./brand";
import { kes } from "@/lib/format";

/** The branded gift card, as shown on the site, in the purchase preview and on the recipient's page. */
export function GiftCardFace({ amountKes, code, to, from, className = "" }: { amountKes: number; code?: string; to?: string; from?: string; className?: string }) {
  return (
    <div className={`on-dark bg-vignette gold-frame flex aspect-[1.6/1] w-full max-w-md flex-col justify-between p-6 shadow-2xl sm:p-7 ${className}`}>
      <div className="flex items-start justify-between">
        <Crest size={54} alt="The Lord Erroll crest" />
        <div className="text-right">
          <div className="eyebrow">Gift card</div>
          <div className="mt-1 font-serif text-[1.9rem] leading-none text-gold-light">{kes(amountKes)}</div>
        </div>
      </div>
      <div>
        {(to || from) && <div className="mb-2 text-sm text-on-dark/85">{to ? `For ${to}` : ""}{to && from ? " · " : ""}{from ? `from ${from}` : ""}</div>}
        <div className="font-serif text-[1.7rem] leading-none">The Lord Erroll</div>
        <div className="mt-2 flex items-end justify-between gap-3">
          <span className="font-mono text-[0.78rem] tracking-[0.1em] whitespace-nowrap text-on-dark sm:tracking-[0.16em]">{code ?? "LE-XXXX-XXXX-XXXX"}</span>
          <span className="hidden text-[0.55rem] font-semibold tracking-[0.3em] whitespace-nowrap text-gold uppercase sm:inline">Gourmet Restaurant</span>
        </div>
      </div>
    </div>
  );
}
