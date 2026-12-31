"use client";
import Link from "next/link";
import { useState } from "react";
import { fmt } from "@/lib/data";
import { t, useLang } from "@/lib/i18n";
import { type IRow, type Lead, sendLead } from "@/lib/import/feed";
import { iName, rangeOf } from "@/lib/import/labels";
import type { Rates, Turnkey } from "@/lib/import/types";
import { Glyph } from "../dots";
import { Sheet } from "../ui";

export const range = (c: IRow) => { const r = rangeOf(c); return r ? `${r.km ? "" : `${t("до")} `}${fmt(r.max)} ${t("км")}` : null; };

const num = (v: number) => String(v).replace(".", ",");
/** Из чего сложилась цена под ключ: строки дают ровно итог. */
export function Breakdown({ k, rates }: { k: Turnkey; rates: Rates }) {
  const rows: [string, string, number][] = [
    [t("Машина"), "", k.car],
    [t("Доставка до Ташкента"), t("{a}–{b} дней", { a: rates.days[0], b: rates.days[1] }), k.delivery],
    ...(k.dutyRow ? [[t("Таможенная пошлина"), k.dutyRow.usdPerCc ? t("{a}% + {b} $ за см³", { a: k.dutyRow.pct, b: num(k.dutyRow.usdPerCc) }) : `${k.dutyRow.pct}%`, k.duty] as [string, string, number]] : []),
    [t("НДС"), k.dutyRow ? t("12% от стоимости и пошлины") : t("12% от стоимости и доставки"), k.vat],
    ...(k.util ? [[t("Утилизационный сбор"), t("{n} БРВ", { n: k.utilBrv }), k.util] as [string, string, number]] : []),
    [t("Таможенный сбор"), t("{n} БРВ", { n: num(k.feeBrv) }), k.clearanceFee],
  ];
  return (
    <div className="terms ibd">
      {rows.map(([a, b, v]) => <div key={a} className="row"><span className="t2"><span>{a}</span>{b && <span className="xs dim">{b}</span>}</span><span className="tnum mono">{fmt(v)} $</span></div>)}
      <div className="row tot"><b>{t("Под ключ в Ташкенте")}</b><b className="num-s">{fmt(k.total)} $</b></div>
    </div>);
}

/** Заявка на машину: уходит в админку. Рядом — телефон и Telegram, если заданы там же. */
export function Ask({ c, tg, phone, open, setOpen }: { c: IRow; tg?: string; phone?: string; open: boolean; setOpen: (v: boolean) => void }) {
  const lang = useLang();
  const [st, setSt] = useState<"" | "busy" | "ok" | "slow" | "bad" | "net">("");
  const [f, setF] = useState({ name: "", phone: "+998 ", contact: "call" as Lead["contact"], message: "", site: "" });
  const good = f.name.trim().length > 1 && f.phone.replace(/\D/g, "").length >= 9;
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!good || st === "busy") return;
    setSt("busy");
    setSt((await sendLead({ ...f, car: c.id, lang })) as typeof st);
  };
  const text = t("Здравствуйте! Интересует {car}, номер {n}", { car: `${iName(c)} ${c.y}`, n: c.id });
  const ERR = { slow: "Слишком много заявок подряд. Попробуйте через час.", bad: "Проверьте имя и телефон.", net: "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз." } as Record<string, string>;
  return <>
    {(tg || phone) && <div className="pair">
      {phone && <a className="btn ghost sm" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{t("Позвонить")}</a>}
      {tg && <a className="btn ghost sm" href={`https://t.me/${tg}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">Telegram</a>}</div>}
    {open && <Sheet title={st === "ok" ? t("Заявка отправлена") : `${iName(c)} ${c.y}`} onClose={() => { setOpen(false); if (st === "ok") setSt(""); }}
      foot={st === "ok" ? <button className="btn" onClick={() => { setOpen(false); setSt(""); }}>{t("Хорошо")}</button> : <button className="btn" type="submit" form="ask" disabled={!good || st === "busy"}>{st === "busy" ? t("Отправляю") : t("Отправить заявку")}</button>}>
      {st === "ok" ? <p className="dim">{t("Менеджер свяжется с вами и пришлёт подробности о машине. Номер машины: {n}.", { n: c.id })}</p>
        : <form id="ask" onSubmit={send}>
          <label className="fg" style={{ display: "block" }}><span className="lbl">{t("ваше имя")}</span><input className="inp" autoComplete="name" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="fg" style={{ display: "block" }}><span className="lbl">{t("телефон")}</span><input className="inp tnum" type="tel" autoComplete="tel" maxLength={24} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          <div className="fg"><span className="lbl">{t("как связаться")}</span><div className="chips">{([["call", t("Звонок")], ["telegram", "Telegram"], ["whatsapp", "WhatsApp"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={f.contact === k} className={`chip ${f.contact === k ? "on" : ""}`} onClick={() => setF({ ...f, contact: k })}>{l}</button>)}</div></div>
          <label className="fg" style={{ display: "block" }}><span className="lbl">{t("вопрос, если есть")}</span><input className="inp" maxLength={500} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
          <input className="vh" tabIndex={-1} aria-hidden autoComplete="off" name="site" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} />
          {ERR[st] && <p className="sm" role="alert" style={{ color: "var(--acc)" }}>{t(ERR[st])}</p>}
          <p className="xs dim">{t("Отправляя заявку, вы соглашаетесь, что мы сохраним имя и телефон, чтобы связаться с вами по этой машине.")}</p></form>}
    </Sheet>}
  </>;
}

export function Soon() {
  return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <section className="blank" style={{ marginTop: 32 }}>
        <Glyph name="car" s="xl" />
        <p className="title" style={{ margin: 0 }}>{t("Машины из Китая скоро появятся")}</p>
        <p className="sm dim" style={{ margin: 0 }}>{t("Готовим каталог с ценой под ключ в Ташкенте.")}</p>
        <Link href="/cars/" className="btn">{t("Машины в Узбекистане")}</Link>
      </section>
    </main>);
}
