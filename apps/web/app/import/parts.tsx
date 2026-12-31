"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { fmt } from "@/lib/data";
import { getLang, t, useLang } from "@/lib/i18n";
import { type IRow, type Lead, sendLead } from "@/lib/import/feed";
import { AGE_L, iName, rangeOf } from "@/lib/import/labels";
import type { Rates, Turnkey } from "@/lib/import/types";
import { DotShare, Glyph, type Tone } from "../dots";
import { CarScene } from "../scene";
import { Photo, Sheet } from "../ui";

export const range = (c: IRow) => { const r = rangeOf(c); return r ? `${r.km ? "" : `${t("до")} `}${fmt(r.max)} ${t("км")}` : null; };

// узбекских названий месяцев в браузерах нет: выходит «M01 30»
const UZ_M = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
/** Когда машина приедет, если заказать сегодня: срок доставки задаёт владелец в админке. */
export function arrives([a, b]: [number, number]) {
  const d = (n: number) => { const x = new Date(Date.now() + n * 864e5); return getLang() === "uz" ? `${x.getDate()}-${UZ_M[x.getMonth()]}` : x.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }); };
  return t("{a} – {b}", { a: d(a), b: d(b) });
}

const num = (v: number) => String(v).replace(".", ",");
/** Из чего сложилась цена под ключ: строки дают ровно итог, точки показывают доли. Наведите на строку, и её доля загорится. */
export function Breakdown({ k, rates }: { k: Turnkey; rates: Rates }) {
  const [on, setOn] = useState<number | null>(null);
  const rows = ([
    ["a", t("Машина"), "", k.car],
    ["b", t("Доставка до Ташкента"), t("{a}–{b} дней", { a: rates.days[0], b: rates.days[1] }), k.delivery],
    k.dutyRow && ["c", t("Таможенная пошлина"), k.dutyRow.usdPerCc ? t("{a}% + {b} $ за см³", { a: k.dutyRow.pct, b: num(k.dutyRow.usdPerCc) }) : t("{a}%, возраст {b}", { a: k.dutyRow.pct, b: AGE_L[k.age] }), k.duty],
    ["d", t("НДС"), k.dutyRow ? t("12% от стоимости и пошлины") : t("12% от стоимости и доставки"), k.vat],
    k.util && ["e", t("Утилизационный сбор"), t("{n} БРВ", { n: k.utilBrv }), k.util],
    ["b", t("Таможенный сбор"), t("{n} БРВ", { n: num(k.feeBrv) }), k.clearanceFee],
  ] as ([Tone, string, string, number] | 0 | null)[]).filter(Boolean) as [Tone, string, string, number][];
  return (
    <div className="terms ibd" onPointerLeave={() => setOn(null)}>
      <DotShare parts={rows.map(([tone, , , v]) => ({ v, tone }))} n={72} on={on} />
      {rows.map(([tone, a, b, v], i) => <div key={a} className={`row ${on != null && on !== i ? "off" : ""}`} onPointerEnter={() => setOn(i)}><span className="t2"><i className={`sw-d t-${tone}`} /><span>{a}{b && <span className="xs dim">{b}</span>}</span></span><span className="tnum mono">{fmt(v)} $</span></div>)}
      <div className="row tot"><b>{t("Под ключ в Ташкенте")}</b><b className="num-s">{fmt(k.total)} $</b></div>
    </div>);
}

/** «+998 90 123 45 67»: номер сам встаёт по группам; чужой код страны не трогаем. */
export function fmtTel(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 15);
  if (!d || d === "99") return v.startsWith("+") || !d ? "+998 " : `+${d}`;
  if (!d.startsWith("998")) return d.length <= 3 && "998".startsWith(d) ? "+998 " : `+${d}`;
  return ["+998", d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean).join(" ") + (d.length === 3 ? " " : "");
}
const telOk = (v: string) => { const d = v.replace(/\D/g, ""); return d.startsWith("998") ? d.length === 12 : d.length >= 9; };

