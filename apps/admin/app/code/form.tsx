"use client";
import { useState } from "react";

export function Code({ first }: { first: boolean }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [codes, setCodes] = useState<string[]>();
  const send = async (code: string) => {
    setBusy(true); setErr("");
    const r = await fetch("/code/check/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) })
      .then((x) => x.json() as Promise<{ error?: string; codes?: string[] }>).catch(() => ({ error: "net", codes: undefined }));
    if (r.codes) { setCodes(r.codes); return; }
    if (!r.error) { location.replace("/"); return; }
    setErr(r.error === "wait" ? "Пять ошибок подряд. Подождите 15 минут." : r.error === "net" ? "Нет связи с сервером." : "Код не подошёл. Дождитесь следующего и попробуйте ещё раз.");
    setV(""); setBusy(false);
  };
  if (codes) return <>
    <p className="sm" style={{ margin: 0 }}><b>Сохраните резервные коды.</b> Каждый сработает один раз, если телефона не будет под рукой. Больше мы их не покажем.</p>
    <div className="panel a-codes">{codes.map((c) => <span key={c}>{c}</span>)}</div>
    <button className="btn" onClick={() => location.replace("/")}>Сохранил, дальше</button></>;
  return (
    <form className="a-f" onSubmit={(e) => { e.preventDefault(); send(v); }}>
      <label className="f"><span>{first ? "Шесть цифр из приложения" : "Шесть цифр или резервный код"}</span>
        <input className="inp code" autoFocus autoComplete="one-time-code" inputMode={first ? "numeric" : "text"} maxLength={12} value={v}
          onChange={(e) => { const x = e.target.value; setV(x); if (/^\d{6}$/.test(x) && !busy) send(x); }} /></label>
      {err && <p className="a-msg err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button className="btn" disabled={busy || v.replace(/\s/g, "").length < 6}>{busy ? "Проверяем" : "Войти"}</button></form>);
}
