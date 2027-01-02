"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ID_PAGE, type User, accountsOn, callOf } from "@/lib/account";
import { carName, fmt } from "@/lib/data";
import { type Lang, setLang, t, useLang } from "@/lib/i18n";
import { adState, useMyAds } from "@/lib/myads";
import { shotUrl } from "@/lib/own";
import { type Acct, type Settings, type Snap, store, sync, useStore } from "@/lib/store";
import { Glyph, type GlyphName } from "../dots";
import { CarScene } from "../scene";
import { Face, Photo, Sheet, toast } from "../ui";

function Row<T extends string>({ name, value, opts, onPick }: { name: string; value: T; opts: [T, string][]; onPick: (v: T) => void }) {
  return <div className="me-row"><span>{t(name)}</span><div className="seg" role="radiogroup" aria-label={t(name)}>
    {opts.map(([k, l]) => <button key={k} role="radio" aria-checked={value === k} className={value === k ? "on" : ""} onClick={() => onPick(k)}>{t(l)}</button>)}</div></div>;
}

/** Всё сохраняется само, поэтому обычно здесь одна спокойная строка. Кнопка появляется, только когда нужна помощь. */
function State({ a }: { a: Acct }) {
  const [k, text] = a.expired ? ["bad", "Сеанс закончился. Изменения ждут на этом устройстве."] : a.err && a.ops.length ? ["bad", "Нет связи. Изменения отправим, когда она появится."] : !a.synced || a.ops.length ? ["wait", "Сохраняем в аккаунт"] : ["on", "Всё сохранено в аккаунте"];
  return <p className={`my-s k-${k}`} role="status"><i /><span>{t(text)}</span>{a.expired ? <Link className="link u" href="/login/?back=/me/">{t("Войти снова")}</Link> : k === "bad" && <button className="link u" onClick={() => void sync()}>{t("Повторить")}</button>}</p>;
}

function Ads({ signed }: { signed: boolean }) {
  const mine = useMyAds(accountsOn), on = mine.ads?.filter((a) => a.status !== "sold") ?? [];
  if (signed && on.length) return (
    <section className="panel me-ads">
      <Link href="/my/" className="me-h2"><h2 className="h2">{t("Мои объявления")}</h2><span className="sm dim">{on.length > 3 ? t("Все {n}", { n: on.length }) : ""}<Glyph name="right" s="sm" /></span></Link>
      <div className={`me-list ${on.length === 1 ? "one" : ""}`}>{on.slice(0, 3).map((a) => { const s = adState(a); return (
        <Link href="/my/" key={a.id} className="me-ad"><span className="th"><Photo src={a.ph[0] ? shotUrl(a.ph[0], on.length > 1) : null} alt="" /></span>
          <span className="info"><b>{carName({ ...a, t: "" })} {a.y}</b><span className="mono">{fmt(a.price ?? 0)} {a.cur === "usd" ? "$" : t("сум")}</span></span>
          <span className={`my-s k-${s.k}`}><i />{s.text}</span></Link>); })}</div>
      <Link href="/sell/" className="btn">{t("Подать объявление")}</Link>
    </section>);
  return (
    <section className="panel me-ads new">
      <CarScene className="me-sc" />
      <div><h2 className="h">{t("Продаёте машину?")}</h2><p className="sm">{t("Объявление бесплатное. Подскажем цену по рынку и покажем машину всем, кто ищет такую.")}</p></div>
      <div className="sl-row"><Link href="/sell/" className="btn">{t("Подать объявление")}</Link><Link href="/price/" className="btn ghost">{t("Узнать цену")}</Link>{signed && !!mine.ads?.length && <Link href="/my/" className="btn ghost">{t("Мои объявления")}</Link>}</div>
    </section>);
}

