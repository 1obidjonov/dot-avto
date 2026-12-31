// Наценка. Значение живёт только в закрытой настройке IMPORT_MARKUP: репозиторий открыт, в код и данные сайта оно не попадает.
//   15                                                          — один процент на всё
//   {"default":15,"rules":[{"fuel":"ev","pct":10},{"brand":"BYD","min":20000,"pct":8,"fixed":300}]}
// Побеждает самое точное правило (марка важнее двигателя, двигатель важнее цены), при равенстве — последнее.
export type Rule = { brand?: string; fuel?: string; min?: number; max?: number; pct: number; fixed?: number };
export type Markup = { default: number; rules: Rule[] };

const pctOk = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;

export function parseMarkup(raw: string | undefined): Markup {
  const s = (raw ?? "").trim();
  if (!s) throw new Error("IMPORT_MARKUP не задана");
  const v = JSON.parse(s.replace(/%$/, ""));
  const m: Markup = typeof v === "number" ? { default: v, rules: [] } : { default: v?.default, rules: v?.rules ?? [] };
  // значение в текст ошибки не пишем: журнал сборки открыт
  if (!pctOk(m.default) || !Array.isArray(m.rules) || m.rules.some((r) => !pctOk(r.pct))) throw new Error("IMPORT_MARKUP: проценты должны быть числами от 0 до 100");
  return m;
}

export function carPrice(cost: number, c: { brand: string; fuel: string }, m: Markup, step = 100) {
  const weight = (r: Rule) => (r.brand ? 4 : 0) + (r.fuel ? 2 : 0) + (r.min != null || r.max != null ? 1 : 0);
  let best: Rule | undefined;
  for (const r of m.rules) {
    if (r.brand && r.brand.toLowerCase() !== c.brand.toLowerCase()) continue;
    if (r.fuel && r.fuel !== c.fuel) continue;
    if (r.min != null && cost < r.min) continue;
    if (r.max != null && cost >= r.max) continue;
    if (!best || weight(r) >= weight(best)) best = r;
  }
  const raw = cost * (1 + (best?.pct ?? m.default) / 100) + (best?.fixed ?? 0);
  return Math.ceil(Math.round(raw * 100) / 100 / step) * step;
}