const ERR = { slow: "Слишком много заявок подряд. Попробуйте через час.", bad: "Проверьте имя и телефон.", net: "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз." } as Record<string, string>;
/** Заявка на машину: уходит в админку. Рядом — телефон и Telegram, если заданы там же. */
export function Ask({ c, photos, days, tg, phone, open, setOpen }: { c: IRow; photos: string; days: [number, number]; tg?: string; phone?: string; open: boolean; setOpen: (v: boolean) => void }) {
  const lang = useLang();
  const [st, setSt] = useState<"" | "busy" | "ok" | "slow" | "bad" | "net">(""), [miss, setMiss] = useState<"" | "name" | "phone">(""), [gone, setGone] = useState(false);
  const [f, setF] = useState({ name: "", phone: "+998 ", contact: "call" as Lead["contact"], message: "", site: "" });
  const nameRef = useRef<HTMLInputElement>(null), telRef = useRef<HTMLInputElement>(null);
  const close = () => { setOpen(false); if (st === "ok") { setSt(""); setGone(false); } };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (st === "busy") return;
    if (f.name.trim().length < 2) { setMiss("name"); nameRef.current?.focus(); return; }
    if (!telOk(f.phone)) { setMiss("phone"); telRef.current?.focus(); return; }
    setSt("busy");
    setSt((await sendLead({ ...f, name: f.name.trim(), car: c.id, lang })) as typeof st);
  };
  const title = `${iName(c)} ${c.y}`, text = t("Здравствуйте! Интересует {car}, номер {n}", { car: title, n: c.id });
  return <>
    {(tg || phone) && <div className="pair">
      {phone && <a className="btn ghost sm" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{t("Позвонить")}</a>}
      {tg && <a className="btn ghost sm" href={`https://t.me/${tg}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">Telegram</a>}</div>}
    {open && (st === "ok"
      ? <Sheet title={t("Заявка отправлена")} onClose={close} foot={<button className="btn" onClick={close}>{t("Хорошо")}</button>}>
        <div className="sent">
          <CarScene mode={gone ? "lit" : "go"} onGone={() => setGone(true)} max={11} />
          <p>{f.contact === "call" ? t("Менеджер позвонит на {phone} и расскажет о машине.", { phone: f.phone.replace(/ /g, "\u00a0") }) : t("Менеджер напишет на {phone} и расскажет о машине.", { phone: f.phone.replace(/ /g, "\u00a0") })}</p>
          <p className="sm dim">{title}. {t("Номер машины: {n}.", { n: c.id })}</p></div></Sheet>
      : <Sheet title={t("Заявка на машину")} onClose={close}
        foot={<button className="btn" type="submit" form="ask" disabled={st === "busy"}>{st === "busy" ? t("Отправляю") : t("Отправить заявку")}</button>}>
        <form id="ask" className="ask" onSubmit={send} noValidate>
          <div className="ask-c"><div className="ph"><Photo src={c.ph ? photos + c.ph : null} alt="" eager /></div>
            <div><b>{title}</b><span className="num-s">{fmt(c.k.total)} $</span><span className="xs dim">{t("Приедет {d}", { d: arrives(days) })}</span></div></div>
          <label className={`fld ${miss === "name" ? "err" : ""}`}><span>{miss === "name" ? t("Напишите, как к вам обращаться") : t("Ваше имя")}</span><input ref={nameRef} autoComplete="name" maxLength={80} value={f.name} aria-invalid={miss === "name"} onChange={(e) => { setMiss(""); setF({ ...f, name: e.target.value }); }} /></label>
          <label className={`fld ${miss === "phone" ? "err" : ""}`}><span>{miss === "phone" ? t("Допишите номер целиком") : t("Телефон")}</span><input ref={telRef} className="tnum" type="tel" autoComplete="tel" maxLength={24} value={f.phone} aria-invalid={miss === "phone"} onChange={(e) => { setMiss(""); setF({ ...f, phone: fmtTel(e.target.value) }); }} /></label>
          <div className="seg" role="radiogroup" aria-label={t("Как связаться")}>{([["call", t("Звонок")], ["telegram", "Telegram"], ["whatsapp", "WhatsApp"]] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={f.contact === k} className={f.contact === k ? "on" : ""} onClick={() => setF({ ...f, contact: k })}>{l}</button>)}</div>
          <label className="fld"><span>{t("Вопрос, если есть")}</span><input maxLength={500} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
          <input className="vh" tabIndex={-1} aria-hidden autoComplete="off" name="site" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} />
          {ERR[st] && <p className="sm ask-e" role="alert">{t(ERR[st])}</p>}
          <p className="xs dim">{t("Отправляя заявку, вы соглашаетесь, что мы сохраним имя и телефон, чтобы связаться с вами по этой машине.")}</p></form></Sheet>)}
  </>;
}

export function Soon() {
  return (
    <main className="wrap soon">
      <CarScene mode="lit" />
      <h1 className="display">{t("Машины из Китая скоро появятся")}</h1>
      <p className="dim imp-lead">{t("Готовим каталог с ценой под ключ в Ташкенте.")}</p>
      <Link href="/cars/" className="btn">{t("Машины в Узбекистане")}</Link>
    </main>);
}
/** Ссылка на машину, которой в каталоге больше нет. */
export function Gone() {
  return (
    <main className="wrap" style={{ maxWidth: 560 }}><section className="blank" style={{ marginTop: 32 }}><Glyph name="car" s="xl" />
      <p className="title" style={{ margin: 0 }}>{t("Этой машины больше нет в каталоге")}</p>
      <p className="sm dim" style={{ margin: 0 }}>{t("Её купили, или она стала старше, чем разрешено ввозить.")}</p>
      <Link href="/import/" className="btn">{t("Машины из Китая")}</Link></section></main>);
}
