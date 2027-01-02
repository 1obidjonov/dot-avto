import Link from "next/link";
import { notFound } from "next/navigation";
import { Gallery } from "@/app/car/parts";
import { Glyph } from "@/app/dots";
import { FUELS, PAINT, TRANSM } from "@/lib/ad.ts";
import { need } from "../../../../lib/auth";
import { rows, toIn } from "../../../../lib/ads";
import { sql } from "../../../../lib/db";
import { ACT, AD, n, since, when } from "../../../../lib/labels";
import { usualPrice } from "../../../../lib/local";
import { siteUrl } from "../../../../lib/pub";
import { load } from "../../../../lib/settings";
import { Wait } from "../../../ui";
import { Desk } from "./desk";

export default async function One({ params }: { params: Promise<{ id: string }> }) {
  await need("local");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1e9 || id >= 2e9) notFound();
  const [[r], { rates }, hist] = await Promise.all([rows(sql`a.id = ${id}`), load(), sql`select l.id, l.action, l.detail, l.at, coalesce(u.name, u.email) as by from admin_log l left join admin_users u on u.id = l.user_id where l.target = ${`ad:${id}`} order by l.at desc limit 30`]);
  if (!r) notFound();
  const [[who], more, twin, usual] = await Promise.all([sql`select id, email, name, photo, nick, blocked, created_at from users where id = ${r.user_id}`, sql`select id, mk, md, y, status from ads where user_id = ${r.user_id} and id <> ${id} order by created_at desc limit 20`,
    sql`select id, mk, md, y, status from ads where phone = ${r.phone} and user_id <> ${r.user_id} limit 5`, usualPrice(r)]);
  const a = toIn(r), p = r.cur === "usd" ? r.price : rates.usdUzs ? Math.round(r.price / rates.usdUzs) : null, live = r.status === "live" && r.expires_at! > new Date() && !who.blocked, word = (xs: readonly (readonly [string, string])[], k: string) => xs.find(([x]) => x === k)?.[1];
  const info: [string, React.ReactNode][] = [["Пробег", `${n(r.km)} км`], ["Топливо", word(FUELS, r.f)], ["Коробка", word(TRANSM, r.tr)], ["Двигатель", r.e && `${String(r.e).replace(".", ",")} л`], ["Крашеные детали", word(PAINT, a.paint)], ["Цвет", a.cl], ["Позиция", a.pos], ["Привод", a.awd && "полный"],
    ["Условия", [a.torg && "торг", a.obmen && "обмен", a.kredit && "кредит"].filter(Boolean).join(", ")], ["Место", [r.ct, r.rg].filter(Boolean).join(", ")], ["Подано", when(r.created_at)], ["На сайте до", r.expires_at && when(r.expires_at)]];
  const list = (xs: typeof more) => <div className="a-queue">{xs.map((x) => <Link key={x.id} href={`/ads/${x.id}/`}><span className="w"><b>{x.mk} {x.md} {x.y}</b></span><span className="s">{AD[x.status]}</span></Link>)}</div>;
  return <>
    <Link href="/ads/" className="a-back"><Wait /><Glyph name="left" s="xs" />Объявления</Link>
    <header className="a-hero"><h1 className="display">{r.mk} {r.md} {r.y}</h1>{live && <a className="btn sm soft" href={siteUrl(`/car/?id=${id}`, true)} target="_blank" rel="noopener">Как на сайте</a>}</header>
    <div className="a-split"><div className="a-col">
      <div className="cd-g"><Gallery photos={r.ph.map((x) => `/pub/ph/${x}/`)} alt={`${r.mk} ${r.md}`} /></div>
      {r.tx && <section><h2 className="h2">Описание</h2><p className="ad-tx">{r.tx}</p></section>}
      <dl className="a-kv two">{info.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {more.length > 0 && <section><h2 className="h2">Ещё объявления этого продавца</h2>{list(more)}</section>}
      {twin.length > 0 && <section><h2 className="h2">Тот же номер с другого аккаунта</h2>{list(twin)}</section>}
      {hist.length > 0 && <section><h2 className="h2">Что было</h2><ol className="a-line">{hist.map((h) => <li key={h.id}><span>{ACT[h.action] ?? h.action}{h.detail?.reason ? `: ${h.detail.reason}` : ""}</span><small>{[h.by, when(h.at)].filter(Boolean).join(", ")}</small></li>)}</ol></section>}</div>
      <aside className="a-aside"><Desk key={`${id}-${r.status}`} a={{ id, status: r.status, reason: r.reason, price: `${n(r.price)} ${r.cur === "usd" ? "$" : "сум"}`, usd: r.cur === "uzs" ? p : null, diff: usual && p ? p / usual.med - 1 : null, med: usual?.med ?? null, cnt: usual?.n ?? 0, name: r.name, phone: r.phone, tg: r.tg }} who={{ id: who.id, email: who.email, name: who.name, nick: who.nick, photo: who.photo, blocked: who.blocked, since: since(who.created_at) }} /></aside></div></>;
}
