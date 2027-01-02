// Главная: подборки из ленты. Чистые функции — без React, всё считается на устройстве из listings.json.
import { type Car, ODD, OTHER_MODEL, ageDays, fmt, isExt, isLow, isOwn, isRs, marketIndex } from "./data";
import { COLS, colFilter, colTest } from "./collections";
import { t } from "./i18n";
import { accountsOn } from "./account";
import { sorter } from "./filters";

type Mkt = ReturnType<typeof marketIndex>;
export type ModelStat = { mk: string; md: string; n: number; med: number; min: number };
export type Pick =
  | { kind: "rail"; key: string; title: string; sub?: string; href: string; cars: Car[] }
  | { kind: "models"; key: string; title: string; models: ModelStat[] }
  | { kind: "regions"; key: string; title: string; regions: { rg: string; n: number }[] }
  | { kind: "cols"; key: string; title: string; cols: ColStat[] }
  | { kind: "pulse"; key: string }
  | { kind: "banner"; key: string; id: BannerId };
export type ColStat = { key: string; title: string; n: number; med: number; top: [string, number][]; href: string };
export type BannerId = "market" | "check" | "save" | "one" | "account" | "sell";

export const BUDGETS: { label: string; from?: number; to?: number }[] = [
  { label: "до 5 000", to: 5000 }, { label: "5–10 тыс.", from: 5000, to: 10000 }, { label: "10–15 тыс.", from: 10000, to: 15000 },
  { label: "15–25 тыс.", from: 15000, to: 25000 }, { label: "от 25 000", from: 25000 },
];
export const budgetHref = (b: (typeof BUDGETS)[number]) =>
  "/cars/?" + new URLSearchParams({ ...(b.from ? { pFrom: String(b.from) } : {}), ...(b.to ? { pTo: String(b.to) } : {}) });
const inBudget = (c: Car, b: (typeof BUDGETS)[number]) => !!c.p && (!b.from || c.p >= b.from) && (!b.to || c.p < b.to);

const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const q = (o: Record<string, string | number>) => "/cars/?" + new URLSearchParams(Object.entries(o).map(([k, v]) => [k, String(v)]));

export function modelStats(items: Car[]): ModelStat[] {
  const m = new Map<string, { mk: string; md: string; p: number[] }>();
  for (const c of items) if (c.md && c.md !== OTHER_MODEL && !isRs(c)) {
    const k = `${c.mk}|${c.md}`;
    const e = m.get(k) ?? m.set(k, { mk: c.mk, md: c.md, p: [] }).get(k)!;
    if (c.p) e.p.push(c.p);
  }
  return [...m.values()].filter((e) => e.p.length >= 5).sort((a, b) => b.p.length - a.p.length)
    .map((e) => ({ mk: e.mk, md: e.md, n: e.p.length, med: median(e.p), min: Math.min(...e.p) }));
}

/** Подборки иномарок: сколько в продаже, обычная цена, главные марки. */
export function colStats(items: Car[]): ColStat[] {
  const live = items.filter((c) => !isRs(c));
  return COLS.map((col) => {
    const cars = live.filter(colTest(col));
    const by = new Map<string, number>();
    cars.forEach((c) => by.set(c.mk, (by.get(c.mk) ?? 0) + 1));
    const f = colFilter(col, items);
    return { key: col.key, title: t(col.title), n: cars.length, med: median(cars.map((c) => c.p).filter(Boolean) as number[]),
      top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 4), href: q(f.mk ? { mk: f.mk } : { xmk: f.xmk }) };
  }).filter((c) => c.n >= 4);
}

export function homeStats(items: Car[], market: Mkt) {
  const live = items.filter((c) => !isRs(c));
  return {
    total: items.length,
    day: items.filter((c) => ageDays(isExt(c.id) ? c.fd : c.d) <= 1).length,
    low: live.filter((c) => isLow(market(c)?.diff)).length,
    sources: new Set(items.filter((c) => !isOwn(c.id) && !isExt(c.id)).map((c) => c.src)).size,
    budgets: BUDGETS.map((b) => live.filter((c) => inBudget(c, b)).length),
  };
}

