"use client";
import Link from "next/link";
import { useState } from "react";
import { ApiError, accountsOn, api } from "@/lib/account";
import { type MyAd, RENEW_DAYS } from "@/lib/ad";
import { carHref, carName, fmt, fmtKm, plural } from "@/lib/data";
import { getLang, t } from "@/lib/i18n";
import { dropMine, patchMine, useMyAds } from "@/lib/myads";
import { shotUrl } from "@/lib/own";
import { store } from "@/lib/store";
import { DotLoader, Glyph } from "../dots";
import { Photo, Sheet, toast } from "../ui";

// Мои объявления: что с каждым сейчас и что можно сделать дальше.
const left = (a: MyAd) => (a.until ? Math.ceil((new Date(a.until).getTime() - Date.now()) / 864e5) : 0);
const old = (a: MyAd) => a.status === "live" && left(a) <= 0;
function state(a: MyAd): { k: string; text: string; sub: string } {
  const n = left(a);
  if (a.status === "review") return { k: "wait", text: t("На проверке"), sub: t("Посмотрим и откроем на сайте.") };
  if (a.status === "rejected") return { k: "bad", text: t("Не прошло проверку"), sub: a.reason ? t(a.reason) : "" };
  if (a.status === "sold") return { k: "off", text: t("Продана"), sub: "" };
  if (a.status === "hidden") return { k: "off", text: t("Скрыто с сайта"), sub: t("Видите только вы.") };
  return n <= 0 ? { k: "bad", text: t("Срок вышел"), sub: t("Продлите, если ещё продаёте.") } : { k: "on", text: t("На сайте"), sub: t("ещё {n} {u}", { n, u: plural(n, "день", "дня", "дней") }) };
}
const OK = { sold: "Отметили проданной", hide: "Скрыли с сайта", show: "Снова на сайте", renew: "Продлили на 30 дней" } as const;
type Act = keyof typeof OK;

function Item({ a, token, i }: { a: MyAd; token: string; i: number }) {
  const [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), s = state(a), name = `${carName({ ...a, t: "" })} ${a.y ?? ""}`;
  const fail = (e: unknown) => { if (e instanceof ApiError && e.status === 401) store.expire(); else toast(e instanceof ApiError && e.status === 0 ? "Нет связи с сервером" : "Не получилось. Обновите страницу и попробуйте ещё раз."); };
  const act = async (x: Act, undo?: Act) => {
    setBusy(true);
    try { patchMine((await api.actAd(token, a.id, x)).ad); toast(OK[x], undo && { label: "Вернуть", run: () => void act(undo) }); } catch (e) { fail(e); }
    setBusy(false);
  };
  const del = async () => { setBusy(true); try { await api.delAd(token, a.id); dropMine(a.id); toast("Объявление удалено"); } catch (e) { fail(e); setBusy(false); } };
  const b = (l: string, run: () => void, main = false) => <button key={l} className={`btn sm ${main ? "" : "ghost"}`} disabled={busy} onClick={run}>{t(l)}</button>;
  const edit = <Link key="e" href={`/sell/?id=${a.id}`} className={`btn sm ${a.status === "rejected" ? "" : "ghost"}`}>{t(a.status === "rejected" ? "Исправить" : "Изменить")}</Link>;
  const acts = a.status === "live" ? [...(left(a) <= RENEW_DAYS ? [b("Продлить на 30 дней", () => void act("renew"), true)] : []), b("Продана", () => void act("sold", old(a) ? undefined : "show")), edit, ...(old(a) ? [] : [b("Скрыть", () => void act("hide", "show"))])]
    : a.status === "hidden" ? [b("Показать на сайте", () => void act("show"), true), b("Продана", () => void act("sold")), edit] : a.status === "sold" ? [b("Ещё продаю", () => void act("show"))] : [edit];
  const body = <><div className="th"><Photo src={a.ph[0] ? shotUrl(a.ph[0], true) : null} alt="" /></div><div className="info"><b>{name}</b><span className="mono">{fmt(a.price ?? 0)} {a.cur === "usd" ? "$" : t("сум")}</span><span className="xs dim">{fmtKm(a.km)}</span></div></>;
  return (
    <article className={`my-r ${a.status === "sold" ? "gone" : ""}`} style={{ ["--i" as string]: i }}>
      {a.status === "live" && !old(a) ? <Link href={carHref(a.id)} className="my-c">{body}<Glyph name="right" s="sm" /></Link> : <div className="my-c">{body}</div>}
      <p className={`my-s k-${s.k}`}><i /><b>{s.text}</b>{s.sub && <span className="dim">{s.sub}</span>}</p>
      <div className="my-a">{acts}<button className="ibtn" disabled={busy} onClick={() => setAsk(true)} aria-label={t("Удалить объявление")} title={t("Удалить объявление")}><Glyph name="trash" s="sm" /></button></div>
      {ask && <Sheet title={t("Удалить объявление?")} onClose={() => setAsk(false)} foot={<><button className="btn ghost" onClick={() => setAsk(false)}>{t("Оставить")}</button><button className="btn" disabled={busy} onClick={() => void del()}>{t("Удалить")}</button></>}><p>{t("{x}: удалим вместе с фото. Вернуть не получится.", { x: name })}</p></Sheet>}
    </article>);
}

export default function My() {
  const { token, ads, err } = useMyAds(accountsOn);
  const on = ads?.filter((a) => a.status !== "sold") ?? [], sold = ads?.filter((a) => a.status === "sold") ?? [];
  const add = <Link href="/sell/" className="btn">{t("Подать объявление")}</Link>;
  return (
    <main className="wrap my" lang={getLang()}>
      <div className="page-h my-h"><h1 className="display">{t("Мои объявления")}</h1>{!!ads?.length && add}</div>
      {!token ? <section className="blank"><Glyph name="car" s="xl" /><p className="title">{t("Продаёте машину?")}</p><p className="sm dim">{t("Подайте объявление бесплатно. Войдите, если уже подавали: покажем, что с ним.")}</p><div className="sl-row">{add}<Link href="/login/?back=/my/" className="btn ghost">{t("Войти")}</Link></div></section>
        : !ads ? (err ? <section className="blank"><p className="title">{t("Нет связи с сервером")}</p><button className="btn" onClick={() => location.reload()}>{t("Обновить")}</button></section> : <div className="wait-c"><DotLoader /></div>)
        : !ads.length ? <section className="blank"><Glyph name="car" s="xl" /><p className="title">{t("Объявлений пока нет")}</p><p className="sm dim">{t("Понадобятся фото, цена и пробег. Черновик сохраняется сам.")}</p>{add}</section>
        : <><div className="stack">{on.map((a, i) => <Item key={a.id} a={a} token={token} i={i} />)}</div>
          {sold.length > 0 && <><div className="sec-h"><h2 className="h2">{t("Проданные")}</h2></div><div className="stack">{sold.map((a, i) => <Item key={a.id} a={a} token={token} i={i} />)}</div></>}</>}
    </main>);
}
