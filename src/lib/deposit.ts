import { kes } from "./format";

/** Client-safe: the booking form shows the same figure the server will charge. */
export type DepositRule = { mode: "PERCENT" | "PER_GUEST" | "FLAT"; percent: number; perGuestKes: number; flatKes: number; largeGroupFrom: number; largeGroupFlatKes: number; alaCartePerGuestKes: number };

/** The deposit for a booking under the restaurant's current rule, with a line explaining it. */
export function depositFor(d: DepositRule, a: { guests: number; totalKes: number; alaCarte: boolean }): { depositKes: number; rule: string } {
  const round = (n: number) => Math.ceil(n / 10) * 10;
  let depositKes: number;
  let rule: string;
  if (d.largeGroupFlatKes > 0 && d.largeGroupFrom > 0 && a.guests >= d.largeGroupFrom) {
    depositKes = d.largeGroupFlatKes;
    rule = `Flat deposit of ${kes(d.largeGroupFlatKes)} for parties of ${d.largeGroupFrom} or more`;
  } else if (a.alaCarte) {
    depositKes = d.alaCartePerGuestKes * a.guests;
    rule = `${kes(d.alaCartePerGuestKes)} per guest for à la carte bookings`;
  } else if (d.mode === "PERCENT") {
    depositKes = round((a.totalKes * d.percent) / 100);
    rule = `${d.percent}% of the estimated total`;
  } else if (d.mode === "FLAT") {
    depositKes = d.flatKes;
    rule = `Flat deposit of ${kes(d.flatKes)} per booking`;
  } else {
    depositKes = d.perGuestKes * a.guests;
    rule = `${kes(d.perGuestKes)} per guest`;
  }
  // A deposit never exceeds what the booking is expected to cost.
  if (!a.alaCarte && a.totalKes > 0 && depositKes > a.totalKes) depositKes = a.totalKes;
  return { depositKes: Math.max(0, Math.round(depositKes)), rule };
}
