"use client";
import Link from "next/link";
import { useState } from "react";
import { n, pl } from "../../../lib/labels";
import { saveGeneral } from "../../actions";
import { SaveBar, Switch, useSend } from "../../ui";

const BOT: Record<string, string> = { ok: "Бот отвечает", "no key": "Нет ключа AVTO_KEY", "no answer": "Бот не отвечает", "401": "Ключи в проектах разошлись" };
export function Form({ v: first, n: old, bot, mb, cap, db }: { v: { chat: string; old: "last" | "hide" }; n: number; bot: string; mb: number; cap: number; db: number }) {
  const [v, setV] = useState(first), [err, setErr] = useState(""), [send, busy] = useSend(), set = (x: Partial<typeof v>) => { setErr(""); setV({ ...v, ...x }); };
  return <>
    <header className="a-hero"><h1 className="display">Настройки</h1></header>
    <div className="cfg">
      <section><div><h2 className="h2">Давние объявления</h2><p className="dim">На OLX и A-bozor {n(old)} {pl(old, "объявление висит", "объявления висят", "объявлений висят")} больше трёх месяцев. Площадка поднимает их сама, а машины часто уже нет. В ценах рынка они не участвуют.</p></div><div>
        <Switch label="Показывать на сайте" hint={v.old === "hide" ? "Скрыты: в каталоге только живые" : "Стоят в самом конце каталога"} on={v.old === "last"} set={(on) => set({ old: on ? "last" : "hide" })} /></div></section>
      <section id="chat"><div><h2 className="h2">Уведомления команде</h2><p className="dim">В чат приходят новые объявления и заявки: только название машины и ссылка, без имени и телефона.</p></div><div>
        <label className={`fld ${err ? "err" : ""}`}><span>{err || "Номер чата в Telegram"}</span><input value={v.chat} placeholder="-1001234567890" inputMode="text" autoComplete="off" onChange={(e) => set({ chat: e.target.value })} /></label></div></section>
      <section><div><h2 className="h2">Что работает</h2><p className="dim">Если что-то здесь не так, люди не получают уведомления или не могут загрузить фото.</p></div><div>
        <dl className="a-kv"><div><dt>Бот dot</dt><dd className={bot === "ok" ? "" : "acc"}>{BOT[bot] ?? `Ошибка ${bot}`}</dd></div><div><dt>Фото объявлений</dt><dd className={mb > cap * 0.8 ? "acc" : ""}>{n(mb)} из {n(cap)} МБ</dd></div><div><dt>База данных</dt><dd>{n(db)} МБ</dd></div></dl></div></section>
      <section><div><h2 className="h2">Машины из Китая</h2><p className="dim">Правила ввоза, доставка, таможня, курс и телефон для клиентов настраиваются в своём разделе.</p></div><div><div className="a-row"><Link className="btn sm ghost" href="/import/settings/">Условия ввоза</Link><Link className="btn sm ghost" href="/import/price/">Наценка</Link></div></div></section>
    </div>
    <SaveBar show={v.chat !== first.chat || v.old !== first.old} text={err || "Есть несохранённые изменения"} bad={!!err} busy={busy} onReset={() => { setErr(""); setV(first); }} onSave={() => send(() => saveGeneral(v), (r) => { if (r.error) setErr(r.error); })} /></>;
}
