import Link from "next/link";
import { Wait } from "../../../../ui";
import { notFound } from "next/navigation";
import { Gallery } from "@/app/car/parts";
import { Glyph } from "@/app/dots";
import { CITY, iName, shortTrim } from "@/lib/import/names.ts";
import { need } from "../../../../../lib/auth";
import { PHOTO, cars } from "../../../../../lib/catalog";
import { sql } from "../../../../../lib/db";
import { BAN, FUEL, LEAD1, n, since, when } from "../../../../../lib/labels";
import { siteUrl } from "../../../../../lib/pub";
import { load } from "../../../../../lib/settings";
import { Desk } from "./desk";

export default async function One({ params }: { params: Promise<{ id: string }> }) {
  const me = await need("import"), id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2e9) notFound();
  const [[c], { rates, s }, leads] = await Promise.all([cars({ id }), load(), sql`select id, name, status, created_at from leads where car_id = ${id} order by created_at desc limit 20`]);
  if (!c) notFound();
  const name = `${iName(c)} ${c.y}`, live = !c.gone_at && !c.hidden && !c.ban && c.photos.length > 0, reg = c.reg && new Date(c.reg).toLocaleDateString("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
  const info: [string, React.ReactNode][] = [["Пробег", `${n(c.km)} км`], ["Двигатель", FUEL[c.f] + (c.cc ? `, ${(c.cc / 1000).toFixed(1).replace(".", ",")} л` : "")], ["Комплектация", shortTrim(c.tr)], ["Регистрация", reg], ["Модельный год", c.my], ["Город", c.ct && (CITY[c.ct] ?? c.ct)], ["Появилась", when(c.first_seen)], ["Номер на сайте", c.id]];
  return <>
    <Link href="/import/cars/" className="a-back"><Wait /><Glyph name="left" s="xs" />Машины</Link>
    <header className="a-hero"><h1 className="display">{name}</h1><div className="a-row">{live && <a className="btn sm soft" href={siteUrl(`/import/car/?id=${id}`, s.open)} target="_blank" rel="noopener">Как на сайте</a>}{!c.gone_at && <a className="btn sm ghost" href={`https://export.xin.com/detail/${encodeURIComponent(c.src_id)}`} target="_blank" rel="noreferrer">У поставщика</a>}</div></header>
    {(c.gone_at || c.ban || !c.photos.length) && <p className="a-warn">{c.gone_at ? `У поставщика её больше нет с ${when(c.gone_at)}. На сайте не показываем.` : c.ban ? `${BAN[c.ban]}. На сайте не показываем.` : "Фото ещё не загрузились, поэтому на сайте её нет. Появится после обновления машин."}</p>}
    <div className="a-split"><div className="a-col">
      {c.photos.length > 0 && <div className="cd-g"><Gallery photos={c.photos.map((p) => PHOTO + p)} alt={name} ratio="3 / 2" /></div>}
      <dl className="a-kv two">{info.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {leads.length > 0 && <section><h2 className="h2">Заявки на неё</h2><div className="a-queue">{leads.map((l) => <Link key={l.id} href={`/leads/${l.id}/`}><span className="w"><b>{l.name}</b><small>{LEAD1[l.status]}</small></span><span className="s">{since(l.created_at)}</span></Link>)}</div></section>}</div>
      <aside className="a-aside"><Desk owner={me.role === "owner"} rates={rates} mkt={c.diff != null && c.mkt_med ? [c.mkt_med, c.mkt_n ?? 0] : null}
        c={{ id: c.id, f: c.f, y: c.y, reg: c.reg, my: c.my, cc: c.cc, cost: c.cost, p: c.p, auto: c.auto, own: c.price_usd != null, hidden: c.hidden, pinned: c.pinned, note: c.note ?? "", stop: !!(c.gone_at || c.ban) }} /></aside></div></>;
}
