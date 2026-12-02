"use client";

/** The booking progress bar: a thin gold track on phones, named steps on wider screens. */
export function Stepper({ steps, current, onJump, done = false }: { steps: string[]; current: number; onJump?: (i: number) => void; done?: boolean }) {
  const pct = done ? 100 : Math.round((current / (steps.length - 1)) * 100);
  return (
    <nav aria-label="Booking progress">
      <div className="flex items-baseline justify-between text-xs">
        <span className="eyebrow">Step {Math.min(current + 1, steps.length)} of {steps.length}</span>
        <span className="font-semibold text-emerald sm:hidden">{steps[current]}</span>
      </div>
      <div className="mt-3 h-1 bg-line-light" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`Booking ${pct}% complete`}>
        <div className="h-full bg-gradient-to-r from-emerald to-gold transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
      </div>
      <ol className="mt-3 hidden grid-cols-7 gap-1 text-center sm:grid">
        {steps.map((label, i) => {
          const past = i < current || done;
          const now = i === current && !done;
          return (
            <li key={label} aria-current={now ? "step" : undefined}>
              {past && onJump ? (
                <button type="button" onClick={() => onJump(i)} className="text-[0.66rem] font-semibold tracking-wide text-emerald uppercase underline decoration-gold underline-offset-4">{label}</button>
              ) : (
                <span className={`text-[0.66rem] font-semibold tracking-wide uppercase ${now || past ? "text-emerald" : "text-ink-soft/70"}`}>{label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
