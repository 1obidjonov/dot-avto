"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useState } from "react";
import { accountsOn } from "@/lib/account";
import { ago } from "@/lib/data";
import { type Acct, type Settings, store, sync, useStore } from "@/lib/store";
import { useMyAds } from "@/lib/myads";
import { Glyph } from "../dots";

function Seg<T extends string>({ value, opts, onPick, label }: { value: T; opts: [T, string][]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {opts.map(([k, l]) => <button key={k} role="radio" aria-checked={value === k} className={value === k ? "on" : ""} onClick={() => onPick(k)}>{t(l)}</button>)}
    </div>
  );
}

/** Состояние синхронизации одной строкой. */
function status(a: Acct) {
  if (a.expired) return t("Сеанс истёк — войдите снова, изменения с этого устройства сохранены");
  if (a.err && a.ops.length) return t("Нет связи · {n} изм. отправим позже", { n: a.ops.length });
  if (!a.synced) return t("Синхронизирую…");
  return t("Синхронизировано {w}", { w: ago(new Date(a.synced).toISOString()) || t("только что") });
}

function Account({ a }: { a: Acct }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const wipe = async () => {
    setBusy(true); setErr("");
    try { await store.wipe(); } catch { setErr(t("Не получилось удалить. Проверьте интернет и попробуйте ещё раз.")); }
    setBusy(false);
  };
  return (
    <section className="panel" style={{ display: "grid", gap: 16 }}>
      <span className="lbl">dot ID</span>
      <p className="title" style={{ margin: 0, overflowWrap: "anywhere" }}>{a.user.email}</p>
      <p className="sm dim" style={{ margin: 0 }} aria-live="polite">{status(a)}</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {a.expired
          ? <Link href="/login/" className="btn sm">{t("Войти снова")}</Link>
          : <button className="btn ghost sm" onClick={() => void sync()}>{t("Синхронизировать")}</button>}
        <button className="btn ghost sm" disabled={busy} onClick={() => { setBusy(true); void store.signOut().finally(() => setBusy(false)); }}>{t("Выйти")}</button>
      </div>
      {!ask ? (
        <button className="link" style={{ justifySelf: "start" }} onClick={() => setAsk(true)}>{t("Удалить мои данные в dot.avto")}</button>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          <p className="sm" style={{ margin: 0 }}>{t("Удалим ваши объявления с фото, избранное, поиски, историю просмотров и настройки на всех устройствах. Аккаунт dot останется.")}</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn sm" disabled={busy || a.expired} onClick={wipe}>{t("Удалить")}</button>
            <button className="btn ghost sm" onClick={() => setAsk(false)}>{t("Отмена")}</button>
          </div>
          {err && <p className="sm" style={{ margin: 0, color: "var(--acc)" }}>{err}</p>}
        </div>
      )}
    </section>
  );
}

export default function Me() {
  const me = useStore();
  const s = me.settings, mine = useMyAds(accountsOn);
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <div className="page-h"><h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>{t("Профиль")}</h1></div>
      <div className="stack">
        {me.acct ? <Account a={me.acct} /> : (
          <section className="blank">
            <Glyph name="user" s="xl" />
            <p className="title" style={{ margin: 0 }}>{accountsOn ? t("Войдите с dot ID") : t("Вход появится скоро")}</p>
            <p className="sm dim" style={{ margin: 0, maxWidth: 480 }}>{t("Один dot ID для notes, browser, avto и forms. После входа можно подать объявление, а избранное и поиски будут на всех ваших устройствах. Сейчас всё хранится на этом устройстве.")}</p>
            {accountsOn && <Link href="/login/" className="btn">{t("Войти с dot ID")}</Link>}
          </section>
        )}
        {accountsOn && <Link href={me.acct ? "/my/" : "/sell/"} className="panel me-sell"><Glyph name="car" s="lg" /><span><b>{me.acct ? t("Мои объявления") : t("Продать машину")}</b><small>{me.acct ? (mine.ads?.length ? t("Сейчас: {n}", { n: mine.ads.filter((a) => a.status !== "sold").length }) : t("Подать и следить, что с ними")) : t("Подать объявление бесплатно")}</small></span><Glyph name="right" s="sm" /></Link>}
        <section className="panel" style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <Link href="/saved/" className="link">{t("Избранное")} · {me.fav.length}</Link>
          <Link href="/searches/" className="link">{t("Поиски")} · {me.searches.length}</Link>
          <Link href="/saved/" className="link">{t("Просмотрено")} · {me.recent.length}</Link>
        </section>
        <section className="panel set">
          <span className="lbl" style={{ marginBottom: 4 }}>{t("настройки")}</span>
          <div className="row"><span>{t("Цены")}</span><Seg label={t("Валюта")} value={s.cur} opts={[["usd", "в долларах"], ["uzs", "в сумах"]]} onPick={(cur) => store.setSettings({ cur })} /></div>
          <div className="row"><span>{t("Тема")}</span><Seg<Settings["theme"]> label={t("Тема")} value={s.theme} opts={[["system", "как в системе"], ["light", "светлая"], ["dark", "тёмная"]]} onPick={(theme) => store.setSettings({ theme })} /></div>
        </section>
        <section className="panel" style={{ display: "grid", gap: 10 }}>
          <span className="lbl">{t("о сервисе")}</span>
          <p className="sm" style={{ margin: 0 }}>{t("dot.avto собирает объявления о продаже машин из Telegram-каналов и групп Узбекистана и принимает их от самих продавцов, склеивает дубли одной машины и сравнивает цену с рынком. Мы не продаём машины: номер продавца берём из его объявления. Удалит объявление — номер пропадёт и у нас.")}</p>
        </section>
      </div>
    </main>
  );
}
