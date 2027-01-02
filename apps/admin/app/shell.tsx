"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Glyph, type GlyphName } from "@/app/dots";
import { Brand, Sheet, Tips, Toaster } from "@/app/ui";
import { ROLE, nameOf } from "../lib/labels";
import { type Hit, find, leave } from "./actions";
import { Face, Wait } from "./ui";

type Item = { href: string; label: string; g: GlyphName; n?: number };
const isOn = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function Shell({ me, fresh, ads, sold, asks, open, site, children }: { me: { email: string; role: string; name: string | null; photo: string | null }; fresh: number; ads: number; sold: number; asks: number; open: boolean; site: string; children: React.ReactNode }) {
  const path = usePathname(), [find, setFind] = useState(false), [more, setMore] = useState(false);
  const main: Item[] = [{ href: "/", label: "Обзор", g: "bars" }, { href: "/leads/", label: "Заявки", g: "tray", n: fresh }, { href: "/ads/", label: "Объявления", g: "doc", n: ads }, { href: "/cars/", label: "Машины", g: "car" }];
  const owner: Item[] = [{ href: "/price/", label: "Наценка", g: "percent" }, { href: "/settings/", label: "Настройки", g: "sliders" }, { href: "/team/", label: "Команда", g: "team" }, { href: "/log/", label: "Журнал", g: "clock" }];
  const rest: Item[] = [{ href: "/sold/", label: "Уже проданы?", g: "check", n: sold }, { href: "/removals/", label: "Просьбы убрать", g: "doc", n: asks }, { href: "/checks/", label: "Проверки", g: "search" }, ...(me.role === "owner" ? owner : [])];
  const all = [...main, ...rest];
  useEffect(() => { setMore(false); }, [path]);
  useEffect(() => { document.title = `${fresh + ads ? `(${fresh + ads}) ` : ""}${all.find((x) => isOn(path, x.href) && (x.href !== "/" || path === "/"))?.label ?? "Админка"} · dot.avto`; });
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if ((e.key.toLowerCase() === "k" || e.key.toLowerCase() === "л") && (e.metaKey || e.ctrlKey) || (e.key === "/" && !typing)) { e.preventDefault(); setFind(true); }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const link = (x: Item) => <Link key={x.href} href={x.href} className={isOn(path, x.href) ? "on" : ""} aria-current={isOn(path, x.href) ? "page" : undefined}><Glyph name={x.g} s="md" />{x.label}{!!x.n && <span className="n">{x.n}</span>}<Wait /></Link>;
  const state = <a className="a-site" href={site} target="_blank" rel="noopener"><i className={open ? "live" : "off"} /><span>{open ? "Раздел открыт" : "Раздел закрыт"}<small>Смотреть как клиент</small></span><Glyph name="ext" s="xs" /></a>;
  const who = <div className="a-who"><Face of={me.email} photo={me.photo} /><span>{nameOf(me)}<small>{ROLE[me.role]}</small></span><form action={leave}><button className="link">Выйти</button></form></div>;
  return (
    <div className="adm">
      <aside className="a-rail">
        <Link href="/" aria-label="Обзор"><Brand /></Link>
        <button className="a-find" onClick={() => setFind(true)}><Glyph name="search" s="sm" />Найти<kbd>⌘K</kbd></button>
        <nav aria-label="Разделы">{main.map(link)}{rest.length > 0 && <hr />}{rest.map(link)}</nav>
        <div className="a-foot">{state}{who}</div>
      </aside>
      <header className="a-mob"><Link href="/" aria-label="Обзор"><Brand /></Link><button className="ibtn" aria-label="Найти" onClick={() => setFind(true)}><Glyph name="search" s="md" /></button></header>
      <main className="a-main">{children}</main>
      <nav className="tabs" aria-label="Меню">{main.map((x) => <Link key={x.href} href={x.href} className={isOn(path, x.href) ? "on" : ""}><Glyph name={x.g} s="md" />{x.label}{!!x.n && <span className="badge">{x.n}</span>}<Wait /></Link>)}
        <a href="#more" role="button" className={rest.some((x) => isOn(path, x.href)) ? "on" : ""} onClick={(e) => { e.preventDefault(); setMore(true); }}><Glyph name="grid5" s="md" />Ещё</a></nav>
      {more && <Sheet title="Ещё" onClose={() => setMore(false)}><div className="a-more"><nav>{rest.map(link)}</nav>{state}{who}</div></Sheet>}
      {find && <Palette pages={all} onClose={() => setFind(false)} />}
      <Toaster /><Tips />
    </div>);
}

/** ⌘K: машины, заявки и разделы в одной строке поиска. */
function Palette({ pages, onClose }: { pages: Item[]; onClose: () => void }) {
  const r = useRouter(), [q, setQ] = useState(""), [res, setRes] = useState<{ q: string; cars: Hit[]; leads: Hit[]; ads: Hit[] }>({ q: "", cars: [], leads: [], ads: [] }), [i, setI] = useState(0), seq = useRef(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = q.trim(), k = ++seq.current;
    if (!s) { setRes({ q: "", cars: [], leads: [], ads: [] }); return; }
    const x = setTimeout(() => find(s).then((d) => { if (k === seq.current) setRes({ q: s, ...d }); }, () => {}), 140);
    return () => clearTimeout(x);
  }, [q]);
  const near = pages.filter((p) => p.label.toLowerCase().includes(q.trim().toLowerCase()));
  const list: (Hit & { g?: GlyphName; h: string })[] = [...res.leads.map((x) => ({ ...x, h: "Заявки", g: "tray" as const })), ...res.ads.map((x) => ({ ...x, h: "Объявления" })), ...res.cars.map((x) => ({ ...x, h: "Машины" })), ...near.map((p) => ({ href: p.href, title: p.label, sub: "", g: p.g, h: "Разделы" }))];
  useEffect(() => setI(0), [q, res]);
  useEffect(() => { box.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); }, [i]);
  const go = (h?: { href: string }) => { if (!h) return; onClose(); r.push(h.href); };
  return <Sheet title="Найти" onClose={onClose} cls="a-pal">
    <div className="qbox"><Glyph name="search" s="md" /><input autoFocus value={q} placeholder="Машина, номер, имя или телефон" aria-label="Что найти" onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI((i + 1) % Math.max(1, list.length)); } if (e.key === "ArrowUp") { e.preventDefault(); setI((i - 1 + list.length) % Math.max(1, list.length)); } if (e.key === "Enter") go(list[i]); }} /></div>
    <div className="a-hits" ref={box}>{list.map((x, k) => <div key={x.href + x.h}>{(!k || list[k - 1].h !== x.h) && <span className="a-h">{x.h}</span>}
      <button className={k === i ? "on" : ""} onPointerMove={() => setI(k)} onClick={() => go(x)}>{x.g ? <span className="ic"><Glyph name={x.g} s="sm" /></span> : <span className="ic">{x.ph ? <img src={x.ph} alt="" referrerPolicy="no-referrer" /> : <Glyph name="car" s="sm" />}</span>}<span>{x.title}{x.sub && <small>{x.sub}</small>}</span></button></div>)}
      {!list.length && (res.q === q.trim() ? <p className="dim">Ничего не нашлось. Попробуйте марку, номер машины или часть телефона.</p> : <p className="dim">Ищем</p>)}</div>
  </Sheet>;
}
