"use client";
import Link from "next/link";
import { useState } from "react";
import { accountsOn } from "@/lib/account";
import { ago } from "@/lib/data";
import { type Acct, type Settings, store, sync, useStore } from "@/lib/store";
import { Glyph } from "../dots";

function Seg<T extends string>({ value, opts, onPick, label }: { value: T; opts: [T, string][]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {opts.map(([k, l]) => <button key={k} role="radio" aria-checked={value === k} className={value === k ? "on" : ""} onClick={() => onPick(k)}>{l}</button>)}
    </div>
  );
}

/** Состояние синхронизации одной строкой. */
function status(a: Acct) {
  if (a.expired) return "Сеанс истёк — войдите снова, изменения с этого устройства сохранены";
  if (a.err && a.ops.length) return `Нет связи · ${a.ops.length} изм. отправим позже`;
  if (!a.synced) return "Синхронизирую…";
  return `Синхронизировано ${ago(new Date(a.synced).toISOString()) || "только что"}`;
}

function Account({ a }: { a: Acct }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const wipe = async () => {
    setBusy(true); setErr("");
    try { await store.wipe(); } catch { setErr("Не получилось удалить. Проверьте интернет и попробуйте ещё раз."); }
    setBusy(false);
  };
  return (
    <section className="panel" style={{ display: "grid", gap: 16 }}>
      <span className="lbl">dot ID</span>
      <p className="title" style={{ margin: 0, overflowWrap: "anywhere" }}>{a.user.email}</p>
      <p className="sm dim" style={{ margin: 0 }} aria-live="polite">{status(a)}</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {a.expired
          ? <Link href="/login/" className="btn sm">Войти снова</Link>
          : <button className="btn ghost sm" onClick={() => void sync()}>Синхронизировать</button>}
        <button className="btn ghost sm" disabled={busy} onClick={() => { setBusy(true); void store.signOut().finally(() => setBusy(false)); }}>Выйти</button>
      </div>
      {!ask ? (
        <button className="link" style={{ justifySelf: "start" }} onClick={() => setAsk(true)}>Удалить мои данные в dot.avto</button>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          <p className="sm" style={{ margin: 0 }}>Удалим избранное, поиски, историю просмотров и настройки на всех устройствах. Аккаунт dot останется.</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn sm" disabled={busy || a.expired} onClick={wipe}>Удалить</button>
            <button className="btn ghost sm" onClick={() => setAsk(false)}>Отмена</button>
          </div>
          {err && <p className="sm" style={{ margin: 0, color: "var(--acc)" }}>{err}</p>}
        </div>
      )}
    </section>
  );
}

export default function Me() {
  const me = useStore();
  const s = me.settings;
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <div className="page-h"><h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>Профиль</h1></div>
      <div className="stack">
        {me.acct ? <Account a={me.acct} /> : (
          <section className="blank">
            <Glyph name="user" s="xl" />
            <p className="title" style={{ margin: 0 }}>{accountsOn ? "Войдите через dot" : "Вход появится скоро"}</p>
            <p className="sm dim" style={{ margin: 0, maxWidth: 480 }}>Через dot ID — один аккаунт на всю семью dot. После входа избранное, поиски и история просмотров будут на всех ваших устройствах. Сейчас всё хранится на этом устройстве.</p>
            {accountsOn && <Link href="/login/" className="btn">Войти через dot</Link>}
          </section>
        )}
        <section className="panel" style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <Link href="/saved/" className="link">Избранное · {me.fav.length}</Link>
          <Link href="/searches/" className="link">Поиски · {me.searches.length}</Link>
          <Link href="/saved/" className="link">Просмотрено · {me.recent.length}</Link>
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
