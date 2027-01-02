"use client";
import Link from "next/link";
import { useState } from "react";
import { Sheet } from "@/app/ui";
import { n, pl } from "../../../lib/labels";
import { saveGeneral } from "../../actions";
import { SaveBar, Switch, useSend } from "../../ui";

const BOT: Record<string, string> = { ok: "Бот отвечает", "no key": "Нет ключа AVTO_KEY", "no answer": "Бот не отвечает", "401": "Ключи в проектах разошлись" };
/** модель, за сколько дней обычно уходит, с какого дня забыто, сколько таких сейчас */
export type Life = [name: string, usual: number, far: number, n: number];
export function Form({ v: first, life, bot, mb, cap, db }: { v: { chat: string; old: "last" | "hide" }; life: Life[]; bot: string; mb: number; cap: number; db: number }) {
  const [v, setV] = useState(first), [err, setErr] = useState(""), [all, setAll] = useState(false), [send, busy] = useSend(), dead = life.reduce((a, x) => a + x[3], 0), set = (x: Partial<typeof v>) => { setErr(""); setV({ ...v, ...x }); };
  return <>
    <header className="a-hero"><h1 className="display">Настройки</h1></header>
    <div className="cfg">
      <section><div><h2 className="h2">Забытые объявления</h2><p className="dim">Хозяин продал машину и не снял объявление, а площадка поднимает его годами. Забытым считаем то, что висит в разы дольше, чем эта модель обычно продаётся, и не меньше года. Если срок модели неизвестен, объявление остаётся.</p></div><div>
        <Switch label="Убирать с сайта" hint={!life.length ? "Сроки посчитаются при следующем обходе площадок" : v.old === "hide" ? `Сейчас ${pl(dead, "убрано", "убраны", "убрано")} ${n(dead)}` : `${n(dead)} ${pl(dead, "стоит", "стоят", "стоят")} в конце каталога`} on={v.old === "hide"} set={(on) => set({ old: on ? "hide" : "last" })} />
        {life.length > 0 && <div className="a-row"><button className="btn sm ghost" onClick={() => setAll(true)}>Сроки по моделям</button><Link className="btn sm ghost" href="/cars/?v=old">Посмотреть забытые</Link></div>}</div></section>
      <section id="chat"><div><h2 className="h2">Уведомления команде</h2><p className="dim">В чат приходят новые объявления и заявки: только название машины и ссылка, без имени и телефона.</p></div><div>
        <label className={`fld ${err ? "err" : ""}`}><span>{err || "Номер чата в Telegram"}</span><input value={v.chat} placeholder="-1001234567890" inputMode="text" autoComplete="off" onChange={(e) => set({ chat: e.target.value })} /></label></div></section>
      <section><div><h2 className="h2">Что работает</h2><p className="dim">Если что-то здесь не так, люди не получают уведомления или не могут загрузить фото.</p></div><div>
        <dl className="a-kv"><div><dt>Бот dot</dt><dd className={bot === "ok" ? "" : "acc"}>{BOT[bot] ?? `Ошибка ${bot}`}</dd></div><div><dt>Фото объявлений</dt><dd className={mb > cap * 0.8 ? "acc" : ""}>{n(mb)} из {n(cap)} МБ</dd></div><div><dt>База данных</dt><dd>{n(db)} МБ</dd></div></dl></div></section>
      <section><div><h2 className="h2">Машины из Китая</h2><p className="dim">Правила ввоза, доставка, таможня, курс и телефон для клиентов настраиваются в своём разделе.</p></div><div><div className="a-row"><Link className="btn sm ghost" href="/import/settings/">Условия ввоза</Link><Link className="btn sm ghost" href="/import/price/">Наценка</Link></div></div></section>
    </div>
    {all && <Sheet title="Сроки по моделям" onClose={() => setAll(false)}><p className="sm dim">Считаем по тому, как быстро пропадают объявления OLX и каналов. Берём осторожную, верхнюю оценку.</p>
      <dl className="a-kv lf">{life.map(([name, usual, far, k]) => <div key={name}><dt>{name}<small>обычно до {n(usual)} {pl(usual, "дня", "дней", "дней")}</small></dt><dd>{k ? `${n(k)} забыто` : "забытых нет"}<small>убираем после {n(far)} {pl(far, "дня", "дней", "дней")}</small></dd></div>)}</dl></Sheet>}
    <SaveBar show={v.chat !== first.chat || v.old !== first.old} text={err || "Есть несохранённые изменения"} bad={!!err} busy={busy} onReset={() => { setErr(""); setV(first); }} onSave={() => send(() => saveGeneral(v), (r) => { if (r.error) setErr(r.error); })} /></>;
}
