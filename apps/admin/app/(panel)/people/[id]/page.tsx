import Link from "next/link";
import { notFound } from "next/navigation";
import { Glyph } from "@/app/dots";
import { need } from "../../../../lib/auth";
import { sql } from "../../../../lib/db";
import { ACT, AD, n, nameOf, when } from "../../../../lib/labels";
import { Face, Wait } from "../../../ui";
import { Desk } from "./desk";

export default async function One({ params }: { params: Promise<{ id: string }> }) {
  await need("owner");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  const [[u], ads, kinds, [seen], log] = await Promise.all([sql`select * from users where id = ${id}`, sql`select a.id, a.mk, a.md, a.y, a.status, a.price, a.cur, (select p.id from ad_photos p where p.ad_id = a.id order by p.pos limit 1) as ph from ads a where a.user_id = ${id} order by a.created_at desc limit 50`,
    sql`select kind, count(*)::int as n from user_items where user_id = ${id} and value is not null group by kind`, sql`select count(*)::int as n from user_sessions where user_id = ${id} and expires_at > now()`,
    sql`select l.id, l.action, l.at, coalesce(a.name, a.email) as by from admin_log l left join admin_users a on a.id = l.user_id where l.target = ${`seller:${id}`} order by l.id desc limit 20`]);
  if (!u) notFound();
  const of = (k: string) => kinds.find((x) => x.kind === k)?.n ?? 0;
  return <>
    <Link href="/people/" className="a-back"><Wait /><Glyph name="left" s="xs" />Люди</Link>
    <header className="a-hero pe-h"><Face of={u.email} photo={u.photo} s={88} /><div><h1 className="display">{nameOf(u)}</h1><p className="dim">{[u.nick && `@${u.nick}`, u.name && u.email].filter(Boolean).join(", ") || "Имя в dot ID не указано"}</p></div></header>
    <div className="a-split"><div className="a-col">
      <dl className="a-kv two"><div><dt>С нами</dt><dd>{when(u.created_at)}</dd></div><div><dt>Последний вход</dt><dd>{when(u.last_seen_at)}</dd></div><div><dt>В избранном</dt><dd>{n(of("fav"))}</dd></div><div><dt>Поисков</dt><dd>{n(of("search"))}</dd></div><div><dt>Уведомления в Telegram</dt><dd>{u.alerts_at ? "включены" : "нет"}</dd></div><div><dt>Устройств со входом</dt><dd>{n(seen.n)}</dd></div><div><dt>Язык</dt><dd>{u.lang === "uz" ? "узбекский" : "русский"}</dd></div></dl>
      <section><h2 className="h2">Объявления</h2>{ads.length ? <div className="a-queue">{ads.map((a) => <Link key={a.id} href={`/ads/${a.id}/`}><Wait /><span className="ph">{a.ph ? <img src={`/pub/ph/${a.ph}/s/`} alt="" className="ok" loading="lazy" /> : <Glyph name="camera" s="md" />}</span><span className="w"><b>{a.mk} {a.md} {a.y}</b><small>{n(a.price)} {a.cur === "usd" ? "$" : "сум"}</small></span><span className={`s ${a.status === "review" ? "new" : ""}`}>{AD[a.status]}</span></Link>)}</div> : <p className="dim">Объявлений пока нет.</p>}</section>
      {log.length > 0 && <section><h2 className="h2">Что делали</h2><ol className="a-line">{log.map((h) => <li key={h.id}><span>{ACT[h.action] ?? h.action}</span><small>{[h.by, when(h.at)].filter(Boolean).join(", ")}</small></li>)}</ol></section>}</div>
      <aside className="a-aside"><Desk id={id} blocked={u.blocked} ads={ads.length} fav={of("fav")} find={of("search")} /></aside></div></>;
}
