"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Glyph, type GlyphName } from "@/app/dots";
import { Brand, Sheet, Tips, Toaster } from "@/app/ui";
import { ROLE, nameOf } from "../lib/labels";
import { type Found, type Hit, find, leave } from "./actions";
import { Face, Wait } from "./ui";

type Item = { href: string; label: string; g: GlyphName; n?: number; /** эти страницы — часть раздела */ also?: string[]; /** как назвать вкладку браузера */ title?: string; exact?: boolean; live?: boolean };
type Group = { h: string; items: Item[] };
export type Counts = { ads: number; sold: number; asks: number; leads: number };
type Who = { email: string; role: string; areas: string[]; name: string | null; photo: string | null };
const isOn = (path: string, x: Item) => (x.exact ? path === x.href : path.startsWith(x.href)) || !!x.also?.some((a) => path.startsWith(a));

/** Меню: своя площадка первой, машины из Китая рядом, общее управление внизу. */
function menu(me: Who, k: Counts, open: boolean): Group[] {
  const own = me.role === "owner", only = (x: Item): Item[] => (own ? [x] : []);
  const local: Group = { h: "Площадка", items: [
    { href: "/cars/", label: "Машины", g: "car" }, { href: "/ads/", label: "Объявления", g: "doc", n: k.ads },
    { href: "/sold/", label: "На разбор", g: "tray", n: k.sold + k.asks, also: ["/removals/"] }, ...only({ href: "/sources/", label: "Источники", g: "feed" }),
    ...only({ href: "/people/", label: "Люди", g: "user" }), { href: "/checks/", label: "Проверки в боте", g: "chat" }] };
  const china: Group = { h: "Из Китая", items: [
    { href: "/import/", label: "Раздел", g: "grid5", exact: true, title: "Из Китая", live: open }, { href: "/leads/", label: "Заявки", g: "phone", n: k.leads },
    { href: "/import/cars/", label: "Машины", g: "car", title: "Машины из Китая" }, ...only({ href: "/import/price/", label: "Наценка", g: "percent" }), ...only({ href: "/import/settings/", label: "Условия ввоза", g: "gear" })] };
  return [...(me.areas.includes("local") ? [{ h: "", items: [{ href: "/", label: "Обзор", g: "bars" as const, exact: true }] }, local] : []), ...(me.areas.includes("import") ? [china] : []),
    ...(own ? [{ h: "Управление", items: [{ href: "/settings/", label: "Настройки", g: "sliders" as const }, { href: "/team/", label: "Команда", g: "team" as const }, { href: "/log/", label: "Журнал", g: "clock" as const }] }] : [])];
}

export function Shell({ me, counts, open, site, children }: { me: Who; counts: Counts; open: boolean; site: string; children: React.ReactNode }) {
  const path = usePathname(), [find, setFind] = useState(false), [more, setMore] = useState(false);
  const groups = menu(me, counts, open), all = groups.flatMap((g) => g.items), cur = all.find((x) => isOn(path, x)), sum = counts.ads + counts.sold + counts.asks + counts.leads;
  // телефон: главное под рукой, остальное — в «Ещё» теми же группами
  const at = (...h: string[]) => h.flatMap((x) => all.filter((y) => y.href === x)), tabs = me.areas.includes("local") ? at("/", "/cars/", "/ads/", me.areas.includes("import") ? "/leads/" : "/sold/") : at("/import/", "/leads/", "/import/cars/");
  const left = all.filter((x) => !tabs.includes(x)), wait = left.reduce((a, x) => a + (x.n ?? 0), 0);
  useEffect(() => { setMore(false); }, [path]);
  useEffect(() => { document.title = `${sum ? `(${sum}) ` : ""}${cur?.title ?? cur?.label ?? "Админка"} · dot.avto`; });
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if ((e.key.toLowerCase() === "k" || e.key.toLowerCase() === "л") && (e.metaKey || e.ctrlKey) || (e.key === "/" && !typing)) { e.preventDefault(); setFind(true); }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const link = (x: Item) => <Link key={x.href} href={x.href} className={x === cur ? "on" : ""} aria-current={x === cur ? "page" : undefined}><Glyph name={x.g} s="md" />{x.label}{!!x.n && <span className="n">{x.n}</span>}{x.live != null && <small className={x.live ? "live" : ""}>{x.live ? "открыт" : "закрыт"}</small>}<Wait /></Link>;
  const nav = (gs: Group[]) => <nav aria-label="Разделы">{gs.map((g) => <div key={g.h} role="group" aria-label={g.h || undefined}>{g.h && <span className="h">{g.h}</span>}{g.items.map(link)}</div>)}</nav>;
  const who = <div className="a-who"><Face of={me.email} photo={me.photo} /><span>{nameOf(me)}<small>{ROLE[me.role]}</small></span><form action={leave}><button className="link">Выйти</button></form></div>;
  return (
    <div className="adm">
      <aside className="a-rail">
        <div className="a-top"><Link href="/" aria-label="Обзор"><Brand /></Link><a className="ibtn" href={site} target="_blank" rel="noopener" aria-label="Открыть сайт" data-tip="Открыть сайт"><Glyph name="ext" s="sm" /></a></div>
        <button className="a-find" onClick={() => setFind(true)}><Glyph name="search" s="sm" />Найти<kbd>⌘K</kbd></button>
        {nav(groups)}
        <div className="a-foot">{who}</div>
      </aside>
      <header className="a-mob"><Link href="/" aria-label="Обзор"><Brand /></Link><button className="ibtn" aria-label="Найти" onClick={() => setFind(true)}><Glyph name="search" s="md" /></button></header>
      <main className="a-main">{children}</main>
      <nav className="tabs" aria-label="Меню">{tabs.map((x) => <Link key={x.href} href={x.href} className={x === cur ? "on" : ""}><Glyph name={x.g} s="md" />{x.label}{!!x.n && <span className="badge">{x.n}</span>}<Wait /></Link>)}
        <a href="#more" role="button" className={cur && left.includes(cur) ? "on" : ""} onClick={(e) => { e.preventDefault(); setMore(true); }}><Glyph name="list" s="md" />Ещё{wait > 0 && <span className="badge">{wait}</span>}</a></nav>
      {more && <Sheet title="Все разделы" onClose={() => setMore(false)}><div className="a-more">{nav(groups)}<a className="a-site" href={site} target="_blank" rel="noopener"><Glyph name="ext" s="md" />Открыть сайт</a>{who}</div></Sheet>}
      {find && <Palette pages={all} onClose={() => setFind(false)} />}
      <Toaster /><Tips />
    </div>);
}

