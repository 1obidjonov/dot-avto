import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Glyph } from "@/app/dots";
import { Gallery } from "@/app/car/parts";
import { type Car, TRANS, carName, fuelLabel, isExt, isOwn, isRs, isSite } from "@/lib/data";
import { extCar } from "@/lib/ext";
import { fixed } from "@/lib/marks";
import { need } from "../../../../lib/auth";
import { contact, postOk } from "../../../../lib/contact";
import { sql } from "../../../../lib/db";
import { type Feed, SITE, feed, full, raw } from "../../../../lib/feed";
import { marksOf, shot, srcName, why } from "../../../../lib/garage";
import { carHits } from "../../../../lib/hits";
import { ACT, n, pl, since, telFmt, when } from "../../../../lib/labels";
import { Wait } from "../../../ui";
import { Desk } from "./desk";

const ago = (d?: string | null) => { if (!d) return ""; const s = since(d); return s === "только что" ? s : `${s} назад`; };
export default async function One({ params }: { params: Promise<{ id: string }> }) {
  await need("local");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  if (isOwn(id)) redirect(`/ads/${id}/`);
  const f = await feed(), lite = f.all.find((c) => c.id === id);
  if (!lite) notFound();
  const life = isExt(id) && lite ? f.life[`${lite.mk}|${lite.md}`] : undefined;
  const [big, src, marks, hits, [told], log] = await Promise.all([isExt(id) ? null : full(id), raw(id), marksOf([id]), carHits(id), sql`select count(*)::int as n, max(at) as at from car_reports where car_id = ${id}`,
    sql`select l.id, l.action, l.detail, l.at, coalesce(u.name, u.email) as by from admin_log l left join admin_users u on u.id = l.user_id where l.target = ${`car:${id}`} and l.action like 'car\\_%' order by l.id desc limit 20`]);
  const edit = f.marks.fix?.find(([x]) => x === id), more = lite.also ?? [], c: Car = big ? { ...(edit ? fixed(big, edit[1], edit[2]) : big), also: [...(big.also ?? []), ...more] } : extCar(lite);
  const mark = marks.get(id), state = why(lite, f, mark), m = f.market(lite), x = c.x ?? {}, yes = (v: unknown, t: string) => (v ? t : "");
  const info: [string, React.ReactNode][] = [["Пробег", c.km != null && `${n(c.km)} км`], ["Топливо", fuelLabel(c.f, x.gas)], ["Коробка", c.tr && TRANS[c.tr]], ["Двигатель", c.e && `${String(c.e).replace(".", ",")} л`], ["Цвет", x.cl], ["Окрас", x.paint], ["Комплектация", x.pos ?? (x.posn && `${x.posn} позиция`)], ["Привод", x.drive],
    ["Условия", [yes(x.torg, "торг"), yes(x.obmen, "обмен"), yes(x.kredit, "кредит"), yes(isRs(c), c.rs === 2 || x.rs === 2 ? "плюс остаток кредита" : "первый взнос")].filter(Boolean).join(", ")], ["Место", [c.ct, c.rg].filter((v, i, a) => v && a.indexOf(v) === i).join(", ")], ["Впервые увидели", c.fd && when(c.fd)], ["Последнее объявление", c.d && when(c.d)], ["Номер у нас", String(id)]];
  const links = [{ src: c.src, url: c.url ?? "", p: c.p, d: c.d }, ...(c.also ?? [])].filter((a) => a.url), where = [...links.reduce((m, l) => { const x = m.get(l.src); return x ? (x.k++, m) : m.set(l.src, { ...l, k: 1 }); }, new Map<string, (typeof links)[number] & { k: number }>()).values()], steps = c.hs ?? [], same = (c.so ?? []).flatMap((i) => { const y = f.all.find((q) => q.id === i); return y && i !== id ? [y] : []; }).slice(0, 12);
  const models: Record<string, string[]> = {};
  for (const y of f.all) if (y.mk && y.md) (models[y.mk] ??= []).push(y.md);
  for (const k in models) models[k] = [...new Set(models[k])].sort();
  const places = [...new Set(f.all.map((y) => y.rg).filter((v): v is string => !!v))].sort();
  return <>
    <Link href="/cars/" className="a-back"><Wait /><Glyph name="left" s="xs" />Машины</Link>
    <header className="a-hero"><h1 className="display">{carName(c)} {c.y}</h1><div className="a-row">{!state && <a className="btn sm soft" href={`${SITE}/car/?id=${id}`} target="_blank" rel="noopener">Как на сайте</a>}{links[0] && <a className="btn sm ghost" href={links[0].url} target="_blank" rel="noopener">{isSite(c.src) ? `Открыть на ${srcName(c.src)}` : "Открыть пост"}<Glyph name="ext" s="xs" /></a>}</div></header>
    <div className="a-split top"><div className="a-col">
      <div className="cd-g">{isExt(id) ? <div className="gr-blur"><img src={shot(c)!} alt="" /><p>Фото площадки не берём: на сайте размытый рисунок</p></div> : c.ph.length ? <Gallery photos={c.ph} alt={carName(c)} /> : <div className="gr-blur none"><Glyph name="camera" s="xl" /><p>Фото в объявлении не было</p></div>}</div>
      <dl className="a-kv two">{info.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {c.tx && <section><h2 className="h2">Текст объявления</h2><p className="ad-tx">{c.tx}</p></section>}
      {links.length > 1 && <section><h2 className="h2">Где висит</h2><div className="a-queue">{where.map((l) => <a key={l.src} href={l.url} target="_blank" rel="noopener"><span className="w"><b>{srcName(l.src)}</b><small>{ago(l.d)}{l.k > 1 && `, всего ${n(l.k)} ${pl(l.k, "пост", "поста", "постов")}`}</small></span><span className="s tnum">{l.p ? `${n(l.p)} $` : ""}</span><Glyph name="ext" s="xs" /></a>)}</div></section>}
      {steps.length > 1 && <section><h2 className="h2">Как менялась цена</h2><ol className="a-line">{[...steps].reverse().map(([at, p]) => <li key={at}><span className="tnum">{n(p)} $</span><small>{when(new Date(at * 60_000))}</small></li>)}</ol></section>}
      {same.length > 0 && <section><h2 className="h2">С этого же номера</h2><div className="a-queue">{same.map((y) => <Link key={y.id} href={`/cars/${y.id}/`}><Wait /><span className="w"><b>{carName(y)} {y.y}</b><small>{ago(y.d)}</small></span><span className="s tnum">{y.p ? `${n(y.p)} $` : ""}</span></Link>)}</div></section>}
      {log.length > 0 && <section><h2 className="h2">Что делали</h2><ol className="a-line">{log.map((h) => <li key={h.id}><span>{ACT[h.action] ?? h.action}</span><small>{[h.by, when(h.at)].filter(Boolean).join(", ")}</small></li>)}</ol></section>}</div>
      <aside className="a-aside"><Desk key={`${state}-${JSON.stringify(edit?.[2] ?? "")}`} id={id} state={state} mark={mark ?? ""} places={places} models={models} edited={edit ? edit[2] : null}
        told={told.n ? `${n(told.n)} ${pl(told.n, "покупатель отметил", "покупателя отметили", "покупателей отметили")} «уже продана», ${ago(told.at?.toISOString())}` : ""} market={m ? { diff: m.diff, med: m.median, n: m.count } : null}
        now={{ mk: c.mk, md: c.md, y: c.y, km: c.km, p: c.p, rg: c.rg, ct: c.ct, rs: (c.rs ?? x.rs ?? 0) as 0 | 1 | 2 }} was={src ? { mk: src.mk, md: src.md, y: src.y, km: src.km, p: src.p, rg: src.rg, ct: src.ct, rs: src.rs ?? 0 } : null}>
        <dl className="a-kv"><div><dt>Открывали за 30 дней</dt><dd>{n(hits.views)}</dd></div><div><dt>Звонки и переходы</dt><dd>{n(hits.calls)}</dd></div>{life && <div><dt>Обычно продаётся</dt><dd>до {n(life[0])} {pl(life[0], "дня", "дней", "дней")}</dd></div>}{!!c.sl && <div><dt>Машин с этого номера</dt><dd>{n(c.sl)}</dd></div>}</dl>
        {!isExt(id) && <Suspense fallback={<p className="sm dim">Смотрим номер в посте</p>}><Tel c={c} /></Suspense>}</Desk></aside></div></>;
}

/** Телефон читаем из поста в момент показа: у себя его не храним. */
async function Tel({ c }: { c: Car }) {
  const posts = [c.url, ...(c.also ?? []).map((a) => a.url)].flatMap((u) => { const p = /t\.me\/(?:s\/)?(\w+\/\d+)/.exec(u ?? "")?.[1]; return p && postOk(p) ? [p] : []; }).slice(0, 3);
  const k = posts.length ? await contact(posts).catch(() => null) : null;
  if (!k) return <p className="sm dim">Номер сейчас не открылся, посмотрите в посте.</p>;
  if (k.state === "sold" || k.state === "gone") return <p className="a-warn">{k.state === "sold" ? "В посте написано, что машина продана." : "Пост удалён."}</p>;
  if (!k.phones.length && !k.tg) return <p className="sm dim">Номера в посте нет.</p>;
  return <div className="gr-tel">{k.phones.map((p) => <a key={p.n} className="ld-tel" href={`tel:${p.n}`}><span className="tnum">{telFmt(p.n)}</span>{p.note && <small>{p.note}</small>}</a>)}{k.tg && <a className="u" href={`https://t.me/${k.tg}`} target="_blank" rel="noopener">@{k.tg}</a>}</div>;
}
