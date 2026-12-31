// Наценка: общий процент и правила. Хранится в базе (app_settings.markup), меняет владелец; в код и данные сайта не попадает.
// Побеждает самое точное правило (марка важнее двигателя, двигатель важнее цены), при равенстве — последнее.
export type Rule = { brand?: string; fuel?: string; min?: number; max?: number; pct: number; fixed?: number };
export type Markup = { default: number; rules: Rule[] };

const pctOk = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;

export function parseMarkup(raw: string | undefined): Markup {
  const s = (raw ?? "").trim();
  if (!s) throw new Error("Наценка не задана");
  const v = JSON.parse(s.replace(/%$/, ""));
  const m: Markup = typeof v === "number" ? { default: v, rules: [] } : { default: v?.default, rules: v?.rules ?? [] };
  if (!pctOk(m.default) || !Array.isArray(m.rules) || m.rules.some((r) => !pctOk(r.pct))) throw new Error("Наценка: проценты должны быть числами от 0 до 100");
  return m;
}

/** Правило, по которому считается цена машины; undefined — общая наценка. */
export function ruleFor(cost: number, c: { brand: string; fuel: string }, m: Markup) {
  const weight = (r: Rule) => (r.brand ? 4 : 0) + (r.fuel ? 2 : 0) + (r.min != null || r.max != null ? 1 : 0);
  let best: Rule | undefined;
  for (const r of m.rules) {
    if (r.brand && r.brand.toLowerCase() !== c.brand.toLowerCase()) continue;
    if (r.fuel && r.fuel !== c.fuel) continue;
    if (r.min != null && cost < r.min) continue;
    if (r.max != null && cost >= r.max) continue;
    if (!best || weight(r) >= weight(best)) best = r;
  }
  return best;
}
export function carPrice(cost: number, c: { brand: string; fuel: string }, m: Markup, step = 100) {
  const best = ruleFor(cost, c, m), raw = cost * (1 + (best?.pct ?? m.default) / 100) + (best?.fixed ?? 0);
  return Math.ceil(Math.round(raw * 100) / 100 / step) * step;
}
