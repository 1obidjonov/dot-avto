"use client";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Glyph } from "@/app/dots";
import { CarScene } from "@/app/scene";
import { toast } from "@/app/ui";
import { CONTACT, LEAD, n, nameOf, since, usd } from "../../../lib/labels";
import { patchLead } from "../../actions";
import { Face, safe, Wait } from "../../ui";

export type L = { id: number; name: string; car: string | null; price: number | null; contact: string; msg: string | null; status: string; at: number; up: number; who: { email: string; name: string | null; photo: string | null } | null; noted: boolean; ph: string | null };
const NEXT: Record<string, [string, string][]> = { new: [["work", "Взять в работу"]], work: [["won", "Продано"], ["lost", "Отказ"]], won: [], lost: [["work", "Вернуть в работу"]] };
const EMPTY: Record<string, string> = { new: "Все разобраны", work: "Перетащите сюда заявку, которой занимаетесь", won: "Здесь будут продажи", lost: "Отказов нет" };

export function Board({ items, site }: { items: L[]; site: string }) {
  const [list, move] = useOptimistic(items, (a: L[], [id, status]: [number, string]) => a.map((l) => (l.id === id ? { ...l, status, up: Date.now() } : l)));
  const [, start] = useTransition(), [drag, setDrag] = useState<number | null>(null), [over, setOver] = useState("");
  const to = (id: number, status: string) => { if (list.find((l) => l.id === id)?.status === status) return; start(async () => { move([id, status]); const r = await safe(patchLead(id, { status })); toast(r.error ?? r.ok ?? ""); }); };
  if (!items.length) return <div className="a-none"><CarScene mode="lit" /><h1 className="display">Заявок пока нет</h1><p className="dim">Клиент нажмёт «Оставить заявку» на странице машины, и она сразу появится здесь.</p><a className="btn" href={site} target="_blank" rel="noopener">Посмотреть раздел как клиент</a></div>;
  return <>
    <header className="a-hero"><h1 className="display">Заявки</h1></header>
    <div className="bd">{Object.entries(LEAD).map(([k, label]) => {
      const col = list.filter((l) => l.status === k).sort((a, b) => (k === "new" ? a.at - b.at : b.up - a.up)), sum = col.reduce((a, l) => a + (l.price ?? 0), 0);
      return <section key={k} className={`bd-c ${over === k && drag != null ? "over" : ""} k-${k}`} aria-label={label}
        onDragOver={(e) => { e.preventDefault(); if (over !== k) setOver(k); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(""); }} onDrop={(e) => { e.preventDefault(); setOver(""); if (drag != null) to(drag, k); setDrag(null); }}>
        <header><h2>{label}</h2><span className="num-s">{n(col.length)}</span>{sum > 0 && k !== "lost" && <small>на {usd(sum)}</small>}</header>
        {col.map((l) => <article key={l.id} draggable className={`bd-l ${drag === l.id ? "drag" : ""}`} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(l.id)); setDrag(l.id); }} onDragEnd={() => { setDrag(null); setOver(""); }}>
          <Link href={`/leads/${l.id}/`} draggable={false}><Wait />
            <span className="ph">{l.ph ? <img src={l.ph} alt="" className="ok" referrerPolicy="no-referrer" draggable={false} /> : <Glyph name="car" s="md" />}</span>
            <span className="w"><b>{l.name}</b><small>{l.car ?? "Без машины"}</small></span>
            {l.msg && <q>{l.msg}</q>}
            <span className="f"><span>{CONTACT[l.contact]}</span>{l.price && <span className="tnum">{usd(l.price)}</span>}<span className={k === "new" ? "hot" : ""}>{k === "new" ? `ждёт ${since(l.at)}` : since(l.up)}</span>{l.who && <span className="who" data-tip={nameOf(l.who)}><Face of={l.who.email} photo={l.who.photo} s={22} /></span>}</span></Link>
          {NEXT[k].length > 0 && <div className="act">{NEXT[k].map(([s, t]) => <button key={s} onClick={() => to(l.id, s)}>{t}</button>)}</div>}</article>)}
        {!col.length && <p className="nil">{EMPTY[k]}</p>}</section>; })}</div></>;
}