/** Плитка-счётчик: число точками и последние машины. */
function Tile({ href, name, n, shots, lines, none }: { href: string; name: string; n: number; shots?: Snap[]; lines?: string[]; none: string }) {
  return (
    <Link href={href} className={`panel me-t ${n ? "" : "zero"}`}>
      <span className="me-h2"><span>{t(name)}</span><Glyph name="right" s="sm" /></span>
      <b className="num">{fmt(n)}</b>
      {!n ? <span className="sm dim">{t(none)}</span>
        : shots ? <span className="me-th">{shots.slice(0, 4).map((s) => <span className="th" key={s.id}><Photo src={s.ph} alt="" /></span>)}</span>
          : <span className="me-ln">{lines!.slice(0, 2).map((l, i) => <span key={i}>{l}</span>)}</span>}
    </Link>);
}

/** Аккаунт dot ID: всё, что человек меняет о себе, меняется там. Вернулся на вкладку — показываем новое. */
function DotId({ u }: { u: User }) {
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") void store.whoami(); };
    go();
    document.addEventListener("visibilitychange", go);
    return () => document.removeEventListener("visibilitychange", go);
  }, []);
  const rows: [string, string, string, string][] = [
    [ID_PAGE.profile, "Имя и фото", u.name ?? "", u.name ? (u.photo ? "" : "Добавить фото") : "Добавить имя"],
    [ID_PAGE.signin, "Ник", u.nick ? `@${u.nick}` : "", u.nick ? "" : "Придумать ник"],
    [ID_PAGE.signin, "Почта и пароль", u.email, ""],
    [ID_PAGE.where, "Где вы вошли", t("Устройства"), ""],
  ];
  return (
    <section className="panel me-id">
      <div className="me-id-t"><svg viewBox="0 0 40 40" aria-hidden><rect width="40" height="40" rx="9" /><circle cx="20" cy="20" r="12" /></svg>
        <div><h2 className="h2">{t("Аккаунт dot ID")}</h2><p className="sm">{t("Один для goals, notes, browser, avto и forms. Имя и фото меняются сразу во всех.")}</p></div>
        <a className="btn" href={ID_PAGE.home} target="_blank" rel="noopener">{t("Управлять аккаунтом")}</a></div>
      <div className="me-id-l">{rows.map(([href, name, val, add]) => <a key={name} href={href} target="_blank" rel="noopener"><span>{t(name)}</span>{val && <b>{val}</b>}{add && <em>{t(add)}</em>}<Glyph name="ext" s="xs" /></a>)}</div>
    </section>);
}

const plain = (s: string) => s.trim().toLowerCase().replace(/[ʻʼ'’‘`"«»]/g, "").replace(/ö/g, "o").replace(/ç/g, "ch").replace(/ş/g, "sh");
/** Удаление всего навсегда: показываем, что именно пропадёт, и просим написать слово. Случайным нажатием не сделать. */
function Wipe({ a, ads, onClose }: { a: Acct; ads: number; onClose: () => void }) {
  const me = useStore(), [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), word = t("удалить"), ok = plain(v) === plain(word) || plain(v) === "удалить";
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true); setErr("");
    try { await store.wipe(); onClose(); toast("Данные удалены"); } catch { setErr(t("Не получилось удалить. Проверьте интернет и попробуйте ещё раз.")); setBusy(false); }
  };
  const all: [GlyphName, string, number][] = [["car", "Объявления с фото", ads], ["heart", "Избранное", me.fav.length], ["bell", "Поиски", me.searches.length], ["clock", "Просмотренные", me.recent.length]];
  return (
    <Sheet title={t("Удалить данные?")} onClose={() => { if (!busy) onClose(); }} foot={<><button className="btn ghost" disabled={busy} onClick={onClose}>{t("Оставить")}</button><button className="btn red" disabled={!ok || busy} onClick={() => void go()}>{busy ? t("Удаляем") : t("Удалить навсегда")}</button></>}>
      <div className="me-del">
        <p>{t("Пропадёт на всех устройствах, вернуть не получится. Аккаунт dot ID останется.")}</p>
        <ul>{all.map(([g, l, n]) => <li key={l} className={n ? "" : "dim"}><Glyph name={g} s="sm" /><span>{t(l)}</span><b className="num-s">{fmt(n)}</b></li>)}</ul>
        <form noValidate onSubmit={(e) => { e.preventDefault(); void go(); }}><label className="fld"><span>{t("Чтобы подтвердить, напишите «{w}»", { w: word })}</span><input value={v} disabled={busy} maxLength={20} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setV(e.target.value)} /></label></form>
        {err && <p className="sm sl-err" role="alert">{err}</p>}
        <p className="xs dim">{a.user.email}</p>
      </div>
    </Sheet>);
}

