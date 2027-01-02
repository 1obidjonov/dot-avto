"use client";
// Два месяца площадки в точках: новые машины, посетители, просмотры и звонки. Одна картинка, меняется вопрос.
import { useState } from "react";
import { n, pl } from "../../lib/labels";

const R = 12, NEAR = 30;
type Lens = { k: string; l: string; v: number[]; /** нижняя, тёмная часть столбца */ v2?: number[]; one: [string, string, string]; say: (sum: number) => string };
export function Pulse({ days, total, tg, ext, hits }: { days: string[]; total: number; tg: number[]; ext: number[]; hits: { day: number[]; car: number[]; call: number[]; new: number[] } }) {
  const [k, setK] = useState("cars"), last = days.length - 1, sum = (a: number[]) => a.slice(-NEAR).reduce((x, y) => x + y, 0), today = tg[last] + ext[last];
  const all: Lens[] = [
    { k: "cars", l: "Новые машины", v: tg.map((x, i) => x + ext[i]), v2: tg, one: ["машина", "машины", "машин"], say: () => "" },
    { k: "day", l: "Посетители", v: hits.day, one: ["устройство", "устройства", "устройств"], say: (s) => `Сегодня, за ${NEAR} дней в сумме ${n(s)}. Впервые сегодня: ${n(hits.new[last])}` },
    { k: "car", l: "Открыли машину", v: hits.car, one: ["просмотр", "просмотра", "просмотров"], say: (s) => `Сегодня, за ${NEAR} дней ${n(s)}` },
    { k: "call", l: "Звонки и переходы", v: hits.call, one: ["нажатие", "нажатия", "нажатий"], say: (s) => `Сегодня нажали «Позвонить» или открыли объявление, за ${NEAR} дней ${n(s)}` },
  ], x = all.find((a) => a.k === k)!, max = Math.max(1, ...x.v), name = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });
  const big = k === "cars" ? total : x.v[last], empty = k !== "cars" && !sum(x.v);
  return <section className="pu">
    <div className="st-h"><div><span className="num">{n(big)}</span><p>{k === "cars" ? `${pl(total, "машина", "машины", "машин")} на сайте` : pl(big, ...x.one)}<span className="dim">{k === "cars" ? `Сегодня ${n(today)} ${pl(today, "новая", "новые", "новых")}: ${n(tg[last])} из Telegram и от людей, ${n(ext[last])} с площадок` : x.say(sum(x.v))}</span></p></div>
      <div className="chips scroll">{all.map((a) => <button key={a.k} className={`chip ${k === a.k ? "on" : ""}`} aria-pressed={k === a.k} onClick={() => setK(a.k)}>{a.l}</button>)}</div></div>
    {empty ? <p className="pu-n dim">Счёт начался недавно. Первые точки появятся, как только на сайт зайдут.</p> : <>
      <div className="pu-b">{x.v.map((v, i) => { const h = v ? Math.max(1, Math.round((v / max) * R)) : 0, h2 = x.v2 ? (x.v2[i] ? Math.max(1, Math.round((x.v2[i] / max) * R)) : 0) : h;
        return <span key={days[i]} className={i === last ? "now" : ""} data-tip={`${name(days[i])}: ${n(v)} ${pl(v, ...x.one)}`}>{Array.from({ length: R }, (_, r) => <i key={r} className={R - r <= h2 ? "a" : R - r <= h ? "b" : ""} />)}</span>; })}</div>
      <div className="pu-x dim"><span className="long">{name(days[0])}</span><span className="short">{name(days[NEAR])}</span>{x.v2 && <span className="lg-k"><i className="a" />Telegram и свои<i className="b" />Площадки</span>}<span>сегодня</span></div></>}
  </section>;
}
