export const kes = (n: number) => `KES ${Math.round(n).toLocaleString("en-KE")}`;
export const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] || "there";
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
