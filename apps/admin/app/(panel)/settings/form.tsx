"use client";
import { useState } from "react";
import { fmtTel } from "@/app/import/parts";
import { n, pl } from "../../../lib/labels";
import { type SettingsIn, saveSettings } from "../../actions";
import { SaveBar, Switch, toNum, useSend } from "../../ui";

type F = { delivery: string; d1: string; d2: string; brv: string; utilFree: string; erevAsEv: boolean; maxAge: string; usdUzs: string; usdCny: string; tg: string; phone: string; chat: string };
const s0 = (v: number) => (v ? n(v) : ""), s1 = (v: number) => (v ? String(v).replace(".", ",") : "");
export function Form({ s, fx, byAge, other }: { s: SettingsIn; fx: { usdUzs: number; usdCny: number } | null; byAge: number[]; other: { euro: number; cargo: number } }) {
  const first = (): F => ({ delivery: n(s.delivery), d1: String(s.days[0]), d2: String(s.days[1]), brv: n(s.brv), utilFree: s0(s.utilFree), erevAsEv: s.erevAsEv, maxAge: String(s.maxAge), usdUzs: s1(s.usdUzs), usdCny: s1(s.usdCny), tg: s.tg, phone: s.phone, chat: s.chat });
  const [v, setV] = useState(first), [err, setErr] = useState<{ field?: string; error?: string }>({}), [send, busy] = useSend(), age = toNum(v.maxAge);
  const set = (x: Partial<F>) => { setErr({}); setV({ ...v, ...x }); }, zero = (x: string) => (x.trim() ? toNum(x) : 0);
  const f = (k: Exclude<keyof F, "erevAsEv">, label: string, ph = "", field: string = k, mode: "numeric" | "decimal" | "text" | "tel" = "numeric") => <label className={`fld ${err.field === field ? "err" : ""}`}><span>{err.field === field ? err.error : label}</span><input className="tnum" inputMode={mode} value={v[k]} placeholder={ph} aria-invalid={err.field === field} onChange={(e) => set({ [k]: k === "phone" ? fmtTel(e.target.value) : e.target.value })} onFocus={() => k === "phone" && !v.phone && setV({ ...v, phone: "+998 " })} onBlur={() => k === "phone" && v.phone.trim() === "+998" && setV({ ...v, phone: "" })} /></label>;
  const save = () => send(() => saveSettings({ delivery: toNum(v.delivery), days: [toNum(v.d1), toNum(v.d2)], brv: toNum(v.brv), utilFree: zero(v.utilFree), erevAsEv: v.erevAsEv, maxAge: age, usdUzs: zero(v.usdUzs), usdCny: zero(v.usdCny), tg: v.tg, phone: v.phone, chat: v.chat }), (r) => { if (r.error) setErr(r); });
  const old = byAge[age];
  return <>
    <header className="a-hero"><h1 className="display">Настройки</h1></header>
    <div className="cfg">
      <section id="rules"><div><h2 className="h2">Что можно ввозить</h2><p className="dim">Остальное скрываем сами: машин, которые нельзя привезти, на сайте нет. На электромобили предел возраста не действует. Если его поднять, фото этих машин придут со следующим обновлением.</p></div><div>
        {f("maxAge", "Бензин, дизель и гибриды не старше, лет")}
        <p className="cfg-n">{old != null && age > 0 ? <><b className="num-m">{n(old)}</b> {pl(old, "машина скрыта", "машины скрыты", "машин скрыто")} по возрасту</> : null}{other.euro > 0 && <span>Ещё {n(other.euro)}: ниже Евро-4</span>}{other.cargo > 0 && <span>Ещё {n(other.cargo)}: пикапы, фургоны и автобусы, у них другая пошлина</span>}</p></div></section>
      <section id="contacts"><div><h2 className="h2">Связь</h2><p className="dim">Телефон и Telegram клиент видит на странице машины. В чат приходит только название машины, без имени и телефона.</p></div><div>
        {f("phone", "Телефон на сайте", "+998 90 123 45 67", "phone", "tel")}{f("tg", "Telegram на сайте", "dotavto", "tg", "text")}{f("chat", "Чат для уведомлений о заявках", "-1001234567890", "chat", "text")}</div></section>
      <section><div><h2 className="h2">Доставка</h2><p className="dim">По сроку показываем клиенту дату приезда и считаем возраст машины на таможне.</p></div><div>
        {f("delivery", "До Ташкента, $")}<div className="pair">{f("d1", "Дней от", "", "days")}{f("d2", "до", "", "days-to")}</div></div></section>
      <section><div><h2 className="h2">Таможня</h2><p className="dim">Освобождение от утилизационного сбора объявили в декабре 2026 с пределом 20 000 $. Впишите предел, когда выйдет закон.</p></div><div>
        {f("brv", "БРВ, сум")}{f("utilFree", "Электро и гибриды без утилизационного сбора до, $", "не действует")}
        <Switch label="Электро с генератором считать электромобилем" hint="Пошлина 0% вместо 15–30%. По закону это гибрид: включайте, только если таможня подтвердила" on={v.erevAsEv} set={(erevAsEv) => set({ erevAsEv })} /></div></section>
      <section><div><h2 className="h2">Курс</h2><p className="dim">Если поле пустое, берём курс Центробанка при каждом обновлении машин.</p></div><div className="pair">
        {f("usdUzs", "Сум за доллар", fx ? `${n(fx.usdUzs)} по ЦБ` : "по ЦБ", "usdUzs", "decimal")}{f("usdCny", "Юаней за доллар", fx ? `${fx.usdCny.toFixed(2).replace(".", ",")} по ЦБ` : "по ЦБ", "usdCny", "decimal")}</div></section>
    </div>
    <SaveBar show={JSON.stringify(v) !== JSON.stringify(first())} text={err.error ?? "Есть несохранённые изменения"} busy={busy} onReset={() => { setErr({}); setV(first()); }} onSave={save} /></>;
}
