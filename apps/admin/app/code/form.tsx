"use client";
import { useRef, useState } from "react";
import { toast, Toaster } from "@/app/ui";
import { Gate } from "../gate";

type Setup = { key: string; uri: string; cells: string[] };
/** QR из точек; три угловых квадрата сплошные, чтобы камера узнавала код сразу. */
function Qr({ cells }: { cells: string[] }) {
  const n = cells.length, eye = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  return <svg className="qr" viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="Код для приложения">
    {cells.flatMap((r, y) => [...r].map((c, x) => c === "1" && !eye(x, y) && <circle key={`${x}.${y}`} cx={x + 0.5} cy={y + 0.5} r={0.46} />))}
    {[[0, 0], [n - 7, 0], [0, n - 7]].map(([x, y]) => <g key={`${x}-${y}`}><rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.8} fill="none" stroke="#0a0a0a" /><rect x={x + 2} y={y + 2} width={3} height={3} rx={1} /></g>)}</svg>;
}
export function Code({ setup, email, leave }: { setup: Setup | null; email: string; leave: React.ReactNode }) {
  const [v, setV] = useState(""), [st, setSt] = useState<"" | "busy" | "go">(""), [err, setErr] = useState(""), [codes, setCodes] = useState<string[]>(), [spare, setSpare] = useState(false), [shake, setShake] = useState(0), [hand, setHand] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  const enter = () => { setSt("go"); setTimeout(() => location.replace("/"), 2600); };
  const send = async (code: string) => {
    if (st) return;
    setSt("busy"); setErr("");
    const r = await fetch("/code/check/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) })
      .then((x) => x.json() as Promise<{ error?: string; codes?: string[] }>).catch(() => ({ error: "net", codes: undefined }));
    if (r.codes) { setCodes(r.codes); setSt(""); return; }
    if (!r.error) return enter();
    setErr(r.error === "wait" ? "Пять ошибок подряд. Подождите 15 минут." : r.error === "net" ? "Нет связи с сервером. Попробуйте ещё раз." : spare ? "Такого резервного кода нет, или его уже использовали." : "Код не подошёл. Дождитесь следующего.");
    setV(""); setSt(""); setShake((x) => x + 1); setTimeout(() => inp.current?.focus());
  };
  if (codes) return (
    <Gate mode={st === "go" ? "go" : "lit"} onGone={() => location.replace("/")}>
      <h1 className="display">Сохраните запасные коды</h1>
      <p>Если телефона не будет под рукой, войдёте по одному из них. Каждый срабатывает один раз. Больше мы их не покажем.</p>
      <div className="g-codes">{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="g-row"><button className="btn" disabled={st === "go"} onClick={enter}>Сохранил, войти</button><button className="btn ghost" onClick={() => navigator.clipboard.writeText(codes.join("\n")).then(() => toast("Коды скопированы"), () => toast("Не получилось скопировать"))}>Скопировать</button></div>
      <Toaster /></Gate>);
  return (
    <Gate mode={st === "go" ? "go" : st === "busy" || v ? "lit" : "idle"} onGone={() => location.replace("/")} wide={!!setup}>
      <h1 className="display">{setup ? "Подключите приложение" : "Код из приложения"}</h1>
      {setup && <div className="g-set"><Qr cells={setup.cells} /><div><p>Откройте Google Authenticator, 1Password или другое приложение с кодами и наведите на рисунок. Потом введите шесть цифр, которые оно покажет.</p>
        <button type="button" className="link u" aria-expanded={hand} onClick={() => setHand(!hand)}>Я с телефона, или камера не читает</button>{hand && <><p><a className="u" href={setup.uri}>Открыть в приложении</a> или введите ключ вручную:</p><p className="key">{setup.key.match(/.{4}/g)!.join(" ")}</p></>}</div></div>}
      {spare ? <form className="g-spare" onSubmit={(e) => { e.preventDefault(); send(v); }}><label className="fld"><span>Запасной код</span><input ref={inp} autoFocus autoComplete="off" value={v} maxLength={12} onChange={(e) => { setErr(""); setV(e.target.value); }} /></label><button className="btn" disabled={!!st || v.replace(/\W/g, "").length < 10}>Войти</button></form>
        : <label key={shake} className={`g-cells ${shake ? "shake" : ""} ${st}`}><span className="vh">Шесть цифр</span>
          <input ref={inp} autoFocus autoComplete="one-time-code" inputMode="numeric" value={v} disabled={st === "go"} onChange={(e) => { const x = e.target.value.replace(/\D/g, "").slice(0, 6); setErr(""); setV(x); if (x.length === 6) send(x); }} />
          {Array.from({ length: 6 }, (_, i) => <i key={i} className={`${v[i] ? "f" : ""} ${i === v.length ? "at" : ""}`}><b>{v[i] ?? "0"}</b></i>)}</label>}
      <p className={err ? "err" : ""} role={err ? "alert" : "status"}>{err || (st === "busy" ? "Проверяем" : st === "go" ? "Поехали" : setup ? `Вы входите как ${email}` : "Меняется каждые 30 секунд")}</p>
      <div className="g-row links">{!setup && <button className="link" onClick={() => { setSpare(!spare); setV(""); setErr(""); }}>{spare ? "Ввести код из приложения" : "Нет телефона под рукой"}</button>}{leave}</div>
    </Gate>);
}
