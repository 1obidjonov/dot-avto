// Данные витрины v0 и общие форматтеры.

export type Car = {
  id: number; src: string; url: string; t: string; mk: string; md: string;
  y: number | null; km: number | null; p: number | null; pn: string | null;
  f: string | null; tr: string | null; e: number | null; pt: string | null;
  rg: string | null; ct: string | null; ph: string[]; pc?: number; d: string | null; tx: string; n: number;
  fd?: string | null;  // первое появление машины в любом канале
  also?: { src: string; url: string; p: number | null; d: string | null }[];  // та же машина в других каналах
};

/** «1 канал», «3 канала», «5 каналов». */
export const plural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
export type Data = { updated: string; sold7?: number; items: Car[] };

export const FUEL: Record<string, string> = {
  petrol: "бензин", gas_petrol: "бензин + газ", methane_petrol: "бензин + метан",
  diesel: "дизель", hybrid: "гибрид", electric: "электро",
};
export const TRANS: Record<string, string> = { automatic: "автомат", manual: "механика" };

const nf = new Intl.NumberFormat("ru-RU");
export const fmt = (n: number) => nf.format(Math.round(n));
export const fmtKm = (km: number | null) => (km == null ? null : `${fmt(km)} км`);

/** Возраст объявления в днях. */
export const ageDays = (iso: string | null) => (iso ? (Date.now() - new Date(iso).getTime()) / 864e5 : 999);

export function ago(iso: string | null): string {
  if (!iso) return "";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  return d === 1 ? "вчера" : `${d} дн. назад`;
}

export const OTHER_MODEL = "другая модель";

/** Рынок v1: медиана цен той же модели ±1 год. Нужно минимум 8 машин; «другая модель» не сравнивается. */
export function marketIndex(items: Car[]) {
  const by = new Map<string, number[]>();
  for (const c of items) if (c.p && c.y && c.md !== OTHER_MODEL) {
    const k = `${c.mk}|${c.md}|${c.y}`;
    (by.get(k) ?? by.set(k, []).get(k)!).push(c.p);
  }
  return (c: Car) => {
    if (!c.p || !c.y || c.md === OTHER_MODEL) return null;
    const ps = [-1, 0, 1].flatMap((dy) => by.get(`${c.mk}|${c.md}|${c.y! + dy}`) ?? []).sort((a, b) => a - b);
    if (ps.length < 8) return null;
    const med = ps[Math.floor(ps.length / 2)];
    return { median: med, diff: (c.p - med) / med, count: ps.length };
  };
}

export const SOURCE_LABEL = (src: string) => `t.me/${src}`;
