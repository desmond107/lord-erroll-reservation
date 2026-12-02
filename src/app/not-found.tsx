import Link from "next/link";
import { Crest } from "@/components/brand";

export default function NotFound() {
  return (
    <main id="main" className="on-dark bg-vignette flex min-h-svh items-center justify-center px-5 py-16 text-center">
      <div>
        <Crest size={80} className="mx-auto" />
        <h1 className="display mt-6 text-[2.4rem]">We could not find that page</h1>
        <p className="mx-auto mt-4 max-w-md text-on-dark/85">The link may be incomplete or out of date. If you were looking for a booking, you can find it with your reference and phone number.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className="btn btn-gold">Back to the restaurant</Link>
          <Link href="/find" className="btn btn-outline">Find my booking</Link>
        </div>
      </div>
    </main>
  );
}
