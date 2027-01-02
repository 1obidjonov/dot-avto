"use client";
import { getLang, initLang, setLang, LANG_KEY, t, useLang } from "@/lib/i18n";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { DOCS } from "@/lib/legal";
import { called, seen } from "@/lib/hit";
import { CHECK_BOT, DOT, accountsOn, callOf } from "@/lib/account";
import { Glyph, type GlyphName } from "./dots";
import { Brand, Face, Tips, Toaster } from "./ui";

const TABS: { href: string; label: string; g: GlyphName; key?: "fav" | "searches" }[] = [
  { href: "/", label: "Главная", g: "feed" },
  { href: "/cars/", label: "Каталог", g: "search" },
  { href: "/saved/", label: "Избранное", g: "heart", key: "fav" },
  { href: "/me/", label: "Профиль", g: "user" },
];
const SEARCHES: (typeof TABS)[number] = { href: "/searches/", label: "Поиски", g: "bell", key: "searches" };
/** Подача объявления есть только там, где включён вход. */
const SELL: (typeof TABS)[number] = { href: "/sell/", label: "Продать", g: "plus" };
/** Телефон: «Продать» посередине, поиски — в избранном и профиле. Компьютер: в шапке без главной и профиля. */
const PHONE = accountsOn ? [...TABS.slice(0, 2), SELL, ...TABS.slice(2)] : [...TABS.slice(0, 3), SEARCHES, TABS[3]];
const DESK = [...TABS.slice(1, 3), SEARCHES];

/** В разделе «Из Китая» меню то же, только первым стоит сам раздел. */
const IMPORT_TABS: typeof TABS = [
  { href: "/import/", label: "Из Китая", g: "car" },
  { href: "/cars/", label: "В Узбекистане", g: "search" },
  { href: "/saved/", label: "Избранное", g: "heart", key: "fav" },
  { href: "/searches/", label: "Поиски", g: "bell", key: "searches" },
];