export default function Me() {
  const me = useStore(), a = me.acct, s = me.settings, lang = useLang(), mine = useMyAds(accountsOn);
  const [ask, setAsk] = useState(false), [out, setOut] = useState(false);
  return (
    <main className="wrap me">
      <header className="me-top">
        {a ? <a className="me-f" href={ID_PAGE.profile} target="_blank" rel="noopener" aria-label={t("Имя и фото")} data-tip={t(a.user.photo ? "Сменить фото" : "Добавить фото")}><Face of={a.user.email} photo={a.user.photo} s={128} /></a> : <span className="me-no"><Glyph name="user" s="lg" /></span>}
        <div>{a ? <><h1 className="display">{callOf(a.user) || t("Профиль")}</h1>{a.user.name && a.user.nick && <p className="dim">@{a.user.nick}</p>}{!a.user.name && !a.expired && <p><a className="link u" href={ID_PAGE.profile} target="_blank" rel="noopener">{t("Добавить имя")}</a></p>}<State a={a} /></>
          : <><h1 className="display">{t("Профиль")}</h1><p className="dim">{accountsOn ? t("Войдите, и избранное с поисками будут на всех ваших устройствах. Сейчас они только на этом.") : t("Вход появится скоро")}</p></>}</div>
        {a ? <button className="btn ghost sm" disabled={out} onClick={() => { setOut(true); void store.signOut().finally(() => setOut(false)); }}>{t("Выйти")}</button>
          : accountsOn && <Link href="/login/?back=/me/" className="btn">{t("Войти с dot ID")}</Link>}
      </header>
      <div className="me-g">
        {accountsOn && <Ads signed={!!a && !a.expired} />}
        <Tile href="/saved/" name="Избранное" n={me.fav.length} shots={me.fav} none="Нажмите на сердце на карточке машины." />
        <Tile href="/searches/" name="Поиски" n={me.searches.length} lines={me.searches.map((x) => x.name)} none="Сохраните поиск, и мы покажем новые машины." />
        <Tile href="/saved/?v=recent" name="Просмотренные" n={me.recent.length} shots={me.recent} none="Здесь появятся машины, которые вы открывали." />
      </div>
      {a && !a.expired && <DotId u={a.user} />}
      <section className="me-set"><h2 className="h2">{t("Настройки")}</h2>
        <Row<Lang> name="Язык" value={lang} opts={[["ru", "Русский"], ["uz", "Özbekça"]]} onPick={(l) => setLang(l)} />
        <Row name="Цены" value={s.cur} opts={[["usd", "в долларах"], ["uzs", "в сумах"]]} onPick={(cur) => store.setSettings({ cur })} />
        <Row<Settings["theme"]> name="Тема" value={s.theme} opts={[["system", "как в системе"], ["light", "светлая"], ["dark", "тёмная"]]} onPick={(theme) => store.setSettings({ theme })} />
      </section>
      {a && !a.expired && <section className="me-set"><h2 className="h2">{t("Данные")}</h2>
        <div className="me-row"><span>{t("Удалить мои данные")}<small>{t("Объявления, избранное, поиски и история. Аккаунт dot ID останется.")}</small></span><button className="btn ghost sm" onClick={() => setAsk(true)}>{t("Удалить")}</button></div></section>}
      <p className="sm dim me-abt">{t("dot.avto собирает объявления о продаже машин из Telegram-каналов, групп и сайтов Узбекистана и принимает их от самих продавцов. Мы не продаём машины: номер берём из объявления, и если продавец его удалит, он пропадёт и у нас.")}</p>
      {ask && a && <Wipe a={a} ads={mine.ads?.length ?? 0} onClose={() => setAsk(false)} />}
    </main>
  );
}
