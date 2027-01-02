import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Photo } from "@/app/ui";
import { DotLoader, Glyph, type GlyphName } from "@/app/dots";
import { carName, isOwn, isSite } from "@/lib/data";
import { need } from "../../lib/auth";
import { cars, onSale } from "../../lib/catalog";
import { sql } from "../../lib/db";
import { feed } from "../../lib/feed";
import { late, shot, sources } from "../../lib/garage";
import { byDay, dayKeys, topCars } from "../../lib/hits";
import { day, n, pl, since, waits } from "../../lib/labels";
import { load } from "../../lib/settings";
import { Live, Wait } from "../ui";
import { Pulse } from "./pulse";

type Row = { href: string; g: GlyphName; t: string; sub: string; at: Date | null };
/** Обзор всей площадки: что ждёт решения, что происходит на сайте, живы ли источники, как дела у машин из Китая. */
export default async function Home() {
  const me = await need();
  if (!me.areas.includes("local")) redirect("/import/");
  const china = me.areas.includes("import");
  const [[q], { s }] = await Promise.all([sql`select (select count(*)::int from ads where status = 'review') as ads, (select min(updated_at) from ads where status = 'review') as ads_at,
    (select count(*)::int from removals where status = 'new') as asks, (select min(at) from removals where status = 'new') as asks_at,
    (select count(distinct r.car_id)::int from car_reports r left join car_marks k on k.car_id = r.car_id where r.at > now() - interval '60 days' and (k.car_id is null or r.at > k.at)) as sold,
    (select count(*)::int from leads where status = 'new') as leads, (select min(created_at) from leads where status = 'new') as leads_at, (select count(*)::int from leads where status = 'work') as work,
    (select (coalesce(sum(bytes), 0) / 1e6)::int from ad_photos) as mb, (select started_at from import_runs order by id desc limit 1) as run, (select ok from import_runs where finished_at is not null order by id desc limit 1) as ok`, load()]);
  const cap = Number(process.env.PHOTO_CAP_MB) || 300;
  const rows: Row[] = [
    ...(q.asks ? [{ href: "/removals/", g: "trash" as const, t: `${n(q.asks)} ${pl(q.asks, "просьба", "просьбы", "просьб")} убрать объявление`, sub: "На сайте обещаем ответить за три рабочих дня", at: q.asks_at }] : []),
    ...(china && q.leads ? [{ href: "/leads/", g: "phone" as const, t: `${n(q.leads)} ${pl(q.leads, "заявка", "заявки", "заявок")} на машины из Китая`, sub: "Человек ждёт звонка", at: q.leads_at }] : []),
    ...(q.ads ? [{ href: "/ads/", g: "doc" as const, t: `${n(q.ads)} ${pl(q.ads, "объявление", "объявления", "объявлений")} на проверке`, sub: "Подали прямо у нас", at: q.ads_at }] : []),
    ...(q.sold ? [{ href: "/sold/", g: "check" as const, t: `${n(q.sold)} ${pl(q.sold, "машина, возможно, продана", "машины, возможно, проданы", "машин, возможно, проданы")}`, sub: "Так отметили покупатели", at: null }] : []),
    ...(q.mb > cap * 0.8 ? [{ href: "/ads/?v=live", g: "camera" as const, t: "Заканчивается место для фото", sub: `Занято ${n(q.mb)} из ${n(cap)} МБ`, at: null }] : []),
    ...(china && q.ok === false ? [{ href: "/import/", g: "sync" as const, t: "Машины из Китая не обновились", sub: "Последнее обновление закончилось ошибкой", at: null }] : []),
  ];
  return <><Live />
    <header className="a-hero"><div><p className="dim">{day(new Date()).replace(/^./, (x) => x.toUpperCase())}</p><h1 className="display">{rows.length ? `${n(rows.length)} ${pl(rows.length, "дело ждёт", "дела ждут", "дел ждут")} вас` : "Всё разобрано"}</h1></div></header>
    {rows.length > 0 && <section className="a-queue a-todo">{rows.map((r) => <Link key={r.href} href={r.href}><Wait /><span className="ph"><Glyph name={r.g} s="md" /></span><span className="w"><b>{r.t}</b><small>{r.sub}</small></span>{r.at && <span className="s new">{waits(r.at)}</span>}<Glyph name="right" s="xs" className="go" /></Link>)}</section>}
    <Suspense fallback={<div className="a-load"><DotLoader label="Считаем машины" /></div>}><Site china={china} owner={me.role === "owner"} open={s.open} work={q.work} run={q.run} /></Suspense></>;
}