/** Лента подборок сверху вниз. Машина не повторяется в соседних подборках, пока есть из чего выбирать. */
export function buildPicks(items: Car[], market: Mkt, recentIds: number[], withAccount: boolean): Pick[] {
  // Цена ниже рынка больше чем на 40% — почти всегда ошибка в объявлении (аренда, взнос, опечатка): в подборки не берём.
  const pool = items.filter((c) => c.ph.length > 0 && !isRs(c) && (market(c)?.diff ?? 0) > ODD && !c.sm);
  const used = new Set<number>();
  const take = (cars: Car[], n = 12) => {
    const fresh = cars.filter((c) => !used.has(c.id));
    const out = (fresh.length >= 6 ? fresh : cars).slice(0, n);
    out.forEach((c) => used.add(c.id));
    return out;
  };
  const diff = (c: Car) => market(c)?.diff ?? 0;
  const deal = (c: Car) => isLow(diff(c));
  const week = (c: Car) => ageDays(c.d) <= 7;
  const month = (c: Car) => ageDays(c.d) <= 30;
  const out: Pick[] = [];
  const rail = (key: string, title: string, href: string, test: (c: Car) => boolean, sort = "new", sub?: string) => {
    const cars = take(pool.filter(test).sort(sorter(sort, market)));
    if (cars.length >= 4) out.push({ kind: "rail", key, title, sub, href, cars });
  };
  const colRail = (k: string) => {
    const c = COLS.find((x) => x.key === k)!, f = colFilter(c, items), ok = colTest(c);
    rail("c-" + k, t(c.title), q({ ...(f.mk ? { mk: f.mk } : { xmk: f.xmk }), sort: "deal" }), (x) => ok(x) && month(x), "deal", t(c.sub));
  };
  const banner = (id: BannerId) => out.push({ kind: "banner", key: "b-" + id, id });

  // своё: похожее на то, что смотрели (сами просмотренные — в «Избранном», не на главной)
  const byId = new Map(items.map((c) => [c.id, c]));
  const recent = recentIds.map((id) => byId.get(id)).filter((c): c is Car => !!c);
  if (recent.length) {
    const seen = new Set(recentIds);
    const mds = new Map<string, number>();
    recent.slice(0, 20).forEach((c) => { if (c.md && c.md !== OTHER_MODEL) mds.set(c.md, (mds.get(c.md) ?? 0) + 1); });
    const top = [...mds.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([md]) => md);
    if (top.length) rail("similar", t("Похоже на то, что вы смотрели"), q({ md: top[0], sort: "deal" }),
      (c) => top.includes(c.md) && !seen.has(c.id) && week(c), "deal", top.join(", "));
  }

  const models = modelStats(items);
  const day = pool.filter((c) => ageDays(c.d) <= 1).length;
  rail("fresh", t("Свежие"), q({ age: 1 }), () => true, "new", day ? t("за сутки — {n}", { n: day }) : undefined);
  banner("check");
  rail("video", t("С видео"), q({ vid: 1 }), (c) => !!c.rv && month(c), "new", t("продавец показывает машину и рассказывает о ней"));
  banner("market");
  rail("deals", t("Дешевле рынка"), q({ low: 1, sort: "deal" }), (c) => deal(c) && week(c), "deal", t("на 10% и больше ниже похожих"));
  rail("down", t("Подешевели"), q({ dn: 1 }), (c) => !!c.dn, "new", t("продавцы снизили цену за последний месяц"));
  out.push({ kind: "cols", key: "cols", title: t("Иномарки"), cols: colStats(items) });
  rail("clean", t("Чистая краска"), q({ pz: 1 }), (c) => !!c.pz && week(c), "new", t("без окрашенных деталей — со слов продавца"));
  out.push({ kind: "models", key: "models", title: t("Популярные модели"), models: models.slice(0, 12) });
  if (accountsOn) banner("sell");
  rail("nearnew", t("Почти новые"), q({ yFrom: 2023, kmTo: 30000 }), (c) => (c.y ?? 0) >= 2023 && c.km != null && c.km <= 30000 && week(c), "deal", t("2023 и новее, до 30 000 км"));
  out.push({ kind: "pulse", key: "pulse" });
  colRail("jp");
  banner("save");
  rail("auto", t("Автомат до 15 000 $"), q({ tr: "automatic", pTo: 15000 }), (c) => c.tr === "automatic" && !!c.p && c.p <= 15000 && week(c), "deal");
  for (const m of models.slice(0, 3)) {
    rail("m-" + m.md, m.md, q({ mk: m.mk, md: m.md, sort: "deal" }), (c) => c.mk === m.mk && c.md === m.md && week(c), "deal",
      t("{n} в продаже · обычно {p} $", { n: m.n, p: fmt(Math.round(m.med / 100) * 100) }));
  }
  colRail("cn");
  rail("electric", t("Электромобили"), q({ f: "electric" }), (c) => c.f === "electric" && week(c), "new");
  banner("one");
  colRail("de");
  rail("credit", t("В кредит"), q({ kr: 1 }), (c) => !!c.kr && month(c), "new");
  rail("swap", t("Обмен"), q({ ob: 1 }), (c) => !!c.ob && month(c), "new", t("продавец готов рассмотреть обмен"));
  rail("first", t("Первая машина: до 6 000 $"), q({ pTo: 6000, sort: "deal" }), (c) => !!c.p && c.p <= 6000 && week(c), "deal");
  if (withAccount) banner("account");
  for (const m of models.slice(3, 6)) {
    rail("m-" + m.md, m.md, q({ mk: m.mk, md: m.md, sort: "deal" }), (c) => c.mk === m.mk && c.md === m.md && week(c), "deal",
      t("{n} в продаже · обычно {p} $", { n: m.n, p: fmt(Math.round(m.med / 100) * 100) }));
  }
  colRail("kr");
  colRail("us");
  rail("hybrid", t("Гибриды"), q({ f: "hybrid" }), (c) => c.f === "hybrid" && week(c), "new");
  const rg = new Map<string, number>();
  items.forEach((c) => { if (c.rg) rg.set(c.rg, (rg.get(c.rg) ?? 0) + 1); });
  out.push({ kind: "regions", key: "regions", title: t("По регионам"), regions: [...rg.entries()].sort((a, b) => b[1] - a[1]).map(([r, n]) => ({ rg: r, n })) });
  return spread(out);
}

