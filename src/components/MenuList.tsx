import { dietaryLabel, dietaryMark } from "@/lib/site";
import { kes } from "@/lib/format";

type Course = { id: string; name: string; dishes: { id: string; name: string; description: string; tags: string[]; supplementKes: number }[] };

/** The Christmas menu, course by course, with dietary marks. Used on the menu page and in the booking flow. */
export function MenuList({ courses }: { courses: Course[] }) {
  return (
    <div className="space-y-7">
      {courses.filter((c) => c.dishes.length).map((c) => (
        <section key={c.id}>
          <h3 className="eyebrow">{c.name}</h3>
          <ul className="mt-3 space-y-3">
            {c.dishes.map((d) => (
              <li key={d.id}>
                <div className="font-serif text-[1.25rem] leading-snug">
                  {d.name} {d.tags.map((t) => <abbr key={t} title={dietaryLabel(t)} className="tag ml-1 no-underline">{dietaryMark(t)}</abbr>)}
                  {d.supplementKes > 0 && <span className="ml-2 font-sans text-xs text-ink-soft">+ {kes(d.supplementKes)}</span>}
                </div>
                {d.description && <div className="text-sm text-ink-soft">{d.description}</div>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs text-ink-soft">V vegetarian · VG vegan · GF gluten-free · DF dairy-free · N contains nuts · H halal</p>
    </div>
  );
}