const DAYS = 60;
async function Site({ china, owner, open, work, run }: { china: boolean; owner: boolean; open: boolean; work: number; run: Date | null }) {
  const [f, hits, top, all] = await Promise.all([feed(), byDay(DAYS), topCars(7, 40), china ? cars({ live: true }) : []]);
  const keys = dayKeys(DAYS), at = new Map(keys.map((k, i) => [k, i])), tg = keys.map(() => 0), ext = keys.map(() => 0);
  for (const c of f.items) { const i = at.get(new Date(Date.parse(c.fd ?? c.d ?? "") + 5 * 36e5 || 0).toISOString().slice(0, 10)); if (i != null) (isSite(c.src) && !isOwn(c.id) ? ext : tg)[i]++; }
  const src = sources(f), sites = src.filter((x) => x.site), own = f.items.filter((c) => isOwn(c.id)).length, chans = src.filter((x) => !x.site), show = all.filter(onSale);
  const ago = (d: string) => { const x = since(d); return x === "только что" ? x : `${x} назад`; };
  const best = top.flatMap((x) => { const c = f.byId.get(x.id); return c ? [{ ...x, c }] : []; }).slice(0, 6);
  const warn = [...(late(f.updated, 7) ? [`Telegram не обновлялся ${since(f.updated || 0)}`] : []), ...(late(f.sites, 10) ? [`Площадки не обновлялись ${f.sites ? since(f.sites) : "давно"}`] : [])];
  return <>
    <Pulse days={keys} total={f.items.length} tg={tg} ext={ext} hits={{ day: hits.day, car: hits.car, call: hits.call, new: hits.new }} />
    <div className="a-two even">
      <section><div className="hd"><h2 className="h">Откуда машины</h2><p>{warn.length ? "" : `Telegram проверяем каждые три часа, площадки — каждые четыре.`}</p></div>
        {warn.length > 0 && <p className="a-warn">{warn.join(". ")}. Посмотрите, идёт ли сбор.</p>}
        <dl className="a-kv">
          <div><dt>Telegram <small>{n(chans.length)} {pl(chans.length, "канал", "канала", "каналов")}</small></dt><dd>{n(chans.reduce((a, x) => a + x.n, 0))} <small>{ago(f.updated)}</small></dd></div>
          {sites.map((x) => <div key={x.src} className={x.off ? "off" : ""}><dt>{x.name}{x.off && <small>выключен</small>}</dt><dd>{n(x.n)} <small>{ago(f.sites)}</small></dd></div>)}
          <div><dt>Поданы у нас</dt><dd>{n(own)}</dd></div></dl>
        {owner && <Link className="btn sm ghost" href="/sources/">Все источники<Wait /></Link>}</section>
      {china && <section><div className="hd"><h2 className="h">Из Китая</h2><p>{open ? "Раздел открыт для всех." : "Раздел закрыт: посетители видят «скоро»."}</p></div>
        <dl className="a-kv">
          <div><dt>На витрине</dt><dd>{n(show.length)}</dd></div>
          <div><dt>Заявки в работе</dt><dd>{n(work)}</dd></div>
          <div><dt>Поставщик</dt><dd>{run ? ago(run.toISOString()) : "ещё не загружали"}</dd></div></dl>
        <Link className="btn sm ghost" href="/import/">Открыть раздел «Из Китая»<Wait /></Link></section>}
    </div>
    {best.length > 0 && <section><div className="hd"><h2 className="h">Что смотрят чаще</h2><p>За последние семь дней.</p></div><div className="a-queue">{best.map(({ c, views, calls }) => <Link key={c.id} href={`/cars/${c.id}/`}><Wait />
      <span className="ph"><Photo src={shot(c)} alt="" /></span><span className="w"><b>{carName(c)} {c.y}</b><small>{c.p ? `${n(c.p)} $` : "Без цены"}</small></span>
      <span className="m tnum">{n(views)} {pl(views, "просмотр", "просмотра", "просмотров")}</span><span className="s">{calls > 0 && `${n(calls)} ${pl(calls, "звонок", "звонка", "звонков")}`}</span></Link>)}</div></section>}</>;
}
