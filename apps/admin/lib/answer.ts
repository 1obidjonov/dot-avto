// Ответ бота на присланное объявление. Только слова: сами факты собирает check.ts.
import { siteName } from "@/lib/ext";
import { type Car, type Market, ageDays, carName, isSite, owed, rsKind, verdict } from "@/lib/data";
import { EMPTY, type F, toQuery } from "@/lib/filters";
import { type Worth, neat } from "@/lib/worth";
import type { Letter } from "./letters";
import { type Lang, many, num, say } from "./say";

export type Facts = {
  c: Car;                 // машина из объявления
  rate: number;
  dyed?: number | null;   // на сколько крашеная дешевле чистой, если эта крашеная
  m: Market; w: Worth | null;
  usual?: number | null;  // обычная цена, когда в объявлении не вся сумма
  twin?: Car | null;      // та же машина у нас: с другими каналами и прежними ценами
  same?: boolean;         // twin найден по самому посту, а не по приметам
  cheaper?: number;       // сколько таких же, не старше и с пробегом не больше, продают дешевле
  better?: F | null;      // они же в каталоге
  brief?: boolean;        // вопрос одной строкой, а не объявление
  kmUsual?: number | null;
  sold?: boolean;
};
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const TR: Record<string, string> = { automatic: "автомат", manual: "механика" };
/** Слова об окрасе, которые понятны сами по себе; остальное — обрывки фраз продавца. */
const PAINT = /^(крашен|есть пятна)/;
const uq = (L: Lang, site: string, path: string) => `${site}${path}${L === "uz" ? `${path.includes("?") ? "&" : "?"}l=uz` : ""}`;
const sum = (L: Lang, v: number, cur: string) => cur === "$" ? `${num(v)}\u00a0$` : v >= 1e6 ? `${(v / 1e6).toFixed(2).replace(/\.?0+$/, "").replace(".", ",")} ${say(L, "млн сум")}` : `${num(v)} ${say(L, "сум")}`;

/** Где ещё висит и как менялась цена. */
export function history(c: Car, twin: Car) {
  const posts = [{ src: twin.src, p: twin.p, d: twin.d }, ...(twin.also ?? [])].filter((x) => x.d).sort((a, b) => a.d!.localeCompare(b.d!));
  const src = new Set(posts.map((x) => x.src));
  src.delete(c.src);
  const now = c.p ?? twin.p, full = !rsKind(c) && !rsKind(twin), near = (p: number | null | undefined) => !!p && !!now && p > now * 0.6 && p < now * 1.6;
  // дешевле в другом канале — только среди свежих: в старых постах цену могли просто не обновить
  const less = full && now ? posts.filter((x) => src.has(x.src) && near(x.p) && x.p! < now * 0.99 && ageDays(x.d) < 14).sort((a, b) => a.p! - b.p!)[0] : undefined;
  const first = full && !less ? posts.find((x) => near(x.p)) : undefined;
  return { others: src.size, less, was: first && now && first.p! > now * 1.02 && first.p! - now >= 100 ? first.p! : null, days: Math.floor(ageDays(twin.fd ?? posts[0]?.d)) };
}

