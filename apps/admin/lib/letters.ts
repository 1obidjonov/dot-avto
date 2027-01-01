// Сообщения человеку в Telegram: новые машины по его поиску и снижение цены в избранном. Бот общий, отправляет dot ID.
import { type Lang, many, num, say } from "./say.ts";

export type Brief = { id: number; name: string; y: number | null; p: number | null; km: number | null; tr: string | null; place: string | null; diff: number | null; was?: number };
export type Letter = { text: string; rows: { text: string; url: string }[][]; preview?: string };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const TR: Record<string, string> = { automatic: "автомат", manual: "механика" };
const MAX = 5, ODD = -0.4; // дешевле на 40% и больше — скорее ошибка, выгодой не называем (см. ODD в lib/data)

const url = (site: string, L: Lang, id: number) => `${site}/car/${id}${L === "uz" ? "?l=uz" : ""}`;
/** «6 950 $, дешевле рынка на 8%». */
const price = (L: Lang, c: Brief) => [c.p ? `${num(c.p)}\u00a0$` : say(L, "цена не указана"),
  c.was && c.p ? say(L, "было {p} $", { p: num(c.was) }) : c.diff != null && c.diff <= -0.05 && c.diff > ODD ? say(L, "дешевле рынка на {n}%", { n: Math.round(-c.diff * 100) }) : ""].filter(Boolean).join(", ");
const facts = (L: Lang, c: Brief) => [c.km ? `${num(c.km)} ${say(L, "км")}` : "", c.tr ? say(L, TR[c.tr] ?? "") : "", c.place ? say(L, c.place) : ""].filter(Boolean).join(", ");
const title = (c: Brief) => esc([c.name, c.y].filter(Boolean).join(" "));

function body(L: Lang, site: string, head: string, cars: Brief[], all: { text: string; url: string }): Letter {
  if (cars.length === 1) {
    const c = cars[0];
    return { text: [head, "", `<b>${title(c)}</b>`, price(L, c), facts(L, c)].filter((x, i) => i < 2 || x).join("\n"), rows: [[{ text: say(L, "Посмотреть машину"), url: url(site, L, c.id) }], [all]], preview: url(site, L, c.id) };
  }
  const list = cars.slice(0, MAX).map((c) => [`<a href="${url(site, L, c.id)}"><b>${title(c)}</b></a>`, price(L, c), facts(L, c)].filter(Boolean).join("\n"));
  const more = cars.length - MAX;
  return { text: [head, ...list, ...(more > 0 ? [say(L, "И ещё {n}.", { n: more })] : [])].join("\n\n"), rows: [[all]] };
}

/** Новые машины по одному поиску. */
export const found = (L: Lang, site: string, name: string, q: string, cars: Brief[]) =>
  body(L, site, `${cars.length === 1 ? say(L, "Новая машина по поиску") : `${num(cars.length)} ${many(L, cars.length, "новая машина", "новые машины", "новых машин")} ${say(L, "по поиску")}`}\n<b>${esc(name)}</b>`, cars,
    { text: say(L, "Все по этому поиску"), url: `${site}/cars/?${q}` });
/** Подешевели машины из избранного. */
export const cheaper = (L: Lang, site: string, cars: Brief[]) =>
  body(L, site, say(L, cars.length === 1 ? "Машина из избранного подешевела" : "Машины из избранного подешевели"), cars, { text: say(L, "Открыть избранное"), url: `${site}/saved/` });