/** Рус / Öz: выбор хранится на устройстве, интерфейс перерисовывается целиком. */
function LangSwitch() {
  const l = useLang();
  return (
    <div className="lang" role="radiogroup" aria-label="Язык / Til">
      <button role="radio" aria-checked={l === "ru"} className={l === "ru" ? "on" : ""} onClick={() => setLang("ru")}>Рус</button>
      <button role="radio" aria-checked={l === "uz"} className={l === "uz" ? "on" : ""} onClick={() => setLang("uz")}>Öz</button>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  // с поиска пришли на узбекскую страницу, а язык ещё не выбирали — и меню показываем по-узбекски
  useEffect(() => { let own = true; try { own = !!localStorage.getItem(LANG_KEY); } catch { /* нет доступа */ } if (!own && location.pathname.startsWith("/narxi/")) setLang("uz", false); else initLang(); }, []);
  const lang = useLang(), path = usePathname();
  useEffect(() => { document.addEventListener("click", called, true); return () => document.removeEventListener("click", called, true); }, []);
  useEffect(() => seen(path), [path]);
  return <Frame key={lang}>{children}</Frame>;
}

function Frame({ children }: { children: React.ReactNode }) {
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
  const imp = path.startsWith("/import"), tabs = imp ? IMPORT_TABS : PHONE;
  const isOn = (href: string) => (href === "/import/" ? imp : href === "/" ? path === "/" : href === "/me/" ? path.startsWith("/me") || path.startsWith("/my") : path.startsWith(href.replace(/\/$/, "")));
  const count = (k?: "fav" | "searches") => (k === "fav" ? s.fav.length : k === "searches" ? s.searches.length : 0);
  const onCar = path.startsWith("/car/") || path.startsWith("/import/car/") || path.startsWith("/sell/"); // внизу своя панель

  return (
    <>
      <header className={`top ${scrolled ? "scrolled" : ""}`}>
        <div className="wrap">
          <Link href="/" aria-label={t("dot.avto — на главную")}><Brand /></Link>
          <nav className="nav" aria-label={t("Разделы")}>
            {(imp ? tabs : DESK).map((x) => (
              <Link key={x.href} href={x.href} className={isOn(x.href) ? "on" : ""} aria-current={isOn(x.href) ? "page" : undefined}>
                {t(x.label)}{count(x.key) > 0 && <span className="cnt">{count(x.key)}</span>}
              </Link>))}
          </nav>
          <div className="end">
            <LangSwitch />
            {accountsOn && !path.startsWith("/sell/") && <Link href="/sell/" className="btn sm t-sell"><Glyph name="plus" s="xs" />{t("Подать объявление")}</Link>}
            {s.acct
              ? <Link href="/me/" className="btn ghost sm" aria-current={isOn("/me/") ? "page" : undefined} data-tip={s.acct.user.email}>{s.acct.user.photo ? <Face of={s.acct.user.email} photo={s.acct.user.photo} s={22} /> : <Glyph name="user" s="sm" />}{(s.acct.user.name?.split(" ")[0] || callOf(s.acct.user) || t("Профиль")).slice(0, 14)}</Link>
              : <Link href={accountsOn ? `/login/?back=${encodeURIComponent(path)}` : "/me/"} className="btn ghost sm" aria-current={isOn("/me/") || isOn("/login/") ? "page" : undefined}><Glyph name="user" s="sm" />{t("Войти")}</Link>}
          </div>
        </div>
      </header>
      {children}
      {path !== "/" && !path.startsWith("/sell/") && <Footer />}{/* главная бесконечная: подвала у неё нет */}
      <div className="pad-tabs" />
      <nav className={`tabs ${hide && !onCar ? "hide" : ""}`} aria-label={t("Меню")} style={onCar ? { display: "none" } : undefined}>
        {tabs.map((x) => (
          <Link key={x.href} href={x.href} className={`${isOn(x.href) ? "on" : ""} ${x.href === "/sell/" ? "add" : ""}`} aria-current={isOn(x.href) ? "page" : undefined}>
            {x.href === "/sell/" ? <span><Glyph name={x.g} s="sm" /></span> : <Glyph name={x.g} s="md" />}{t(x.label)}
            {x.key === "fav" && count(x.key) > 0 && <span className="badge">{count(x.key)}</span>}
          </Link>))}
      </nav>
      <Toaster /><Tips />
    </>
  );
}

const FOOT: { h: string; links: [string, string][] }[] = [
  { h: "каталог", links: [["Все машины", "/cars/"], ["Свежие за сутки", "/cars/?age=1"], ["Дешевле рынка", "/cars/?low=1&sort=deal"], ["Чистая краска", "/cars/?pz=1"], ["Почти новые", "/cars/?yFrom=2023&kmTo=30000"]] },
  { h: "модели", links: [["Gentra", "/cars/?md=Gentra"], ["Cobalt", "/cars/?md=Cobalt"], ["Nexia", "/cars/?md=Nexia"], ["Spark", "/cars/?md=Spark"], ["Malibu", "/cars/?md=Malibu"], ["Tracker", "/cars/?md=Tracker"], ["Цены по моделям", "/cena/"]] },
  { h: "ваше", links: [["Избранное", "/saved/"], ["Поиски", "/searches/"], ["Мои объявления", "/my/"], ["Подать объявление", "/sell/"], ["Сколько стоит моя", "/price/"], ["Проверить объявление", CHECK_BOT], ["Профиль", "/me/"]] },
];
const FAMILY: [string, string][] = [["dot notes", "https://dot-notes-silk.vercel.app"], ["dot browser", "https://getdotbrowser.vercel.app"], ["dot forms", "https://dot-forms.vercel.app"], ["dot ID", DOT]];

/** Подвал, всегда чёрный: разделы и семья dot. */
function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="f-cols">
          <div className="f-about">
            <Brand />
            <p className="sm dim">{t("Объявления о продаже машин в Узбекистане — из Telegram-каналов, групп, с сайтов и от самих продавцов. Одна машина — одна карточка, цена сравнивается с рынком.")}</p>
          </div>
          {FOOT.map((c) => (
            <nav key={c.h} className="f-col" aria-label={t(c.h)}>
              <span className="lbl">{t(c.h)}</span>
              {c.links.map(([l, h]) => <Link key={h} href={h === "/cena/" && getLang() === "uz" ? "/narxi/" : h}>{t(l)}</Link>)}
            </nav>))}
          <nav className="f-col" aria-label={t("семья dot")}>
            <span className="lbl">{t("семья dot")}</span>
            {FAMILY.map(([l, h]) => <a key={l} href={h} target="_blank" rel="noopener">{l}</a>)}
          </nav>
        </div>
        <nav className="f-legal" aria-label={t("Документы")}>{DOCS.map(([k, n]) => <Link key={k} href={`/legal/${k}/`}>{t(n)}</Link>)}<Link href="/remove/">{t("Убрать объявление")}</Link></nav>
      </div>
    </footer>
  );
}
