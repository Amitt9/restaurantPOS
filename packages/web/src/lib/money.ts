// lib/money.ts

export const fmt = (paise: number): string =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0 });

export const fmtFull = (paise: number): string =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const fmtDateTime = (iso: string): string =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const today = (): string => new Date().toISOString().slice(0, 10);

export const thisMonth = (): string => new Date().toISOString().slice(0, 7);

export const monthRange = (m: string): { from: string; to: string } => {
  const [y, mo] = m.split("-");
  const from = `${m}-01`;
  const to   = new Date(parseInt(y), parseInt(mo), 0).toISOString().slice(0, 10);
  return { from, to };
};
