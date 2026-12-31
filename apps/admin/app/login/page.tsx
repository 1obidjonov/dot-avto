"use client";
import { useEffect, useRef, useState } from "react";
import { startLogin, takeLogin } from "@/lib/account";
import { login } from "../actions";
import { Gate } from "../gate";

const ERR: Record<string, string> = {
  state: "Ссылка входа устарела. Начните ещё раз.", code: "Вход не завершился вовремя. Начните ещё раз.", verify: "Почта в dot ID не подтверждена. Подтвердите её и вернитесь.",
  dot: "dot ID не отвечает. Попробуйте через минуту.", denied: "У этого аккаунта нет доступа. Попросите владельца добавить вашу почту.",
};
export default function Login() {
  const [st, setSt] = useState(""), [hot, setHot] = useState(false);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const q = new URLSearchParams(location.search), code = q.get("code");
    if (!code) return;
    history.replaceState(null, "", "/login/");
    const p = takeLogin(q.get("state") ?? "");
    if (!p) { setSt("state"); return; }
    setSt("busy");
    login(code, p.verifier).then((r) => (r === "ok" ? location.replace("/code/") : setSt(r)), () => setSt("dot"));
  }, []);
  const busy = st === "busy";
  return (
    <Gate mode={busy || hot ? "lit" : "idle"}>
      <h1 className="display">{ERR[st] ? "Не вышло войти" : "С возвращением"}</h1>
      <p className={ERR[st] ? "err" : ""} role={ERR[st] ? "alert" : undefined}>{ERR[st] ?? "Сначала dot ID, потом код из приложения."}</p>
      <button className="btn" disabled={busy} onPointerEnter={() => setHot(true)} onPointerLeave={() => setHot(false)} onFocus={() => setHot(true)} onBlur={() => setHot(false)}
        onClick={() => { setSt("busy"); startLogin("/"); }}>{busy ? "Входим" : "Войти через dot ID"}</button>
    </Gate>);
}
