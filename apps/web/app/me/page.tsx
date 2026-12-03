"use client";
import Link from "next/link";
import { type Settings, store, useStore } from "@/lib/store";
import { Glyph } from "../dots";

function Seg<T extends string>({ value, opts, onPick, label }: { value: T; opts: [T, string][]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {opts.map(([k, l]) => <button key={k} role="radio" aria-checked={value === k} className={value === k ? "on" : ""} onClick={() => onPick(k)}>{l}</button>)}
    </div>
  );
}

export default function Me() {
  const me = useStore();
  const s = me.settings;
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <div className="page-h"><h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>Профиль</h1></div>
      <div className="stack">
        <section className="blank">
          <Glyph name="user" size={6} gap={3.5} />
          <p className="title" style={{ margin: 0 }}>Вход появится скоро</p>
          <p className="sm dim" style={{ margin: 0, maxWidth: 480 }}>Через Telegram — в одно касание. После входа избранное и поиски будут на всех устройствах, а о новых машинах по сохранённым поискам напишем в Telegram. Сейчас всё хранится на этом устройстве.</p>
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
            <Link href="/saved/" className="link">Избранное · {me.fav.length}</Link>
            <Link href="/searches/" className="link">Поиски · {me.searches.length}</Link>
            <Link href="/saved/" className="link">Просмотрено · {me.recent.length}</Link>
          </div>
        </section>
        <section className="panel set">
          <span className="lbl" style={{ marginBottom: 4 }}>настройки</span>
          <div className="row"><span>Цены</span><Seg label="Валюта" value={s.cur} opts={[["usd", "в долларах"], ["uzs", "в сумах"]]} onPick={(cur) => store.setSettings({ cur })} /></div>
          <div className="row"><span>Тема</span><Seg<Settings["theme"]> label="Тема" value={s.theme} opts={[["system", "как в системе"], ["light", "светлая"], ["dark", "тёмная"]]} onPick={(theme) => store.setSettings({ theme })} /></div>
        </section>
        <section className="panel" style={{ display: "grid", gap: 10 }}>
          <span className="lbl">о сервисе</span>
          <p className="sm" style={{ margin: 0 }}>dot.avto собирает объявления о продаже машин из Telegram-каналов и групп Узбекистана, склеивает дубли одной машины и сравнивает цену с рынком. Мы не продаём машины и не храним контакты продавцов вне Узбекистана — они в оригинальных объявлениях.</p>
        </section>
      </div>
    </main>
  );
}
