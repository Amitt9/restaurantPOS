export const fmt = (paise: number) =>
  "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0 });

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const today = () => new Date().toISOString().slice(0, 10);

export const monthStart = (m?: string) => {
  const [y, mo] = (m ?? new Date().toISOString().slice(0, 7)).split("-");
  return `${y}-${mo}-01`;
};

export const monthEnd = (m?: string) => {
  const [y, mo] = (m ?? new Date().toISOString().slice(0, 7)).split("-");
  return new Date(parseInt(y), parseInt(mo), 0).toISOString().slice(0, 10);
};
