/** Kenyan numbers to 2547XXXXXXXX / 2541XXXXXXXX; other international numbers keep their digits. */
export function normPhone(s: string): string {
  let d = String(s || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("00")) d = d.slice(2);
  if (/^0[17]\d{8}$/.test(d)) d = `254${d.slice(1)}`;
  if (/^[17]\d{8}$/.test(d)) d = `254${d}`;
  return d.replace(/\D/g, "");
}

/** A Kenyan mobile number that can receive an M-Pesa prompt. */
export const isKenyanMobile = (normalized: string) => /^254[17]\d{8}$/.test(normalized);

/** Any plausible international number (we also take bookings from visitors). */
export const isPhone = (normalized: string) => /^\d{9,15}$/.test(normalized);

/** "254721920820" → "+254 721 920 820" */
export function prettyPhone(p: string) {
  const d = normPhone(p);
  if (isKenyanMobile(d)) return `+254 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  return d ? `+${d}` : "";
}

export const maskPhone = (p: string) => (p.length < 6 ? "•••" : `+${p.slice(0, 4)}•• ••• ${p.slice(-3)}`);
export const maskEmail = (e: string) => (e.includes("@") ? `${e[0]}•••@${e.split("@")[1]}` : "•••");
