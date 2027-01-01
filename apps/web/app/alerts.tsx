"use client";
// Сообщения в Telegram: новая машина по сохранённому поиску, снижение цены в избранном. Пишет общий бот dot.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { type Alerts, accountsOn, api } from "@/lib/account";
import { getLang, t } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { Glyph } from "./dots";
import { toast } from "./ui";

export function TgAlerts({ sub, back }: { sub: string; back: string }) {
  const a = useStore().acct, token = a && !a.expired ? a.token : null;
  const [s, setS] = useState<Alerts | null | "err">(null), [busy, setBusy] = useState(false);
  const load = useCallback(() => { if (token) api.alerts(token).then(setS, () => setS((x) => (x && x !== "err" ? x : "err"))); }, [token]);
  // подключил бота и вернулся на вкладку — показываем, что всё готово
  useEffect(() => {
    load();
    const go = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", go);
    return () => document.removeEventListener("visibilitychange", go);
  }, [load]);
  if (!accountsOn) return null;
  const st = s && s !== "err" ? s : null;
  const set = async (on: boolean) => {
    if (!token || busy) return;
    setBusy(true);
    try { const r = await api.alerts(token, { on, lang: getLang() }); setS(r); if (r.linked) toast(r.on ? "Включили. О первой машине напишет бот dot" : "Больше не пишем"); } catch { toast("Не получилось. Проверьте интернет и попробуйте ещё раз"); }
    setBusy(false);
  };
  return (
    <section className={`tga ${st?.on ? "on" : ""}`} id="tg">
      <Glyph name="chat" s="lg" />
      <div className="tga-t"><b>{t(st?.on ? "Пишем вам в Telegram" : "Присылать в Telegram")}</b><p className="sm">{t(sub)}</p>
        {st && !st.linked && <p className="sm dim">{t("Откройте бота и нажмите «Старт», затем вернитесь сюда.")}</p>}</div>
      {!token ? <Link className="btn" href={`/login/?back=${encodeURIComponent(back)}`}>{t("Войти с dot ID")}</Link>
        : s === "err" ? <button className="btn ghost" onClick={() => { setS(null); load(); }}>{t("Повторить")}</button>
          : !st ? <span className="tga-w" aria-hidden />
            : !st.linked && st.link ? <a className="btn" href={st.link} target="_blank" rel="noopener" onClick={() => { void set(true); }}>{t("Подключить бота")}</a>
              : <button type="button" role="switch" aria-checked={st.on} aria-label={t("Присылать в Telegram")} className="sw tga-sw" disabled={busy} onClick={() => void set(!st.on)}><span className="tg" /></button>}
    </section>
  );
}
