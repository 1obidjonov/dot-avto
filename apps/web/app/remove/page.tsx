"use client";
// Просьба убрать объявление, фото или канал. Разбирает команда в админке, раздел «Просьбы убрать».
import Link from "next/link";
import { useEffect, useState } from "react";
import { askRemove } from "@/lib/marks";
import { t } from "@/lib/i18n";
import { DotLoader, Glyph } from "../dots";

const WHO: [string, string][] = [["seller", "Я продавец"], ["photo", "Это мои фото или видео"], ["channel", "Это мой канал"], ["other", "Другое"]];
/** Номер машины из ссылки или просто номер. */
const carOf = (s: string) => { const m = /(?:[?&]id=|\/car\/)(\d+)/.exec(s) ?? /^\s*№?\s*(\d{1,12})\s*$/.exec(s); return m ? Number(m[1]) : null; };

export default function Remove() {
  const [f, setF] = useState({ car: "", who: "seller", note: "", contact: "", site: "" }), [st, setSt] = useState<"" | "busy" | "ok" | "err">(""), [miss, setMiss] = useState(false);
  const set = (p: Partial<typeof f>) => { setF({ ...f, ...p }); setMiss(false); };
  useEffect(() => { const id = new URLSearchParams(location.search).get("id"); if (id) setF((x) => ({ ...x, car: `${location.origin}/car/?id=${id}` })); }, []);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = carOf(f.car), note = [f.car && !id ? f.car : "", f.note].filter(Boolean).join("\n");
    if (!id && !note.trim()) { setMiss(true); return; }
    setSt("busy"); setSt(await askRemove({ id, who: f.who, note, contact: f.contact, site: f.site }) ? "ok" : "err");
  };
  if (st === "ok") return <main className="wrap" style={{ maxWidth: 560 }}><section className="blank" style={{ marginTop: 32 }}><Glyph name="check" s="xl" />
    <p className="title" style={{ margin: 0 }}>{t("Просьбу получили")}</p><p className="sm dim" style={{ margin: 0 }}>{t("Ответим за три рабочих дня.")}</p><Link href="/" className="btn">{t("На главную")}</Link></section></main>;
  return (
    <main className="wrap rm">
      <div className="page-h"><h1 className="display">{t("Убрать объявление")}</h1><p className="dim">{t("Продали машину или не хотите быть на сайте? Напишите, и мы уберём. Вход не нужен.")}</p></div>
      <form onSubmit={send} noValidate>
        <div className="chips" role="radiogroup" aria-label={t("Кто вы")}>{WHO.map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={f.who === k} className={`chip ${f.who === k ? "on" : ""}`} onClick={() => set({ who: k })}>{t(l)}</button>)}</div>
        <label className={`fld ${miss ? "err" : ""}`}><span>{miss ? t("Вставьте ссылку или опишите, что убрать") : f.who === "channel" ? t("Ссылка на канал") : t("Ссылка на машину или её номер")}</span><input value={f.car} maxLength={300} aria-invalid={miss} onChange={(e) => set({ car: e.target.value })} /></label>
        <label className="fld"><span>{t("Что убрать и почему")}</span><textarea rows={3} maxLength={700} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <label className="fld"><span>{t("Куда ответить: телефон, Telegram или почта")}</span><input value={f.contact} maxLength={120} onChange={(e) => set({ contact: e.target.value })} /></label>
        <input className="vh" tabIndex={-1} aria-hidden autoComplete="off" name="site" value={f.site} onChange={(e) => setF({ ...f, site: e.target.value })} />
        {st === "err" && <p className="sm ask-e" role="alert">{t("Не получилось отправить. Проверьте интернет и попробуйте ещё раз.")}</p>}
        <button className="btn" disabled={st === "busy"} aria-busy={st === "busy"}>{st === "busy" ? t("Отправляем") : t("Отправить")}{st === "busy" && <DotLoader label={t("Отправляем")} />}</button>
        <p className="sm dim">{t("Контакт нужен только для ответа.")} <Link className="u" href="/legal/privacy/">{t("Как мы храним данные")}</Link></p>
      </form>
    </main>);
}
