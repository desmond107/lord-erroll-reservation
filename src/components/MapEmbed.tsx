"use client";

import { useState } from "react";
import { SITE } from "@/lib/site";

/** The map loads only when asked for, so it costs nothing on a slow connection. */
export function MapEmbed() {
  const [open, setOpen] = useState(false);
  if (open) {
    return <iframe title="Map showing The Lord Erroll, 89 Ruaka Road, Nairobi" className="mt-4 h-64 w-full border border-line-dark" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${encodeURIComponent(SITE.mapQuery)}&output=embed`} />;
  }
  return (
    <button type="button" onClick={() => setOpen(true)} className="mt-4 flex h-64 w-full flex-col items-center justify-center gap-3 border border-line-dark bg-black/20 text-center transition-colors hover:bg-black/30">
      <svg width="28" height="36" viewBox="0 0 28 36" fill="none" aria-hidden="true"><path d="M14 35S1 22 1 13a13 13 0 1 1 26 0c0 9-13 22-13 22Z" stroke="#c9a24b" strokeWidth="1.5" /><circle cx="14" cy="13" r="4.5" stroke="#c9a24b" strokeWidth="1.5" /></svg>
      <span className="font-serif text-xl">{SITE.address}</span>
      <span className="text-[0.7rem] font-bold tracking-[0.18em] text-gold-light uppercase">Show the map</span>
    </button>
  );
}