export function answer(L: Lang, site: string, a: Facts): { letter: Letter; verdict: string } {
  const { c, m, w } = a, s = (k: string, p?: Record<string, string | number>) => say(L, k, p), rs = rsKind(c);
  // обычная цена одна на весь ответ: с учётом года, пробега и коробки, а если таких машин мало — как на странице машины
  const base = rs || !c.p ? null : w?.sure ? { diff: c.p / w.mid - 1, usual: w.mid, n: w.n } : m ? { diff: m.diff, usual: m.median, n: m.count } : null, v = base && verdict(base.diff);
  const head = [`<b>${esc([c.mk && c.md === "другая модель" ? c.mk : carName(c), c.y].filter(Boolean).join(" "))}</b>`,
    [c.km ? `${num(c.km)} ${s("км")}` : "", c.tr ? s(TR[c.tr] ?? "") : "", c.ct ?? c.rg ? s((c.ct ?? c.rg)!) : ""].filter(Boolean).join(", ")].filter(Boolean).join("\n");
  const less = !!a.better && !!a.cheaper && v?.kind !== "odd" && v?.kind !== "low";
  const price: string[] = [], deal: string[] = [], where: string[] = [];
  if (a.sold) price.push(`<b>${s("Похоже, машина уже продана.")}</b>`);
  if (c.p) price.push(`<b>${s(rs === 1 ? "{p} $ — это первый взнос" : rs === 2 ? "{p} $ плюс остаток чужого кредита" : "Просят {p} $", { p: num(c.p) })}</b>`);
  else price.push(`<b>${s("Цена в объявлении не указана.")}</b>`);
  if (rs) {
    const o = owed(c, a.rate);
    price.push(s(rs === 2 ? "Машина куплена в кредит: кроме этой суммы покупатель выплачивает остаток." : "Это не вся цена: остальное платят частями."));
    price.push(o.m ? s(o.n ? "Осталось {n} мес. по {s}." : "Остаток долга {s}.", { n: o.n, s: sum(L, o.m, o.cur) }) : s("Сколько осталось, спросите у продавца."));
    if (o.all) price.push(s("Всего выйдет около {p} $.", { p: num(o.all) }));
    if (a.usual) price.push(s("Такая машина целиком обычно стоит {p} $.", { p: num(a.usual) }));
  } else if (v) {
    price.push(s(v.kind === "odd" ? "Слишком дёшево: на {n}% ниже рынка. Так бывает при опечатке, первом взносе или обмане. Не отправляйте предоплату, пока не увидите машину."
      : v.kind === "low" ? "Дешевле рынка на {n}%: обычно просят {p} $." : v.kind === "mid" ? "Цена в рынке: обычно просят {p} $." : "Дороже рынка на {n}%: обычно просят {p} $.", { n: v.n, p: num(base!.usual) }));
    if (v.kind !== "odd") price.push(s(c.km && w?.sure ? "Сравнили с похожими с учётом года и пробега: {n}." : "Сравнили с похожими: {n}.", { n: num(base!.n) }));
  }
  if (!rs && !c.p && w) price.push(s(c.km ? "С учётом пробега такие стоят {a}–{b} $." : "Такие стоят {a}–{b} $.", { a: num(w.lo), b: num(w.hi) }));
  if (!rs && !v && !w) price.push(c.y ? s("Похожих машин у нас мало, сравнить цену не с чем.") : s("Год не указан, а без него цену не сравнить. Напишите, например: {s}", { s: `${esc(carName(c))} 2022${c.p ? ` ${Math.round(c.p)}$` : ""}` }));

  const h = a.twin ? history(c, a.twin) : null;
  if (h && a.twin) {
    if (!a.same) where.push(s("Похоже, эта же машина уже есть у нас."));
    if (h.others) where.push(s("Та же машина ещё в {n} {u}.", { n: h.others, u: many(L, h.others, "канале", "каналах", "каналах") }));
    if (h.less) where.push(isSite(h.less.src) ? s("На {s} её продают за {p} $.", { s: siteName(h.less.src), p: num(h.less.p!) }) : s("В t.me/{s} её продают за {p} $.", { s: esc(h.less.src), p: num(h.less.p!) }));
    else if (h.was) where.push(s("Сначала просили {a} $, сейчас {b} $.", { a: num(neat(h.was)), b: num((c.p ?? a.twin.p)!) }));
  }
  if (!a.sold) {
    if (h && h.days >= 14 && h.days < 90) deal.push(s("Продаётся уже {n} {u}.", { n: h.days, u: many(L, h.days, "день", "дня", "дней") }));
    if (c.x?.torg && !rs) deal.push(s("Продавец сам пишет, что торг есть."));
    if (c.x?.paint && PAINT.test(c.x.paint)) deal.push(s("Кузов: {s}.", { s: esc(say(L, c.x.paint)) }));
    if (c.km && a.kmUsual && c.km > a.kmUsual * 1.3 && c.km - a.kmUsual > 15_000) deal.push(s("Пробег больше обычного: у таких около {n} км.", { n: num(Math.round(a.kmUsual / 1000) * 1000) }));
    if (a.dyed) deal.push(s("Крашеные такие дешевле чистых примерно на {n}%.", { n: Math.round(a.dyed * 100) }));
    if (a.twin?.kw && c.km) deal.push(s("В другом объявлении этой машины пробег {n} км. Спросите, почему.", { n: num(a.twin.kw[1]) }));
    if (less) deal.push(s(c.km ? "Дешевле есть ещё {n}: не старше и с пробегом не больше." : "Дешевле есть ещё {n}, не старше этой.", { n: a.cheaper! }));
  }
  const miss = [c.km == null && "пробег", !c.x?.paint && "окрас"].filter((x): x is string => !!x).map((x) => s(x));
  const list = (t: string, xs: string[]) => (xs.length ? `<b>${s(t)}</b>\n${xs.map((x) => `· ${x}`).join("\n")}` : "");
  const text = [head, price.join("\n"), list("Где ещё висит", where), list("На чём торговаться", deal),
    c.y && !a.sold && a.brief ? (c.km == null ? s("Напишите ещё пробег, посчитаю точнее.") : "") : c.y && !a.sold && miss.length ? s("В объявлении не сказано: {s}. Спросите до поездки.", { s: miss.join(", ") }) : ""].filter(Boolean).join("\n\n");

  const known = c.md !== "другая модель", q = { ...EMPTY, mk: c.mk, md: known ? c.md : "", yFrom: c.y ? String(c.y - 1) : "", yTo: c.y ? String(c.y + 1) : "" };
  const rows = [
    ...(a.twin ? [[{ text: s("Открыть на dot.avto"), url: uq(L, site, `/car/?id=${a.twin.id}`) }]] : []),
    [{ text: s(less ? "Такие же дешевле" : "Похожие машины"), url: uq(L, site, `/cars/?${toQuery(less ? a.better! : q)}`) }],
  ];
  return { letter: { text, rows }, verdict: rs ? "part" : v ? v.kind || "high" : "none" };
}
