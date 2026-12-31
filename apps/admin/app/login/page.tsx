"use client";
import { useEffect, useRef, useState } from "react";
import { startLogin, takeLogin } from "@/lib/account";
import { login } from "../actions";
import { Brand } from "../brand";

const ERR: Record<string, string> = {
  state: "Ссылка входа устарела. Начните ещё раз.", code: "Код входа истёк. Начните ещё раз.", verify: "Почта в dot ID не подтверждена.",
  dot: "dot ID не отвечает. Попробуйте через минуту.", denied: "У этого аккаунта нет доступа к админке. Доступ выдаёт владелец.",
};
export default function Login() {
  const [st, setSt] = useState("");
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
  return (
    <main className="a-in"><Brand /><h1 className="h">Админка</h1>
      {ERR[st] && <p className="a-msg err" role="alert" style={{ margin: 0 }}>{ERR[st]}</p>}
      <button className="btn" disabled={st === "busy"} onClick={() => { setSt("busy"); startLogin("/"); }}>{st === "busy" ? "Входим" : "Войти через dot ID"}</button>
      <p className="sm dim" style={{ margin: 0 }}>После входа понадобится код из приложения-аутентификатора.</p></main>);
}