/** Блоки из серых плиток (иномарки, модели, пульс, регионы) не ставим подряд: между ними — лента с фото. */
const TILES = new Set<Pick["kind"]>(["cols", "models", "pulse", "regions"]);
function spread(a: Pick[]): Pick[] {
  for (let i = 1; i < a.length; i++) if (TILES.has(a[i].kind) && TILES.has(a[i - 1].kind)) {
    const j = a.findIndex((p, k) => k > i && p.kind === "rail");
    if (j > 0) a.splice(i, 0, a.splice(j, 1)[0]);
  }
  return a;
}

/** Машины бесконечной ленты: с фото и правдоподобной ценой, новые сверху, без тех, что уже показаны в подборках. */
export function endlessPool(items: Car[], market: Mkt, picks: Pick[]): Car[] {
  const used = new Set(picks.flatMap((p) => (p.kind === "rail" ? p.cars.map((c) => c.id) : [])));
  return items.filter((c) => c.ph.length > 0 && !used.has(c.id) && !isRs(c) && (market(c)?.diff ?? 0) > ODD && !c.sm).sort(sorter("new", market));
}

/** Ленты между блоками бесконечной ленты: модели, которых не было в подборках, и регионы — по очереди. */
export type EndlessRail = { title: string; region?: boolean; sub: string; href: string; cars: Car[] };
export function endlessRails(items: Car[], market: Mkt): EndlessRail[] {
  const pool = items.filter((c) => c.ph.length > 0 && !isRs(c) && (market(c)?.diff ?? 0) > ODD && !c.sm && ageDays(c.d) <= 30);
  const top = (test: (c: Car) => boolean, sort: string) => pool.filter(test).sort(sorter(sort, market)).slice(0, 12);
  const models: EndlessRail[] = modelStats(items).slice(6, 30).map((m) => ({
    title: m.md, sub: t("{n} в продаже · обычно {p} $", { n: m.n, p: fmt(Math.round(m.med / 100) * 100) }),
    href: q({ mk: m.mk, md: m.md, sort: "deal" }), cars: top((c) => c.mk === m.mk && c.md === m.md, "deal") }));
  const by = new Map<string, number>();
  items.forEach((c) => { if (c.rg) by.set(c.rg, (by.get(c.rg) ?? 0) + 1); });
  const regions: EndlessRail[] = [...by].sort((a, b) => b[1] - a[1]).map(([rg, n]) => ({
    title: rg, region: true, sub: `${fmt(n)} ${t("в продаже")}`, href: q({ rg }), cars: top((c) => c.rg === rg, "new") }));
  const out: EndlessRail[] = [];
  for (let i = 0; i < Math.max(models.length, regions.length); i++) { if (models[i]) out.push(models[i]); if (regions[i]) out.push(regions[i]); }
  return out.filter((r) => r.cars.length >= 6);
}

/** Цены в продаже: корзины по 2 000 $ до 50 000 $ — для гистограммы «пульса». */
export function priceBins(items: Car[], step = 2000, max = 50000) {
  const bins = Array.from({ length: max / step }, () => 0);
  for (const c of items) if (c.p && !isRs(c) && c.p < max) bins[Math.floor(c.p / step)]++;
  return bins;
}