const NONE: Found = { local: [], cars: [], leads: [], ads: [], people: [] };
/** ⌘K: машины, объявления, заявки, люди и разделы в одной строке поиска. */
function Palette({ pages, onClose }: { pages: Item[]; onClose: () => void }) {
  const r = useRouter(), [q, setQ] = useState(""), [res, setRes] = useState<{ q: string } & Found>({ q: "", ...NONE }), [i, setI] = useState(0), seq = useRef(0), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = q.trim(), k = ++seq.current;
    if (!s) { setRes({ q: "", ...NONE }); return; }
    const x = setTimeout(() => find(s).then((d) => { if (k === seq.current) setRes({ q: s, ...d }); }, () => {}), 160);
    return () => clearTimeout(x);
  }, [q]);
  const near = pages.filter((p) => (p.title ?? p.label).toLowerCase().includes(q.trim().toLowerCase())), put = (h: string, xs: Hit[], g?: GlyphName) => xs.map((x) => ({ ...x, h, g }));
  const list: (Hit & { g?: GlyphName; h: string })[] = [...put("Заявки", res.leads, "phone"), ...put("Объявления", res.ads), ...put("Машины", res.local), ...put("Машины из Китая", res.cars), ...put("Люди", res.people, "user"), ...near.map((p) => ({ href: p.href, title: p.title ?? p.label, sub: "", g: p.g, h: "Разделы" }))];
  useEffect(() => setI(0), [q, res]);
  useEffect(() => { box.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" }); }, [i]);
  const go = (h?: { href: string }) => { if (!h) return; onClose(); r.push(h.href); };
  return <Sheet title="Найти" onClose={onClose} cls="a-pal">
    <div className="qbox"><Glyph name="search" s="md" /><input autoFocus value={q} placeholder="Машина, ссылка, имя или телефон" aria-label="Что найти" onChange={(e) => setQ(e.target.value)}
      onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI((i + 1) % Math.max(1, list.length)); } if (e.key === "ArrowUp") { e.preventDefault(); setI((i - 1 + list.length) % Math.max(1, list.length)); } if (e.key === "Enter") go(list[i]); }} /></div>
    <div className="a-hits" ref={box}>{list.map((x, k) => <div key={x.href + x.h}>{(!k || list[k - 1].h !== x.h) && <span className="a-h">{x.h}</span>}
      <button className={k === i ? "on" : ""} onPointerMove={() => setI(k)} onClick={() => go(x)}>{x.g ? <span className="ic"><Glyph name={x.g} s="sm" /></span> : <span className="ic">{x.ph ? <img src={x.ph.split("#")[0]} alt="" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} /> : <Glyph name="car" s="sm" />}</span>}<span>{x.title}{x.sub && <small>{x.sub}</small>}</span></button></div>)}
      {!list.length && (res.q === q.trim() ? <p className="dim">Ничего не нашлось. Попробуйте марку, ссылку на машину или часть телефона.</p> : <p className="dim">Ищем</p>)}</div>
  </Sheet>;
}
