"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

type P = { id: string; url: string; alt: string; area: string };
const AREAS: [string, string][] = [["all", "All"], ["verandah", "Verandah"], ["garden", "Garden"], ["dining", "Dining rooms"], ["bar", "Highlander Bar"], ["food", "Food"], ["events", "Events"]];

/** Filterable photo grid with a keyboard-friendly lightbox (native <dialog>). */
export function Gallery({ photos }: { photos: P[] }) {
  const [area, setArea] = useState("all");
  const [open, setOpen] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const shown = area === "all" ? photos : photos.filter((p) => p.area === area);
  const areas = AREAS.filter(([k]) => k === "all" || photos.some((p) => p.area === k));

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);

  const step = (n: number) => setOpen((i) => (i === null ? i : (i + n + shown.length) % shown.length));
  const cur = open !== null ? shown[open] : null;

  return (
    <div className="mx-auto mt-10 max-w-6xl">
      <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Filter photos by area">
        {areas.map(([k, label]) => (
          <button key={k} type="button" className="chip" aria-pressed={area === k} onClick={() => setArea(k)}>{label}</button>
        ))}
      </div>
      <ul className="mt-8 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3">
        {shown.map((p, i) => (
          <li key={p.id} className={i % 7 === 0 ? "col-span-2 md:col-span-2" : ""}>
            <button type="button" onClick={() => setOpen(i)} className="zoom-img relative block aspect-[4/3] w-full overflow-hidden bg-cream" aria-label={`View photo: ${p.alt}`}>
              <Image src={p.url} alt={p.alt} fill loading="lazy" quality={60} sizes={i % 7 === 0 ? "(min-width:768px) 66vw, 100vw" : "(min-width:768px) 33vw, 50vw"} className="object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <dialog
        ref={dlg}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dlg.current && setOpen(null)}
        onKeyDown={(e) => (e.key === "ArrowRight" ? step(1) : e.key === "ArrowLeft" ? step(-1) : null)}
        className="m-auto max-h-[92vh] w-[min(96vw,1100px)] bg-transparent p-0 backdrop:bg-black/85"
        aria-label="Photo viewer"
      >
        {cur && (
          <figure className="relative">
            <div className="relative aspect-[3/2] w-full"><Image src={cur.url} alt={cur.alt} fill quality={75} sizes="96vw" className="object-contain" /></div>
            <figcaption className="mt-3 flex items-center justify-between gap-4 text-sm text-on-dark">
              <span>{cur.alt}</span>
              <span className="flex gap-2">
                <button type="button" className="btn btn-outline btn-sm on-dark !text-gold-light" onClick={() => step(-1)} aria-label="Previous photo">←</button>
                <button type="button" className="btn btn-outline btn-sm on-dark !text-gold-light" onClick={() => step(1)} aria-label="Next photo">→</button>
                <button type="button" className="btn btn-outline btn-sm on-dark !text-gold-light" onClick={() => setOpen(null)}>Close</button>
              </span>
            </figcaption>
          </figure>
        )}
      </dialog>
    </div>
  );
}
