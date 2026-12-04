"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { DOT, accountsOn } from "@/lib/account";
import { DotWord, Glyph, type GlyphName } from "./dots";
import { Brand, Toaster } from "./ui";

const TABS: { href: string; label: string; g: GlyphName; key?: "fav" | "searches" }[] = [
  { href: "/", label: "Главная", g: "feed" },
  { href: "/cars/", label: "Каталог", g: "search" },
  { href: "/saved/", label: "Избранное", g: "heart", key: "fav" },
  { href: "/searches/", label: "Поиски", g: "bell", key: "searches" },
  { href: "/me/", label: "Профиль", g: "user" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const s = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [hide, setHide] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    const on = () => {
      const y = window.scrollY;
      setScrolled(y > 4);
      setHide(y > 240 && y > last.current + 4 ? true : y < last.current - 4 ? false : hide);
      last.current = y;
    };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  });
  const isOn = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.replace(/\/$/, "")));
  const count = (k?: "fav" | "searches") => (k === "fav" ? s.fav.length : k === "searches" ? s.searches.length : 0);
  const onCar = path.startsWith("/car/");

  return (
    <>
      <header className={`top ${scrolled ? "scrolled" : ""}`}>
        <div className="wrap">
          <Link href="/" aria-label="dot.avto — на главную"><Brand /></Link>
          <nav className="nav" aria-label="Разделы">
            {TABS.slice(1, 4).map((t) => (
              <Link key={t.href} href={t.href} className={isOn(t.href) ? "on" : ""} aria-current={isOn(t.href) ? "page" : undefined}>
                {t.label}{count(t.key) > 0 && <span className="cnt">{count(t.key)}</span>}
              </Link>))}
          </nav>
          <div className="end">
            {s.acct
              ? <Link href="/me/" className="btn ghost sm" aria-current={isOn("/me/") ? "page" : undefined} title={s.acct.user.email}><Glyph name="user" s="sm" />{s.acct.user.email.split("@")[0].slice(0, 14)}</Link>
              : <Link href={accountsOn ? `/login/?back=${encodeURIComponent(path)}` : "/me/"} className="btn ghost sm" aria-current={isOn("/me/") || isOn("/login/") ? "page" : undefined}><Glyph name="user" s="sm" />Войти</Link>}
          </div>
        </div>
      </header>
      {children}
      <Footer />
      <div className="pad-tabs" />
      <nav className={`tabs ${hide && !onCar ? "hide" : ""}`} aria-label="Меню" style={onCar ? { display: "none" } : undefined}>
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={isOn(t.href) ? "on" : ""} aria-current={isOn(t.href) ? "page" : undefined}>
            <Glyph name={t.g} s="md" />{t.label}
            {t.key === "fav" && count(t.key) > 0 && <span className="badge">{count(t.key)}</span>}
          </Link>))}
      </nav>
      <Toaster />
    </>
  );
}

const FOOT: { h: string; links: [string, string][] }[] = [
  { h: "каталог", links: [["Все машины", "/cars/"], ["Свежие за сутки", "/cars/?age=1"], ["Дешевле рынка", "/cars/?low=1&sort=deal"], ["Чистая краска", "/cars/?pz=1"], ["Почти новые", "/cars/?yFrom=2023&kmTo=30000"]] },
  { h: "модели", links: [["Gentra", "/cars/?md=Gentra"], ["Cobalt", "/cars/?md=Cobalt"], ["Nexia", "/cars/?md=Nexia"], ["Spark", "/cars/?md=Spark"], ["Malibu", "/cars/?md=Malibu"], ["Tracker", "/cars/?md=Tracker"]] },
  { h: "ваше", links: [["Избранное", "/saved/"], ["Поиски", "/searches/"], ["Профиль", "/me/"]] },
];
const FAMILY: [string, string][] = [["dot · goals", DOT], ["dot · notes", "https://dot-notes-silk.vercel.app"], ["dot · browser", `${DOT}/browser`]];

/** Подвал: разделы, семья dot и большой знак из точек. */
function Footer() {
  const mark = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { setLit(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="f-cols">
          <div className="f-about">
            <Brand />
            <p className="sm dim">Все объявления о продаже машин в Узбекистане — из Telegram-каналов и групп, а скоро и с сайтов. Одна машина — одна карточка, цена сравнивается с рынком. Контакты продавцов — только в оригинальных объявлениях.</p>
          </div>
          {FOOT.map((c) => (
            <nav key={c.h} className="f-col" aria-label={c.h}>
              <span className="lbl">{c.h}</span>
              {c.links.map(([l, h]) => <Link key={h} href={h}>{l}</Link>)}
            </nav>))}
          <nav className="f-col" aria-label="семья dot">
            <span className="lbl">семья dot</span>
            {FAMILY.map(([l, h]) => <a key={l} href={h} target="_blank" rel="noopener">{l}</a>)}
          </nav>
        </div>
        <div ref={mark} className={`f-mark ${lit ? "lit" : ""}`}><DotWord /></div>
        <div className="f-bottom"><span className="lbl">© 2026 dot</span><span className="lbl">Все машины. Одна лента.</span></div>
      </div>
    </footer>
  );
}
