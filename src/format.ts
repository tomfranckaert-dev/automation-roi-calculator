export const eur = (n: number): string => `${n < 0 ? "−" : ""}€${Math.abs(Math.round(n)).toLocaleString("en-GB")}`;
export const pct = (n: number | null, digits = 0): string => (n === null ? "n/a" : `${(n * 100).toFixed(digits)}%`);
export const months = (n: number | null): string => (n === null ? "not reached" : `${n.toFixed(1)} months`);
