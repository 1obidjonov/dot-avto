import Link from "next/link";
import { need } from "../../../lib/auth";
import { type Car, PHOTO, cars } from "../../../lib/catalog";
import { FUEL, n, usd } from "../../../lib/labels";

const SORT: Record<string, [string, (a: Car, b: Car) => number]> = {
  new: ["Новые", (a, b) => +b.first_seen - +a.first_seen || a.id - b.id], low: ["Выгоднее рынка", (a, b) => (a.diff ?? 9) - (b.diff ?? 9)],
  earn: ["Больше заработок", (a, b) => b.p - b.cost - (a.p - a.cost)], cheap: ["Дешевле", (a, b) => a.k.total - b.k.total], dear: ["Дороже", (a, b) => b.k.total - a.k.total],
};
const VIEW: Record<string, [string, (c: Car) => boolean]> = {
  "": ["На сайте", (c) => !c.gone_at && !c.hidden && !c.old && c.photos.length > 0], pinned: ["Закреплённые", (c) => c.pinned && !c.gone_at], hidden: ["Скрытые", (c) => c.hidden && !c.gone_at],
  own: ["Своя цена", (c) => c.price_usd != null && !c.gone_at], old: ["Ввозить нельзя", (c) => c.old && !c.gone_at], gone: ["Ушли у поставщика", (c) => !!c.gone_at],
};
const PAGE = 50;
export default async function Cars({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need();
  const sp = await searchParams, v = sp.v in VIEW ? sp.v : "", s = sp.s in SORT ? sp.s : sp.low ? "low" : "new", words = (sp.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const all = await cars(), found = all.filter(VIEW[v][1]).filter((c) => (!sp.low || (c.diff != null && c.diff <= -0.05 && c.diff > -0.45)) && (!sp.f || c.f === sp.f) && words.every((w) => `${c.id} ${c.mk} ${c.md} ${c.tr ?? ""} ${c.y} ${c.src_id}`.toLowerCase().includes(w))).sort(SORT[s][1]);
  const last = Math.max(1, Math.ceil(found.length / PAGE)), p = Math.min(last, Math.max(1, Number(sp.p) || 1));
  const to = (x: Record<string, string>) => { const q = new URLSearchParams(Object.entries({ v, s: sp.s ?? "", q: sp.q ?? "", f: sp.f ?? "", low: sp.low ?? "", ...x }).filter(([, y]) => y)).toString(); return `/cars/${q ? `?${q}` : ""}`; };
  return <>
    <div className="a-head"><h1>Машины из Китая</h1><span className="dim">{n(found.length)}</span></div>
    <div className="a-row">{Object.entries(VIEW).map(([k, [l, fn]]) => <Link key={k} className={`chip ${v === k ? "on" : ""}`} href={to({ v: k })}>{l}<span className="c">{n(all.filter(fn).length)}</span></Link>)}</div>
    <form className="panel a-rule" style={{ border: 0, padding: 20 }}>{v && <input type="hidden" name="v" value={v} />}{sp.low && <input type="hidden" name="low" value="1" />}
      <label className="f"><span className="sm dim">Марка, модель, год или номер</span><input className="inp" name="q" defaultValue={sp.q ?? ""} /></label>
      <label className="f"><span className="sm dim">Двигатель</span><select className="inp" name="f" defaultValue={sp.f ?? ""}><option value="">любой</option>{Object.entries(FUEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="f"><span className="sm dim">Сначала</span><select className="inp" name="s" defaultValue={s}>{Object.entries(SORT).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <button className="btn sm">Показать</button></form>
    {found.length ? <div className="a-tw"><table className="a-t"><thead><tr><th>Фото</th><th>Машина</th><th className="r">Закупка</th><th className="r">Заработок</th><th className="r">Под ключ</th><th className="r">К рынку</th><th>Пометки</th></tr></thead>
      <tbody>{found.slice((p - 1) * PAGE, p * PAGE).map((c) => <tr key={c.id} className={c.hidden || c.gone_at ? "off" : ""}>
        <td>{c.photos[0] ? <img className="ph" src={PHOTO + c.photos[0]} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <div className="ph" />}</td>
        <td><Link className="nm" href={`/cars/${c.id}/`}>{c.mk} {c.md} {c.y}</Link><br /><span className="xs dim">№ {c.id} · {n(c.km)} км · {FUEL[c.f]}</span></td>
        <td className="r">{usd(c.cost)}</td><td className="r">{usd(c.p - c.cost)}</td><td className="r">{usd(c.k.total)}</td>
        <td className="r">{c.diff == null ? "—" : `${c.diff > 0 ? "+" : "−"}${Math.abs(Math.round(c.diff * 100))}%`}</td>
        <td className="xs">{[c.pinned && "закреплена", c.hidden && "скрыта", c.price_usd != null && "своя цена", c.old && "старше 7 лет", !c.old && !c.photos.length && "нет фото"].filter(Boolean).join(", ")}</td></tr>)}</tbody></table></div>
      : <div className="panel empty"><p className="title">Ничего не нашлось</p><Link className="btn ghost sm" href="/cars/">Сбросить</Link></div>}
    {last > 1 && <div className="a-row">{p > 1 && <Link className="btn ghost sm" href={to({ p: String(p - 1) })}>Назад</Link>}<span className="sm dim">Страница {p} из {last}</span>{p < last && <Link className="btn ghost sm" href={to({ p: String(p + 1) })}>Дальше</Link>}</div>}</>;
}
