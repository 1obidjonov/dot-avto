"use client";
import Link from "next/link";
import { useState } from "react";
import { Glyph } from "@/app/dots";
import { n, nameOf, pl, since } from "../../../lib/labels";
import { Face, Wait } from "../../ui";

type P = { id: number; name: string | null; nick: string | null; email: string; photo: string | null; blocked: boolean; alerts: boolean; seen: number; made: number; ads: number; fav: number; find: number };
const VIEW: [string, string, (u: P) => boolean][] = [["", "Все", () => true], ["ads", "Продают", (u) => u.ads > 0], ["al", "С уведомлениями", (u) => u.alerts], ["no", "Заблокированы", (u) => u.blocked]];
export function People({ list }: { list: P[] }) {
  const [q, setQ] = useState(""), [v, setV] = useState(""), [max, setMax] = useState(40), w = q.toLowerCase().split(/\s+/).filter(Boolean);
  const base = list.filter((u) => w.every((x) => `${u.name ?? ""} ${u.nick ?? ""} ${u.email}`.toLowerCase().includes(x))), xs = base.filter(VIEW.find(([k]) => k === v)![2]);
  const what = (u: P) => [u.ads && `${n(u.ads)} ${pl(u.ads, "объявление", "объявления", "объявлений")}`, u.fav && `${n(u.fav)} в избранном`, u.find && `${n(u.find)} ${pl(u.find, "поиск", "поиска", "поисков")}`].filter(Boolean).join(", ");
  return <section className="pe">
    <div className="cl-f"><div className="qbox"><Glyph name="search" s="md" /><input value={q} placeholder="Имя, ник или почта" aria-label="Найти человека" onChange={(e) => { setQ(e.target.value); setMax(40); }} />{q && <button className="ibtn" aria-label="Очистить" onClick={() => setQ("")}><Glyph name="x" s="sm" /></button>}</div></div>
    <div className="chips scroll">{VIEW.map(([k, l, f]) => { const c = base.filter(f).length; return (c > 0 || !k || k === v) && <button key={k} className={`chip ${v === k ? "on" : ""}`} aria-pressed={v === k} onClick={() => setV(k)}>{l}<span className="c">{n(c)}</span></button>; })}</div>
    {xs.length ? <div className="a-queue">{xs.slice(0, max).map((u) => <Link key={u.id} href={`/people/${u.id}/`}><Wait /><Face of={u.email} photo={u.photo} s={44} /><span className="w"><b>{nameOf(u)}</b><small>{u.nick ? `@${u.nick}` : u.name ? u.email : "имя не указано"}</small></span>
      <span className="m wide">{what(u)}</span><span className={`s ${u.blocked ? "new" : ""}`}>{u.blocked ? "заблокирован" : since(u.seen) === "только что" ? "сейчас" : `${since(u.seen)} назад`}</span></Link>)}</div>
      : <div className="a-nil"><Glyph name="user" s="xl" /><p className="title">{list.length ? "Никого не нашлось" : "Аккаунтов пока нет"}</p></div>}
    {xs.length > max && <button className="btn sm soft" onClick={() => setMax(max + 40)}>Ещё {n(Math.min(40, xs.length - max))}</button>}</section>;
}
