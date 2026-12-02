"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="flex min-h-[70vh] items-center justify-center px-5 py-16 text-center">
      <div>
        <h1 className="display text-[2.2rem] text-emerald">Something went wrong on our side</h1>
        <p className="mx-auto mt-4 max-w-md text-ink-soft">Nothing has been charged. Please try again, or call us on <a className="link-gold" href="tel:+254721920820">+254 721 920820</a> and we will take your booking by phone.</p>
        <button type="button" className="btn btn-green mt-8" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
