"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Glyph, type GlyphName } from "./dots";
import { Brand, Toaster } from "./ui";

const TABS: { href: string; label: string; g: GlyphName; key?: "fav" | "searches" }[] = [
  { href: "/", label: "Главная", g: "feed" },
  { href: "/cars/", label: "Каталог", g: "search5" },
  { href: "/saved/", label: "Избранное", g: "heart5", key: "fav" },
  { href: "/searches/", label: "Поиски", g: "bell5", key: "searches" },
  { href: "/me/", label: "Профиль", g: "user5" },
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
            <Link href="/me/" className="btn ghost sm" aria-current={isOn("/me/") ? "page" : undefined}><Glyph name="user5" size={2.6} gap={1.4} />Войти</Link>
          </div>
        </div>
      </header>
      {children}
      <footer className="foot">
        <div className="wrap">
          <Brand />
          <p className="sm dim" style={{ margin: 0, maxWidth: 560 }}>Все объявления о продаже машин в Узбекистане — из Telegram-каналов и групп, а скоро и с сайтов. Одна машина — одна карточка, цена сравнивается с рынком. Контакты продавцов — только в оригинальных объявлениях.</p>
          <div className="cols"><span className="lbl">© 2026 dot</span><span className="lbl">Все машины. Одна лента.</span></div>
        </div>
      </footer>
      <div className="pad-tabs" />
      <nav className={`tabs ${hide && !onCar ? "hide" : ""}`} aria-label="Меню" style={onCar ? { display: "none" } : undefined}>
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={isOn(t.href) ? "on" : ""} aria-current={isOn(t.href) ? "page" : undefined}>
            <Glyph name={t.g} size={3.4} gap={1.6} />{t.label}
            {t.key === "fav" && count(t.key) > 0 && <span className="badge">{count(t.key)}</span>}
          </Link>))}
      </nav>
      <Toaster />
    </>
  );
}
