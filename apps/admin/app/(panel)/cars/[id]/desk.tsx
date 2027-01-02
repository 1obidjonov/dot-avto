"use client";
import { useState } from "react";
import { Glyph } from "@/app/dots";
import { Sheet, toast } from "@/app/ui";
import type { Fix } from "@/lib/marks";
import { n, pct } from "../../../../lib/labels";
import { type Res, editCar, markCar } from "../../../actions";
import { Pick, toNum, useSend } from "../../../ui";

type Full = Required<Fix>;
const RS: [string, string][] = [["0", "Полная цена"], ["1", "Первый взнос"], ["2", "Плюс остаток кредита"]];
const NAME: Record<string, string> = { mk: "марка", md: "модель", y: "год", km: "пробег", p: "цена", rg: "область", ct: "город", rs: "цена полная или нет" };
export function Desk({ id, state, mark, now, was, edited, told, market, models, places, children }: { id: number; state: string; mark: string; now: Full; was: Full | null; edited: Fix | null; told: string; market: { diff: number; med: number; n: number } | null; models: Record<string, string[]>; places: string[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false), [send, busy] = useSend();
  const put = (to: "sold" | "ok" | "hidden" | "", back = false) => send(() => markCar(id, to), (r: Res) => { if (r.ok) toast(r.ok, back ? undefined : { label: "Вернуть", run: () => put(to === "" ? (mark as "sold") : mark === "ok" ? "ok" : "", true) }); }, true);
  const show = (k: string, v: unknown) => (k === "rs" ? RS[Number(v) || 0][1].toLowerCase() : v == null || v === "" ? "не указано" : typeof v === "number" && k !== "y" ? n(v) : String(v));
  return <section className="pd">
    <div className="pd-t"><span className="num">{now.p ? `${n(now.p)} $` : "Без цены"}</span><p>{now.rs ? RS[now.rs][1] : market ? <>{Math.abs(market.diff) < 0.03 ? "как у таких же" : `${pct(market.diff)} к таким же`}<span className="dim">Обычно {n(market.med)} $, сравнили {n(market.n)}</span></> : <span className="dim">Сравнить не с чем: мало таких машин</span>}</p></div>
    {state && <p className="a-warn">Сейчас не на сайте: {state}.{mark === "removed" && " Вернуть можно только в «Просьбах убрать»."}</p>}
    {told && !state && <div className="gr-told"><p>{told}</p><div className="a-row"><button className="btn sm" disabled={busy} onClick={() => put("sold")}>Продана, убрать</button><button className="btn sm ghost" disabled={busy} onClick={() => put("ok")}>Ещё продаётся</button></div></div>}
    {edited && <div className="gr-fix"><b>Исправлено</b>{Object.entries(edited).map(([k, v]) => <p key={k} className="sm">{NAME[k]}: <s>{show(k, was?.[k as keyof Fix])}</s> {show(k, v)}</p>)}</div>}
    <div className="a-row"><button className="btn sm" onClick={() => setOpen(true)}><Glyph name="sliders" s="xs" />Исправить</button>
      {!state ? <>{!told && <button className="btn sm ghost" disabled={busy} onClick={() => put("sold")}>Продана</button>}<button className="btn sm ghost" disabled={busy} onClick={() => put("hidden")}>Убрать с сайта</button></>
        : (mark === "sold" || mark === "hidden") && <button className="btn sm ghost" disabled={busy} onClick={() => put("")}>Вернуть на сайт</button>}</div>
    {children}
    {open && was && <Edit id={id} now={now} was={was} edited={!!edited} models={models} places={places} onClose={() => setOpen(false)} />}
  </section>;
}

/** Правка: меняем только то, что сборщик понял неверно. */
function Edit({ id, now, was, edited, models, places, onClose }: { id: number; now: Full; was: Full; edited: boolean; models: Record<string, string[]>; places: string[]; onClose: () => void }) {
  const s = (v: number | null) => (v == null ? "" : n(v)), [v, setV] = useState({ mk: now.mk, md: now.md, y: now.y ? String(now.y) : "", km: s(now.km), p: s(now.p), rg: now.rg ?? "", ct: now.ct ?? "", rs: String(now.rs) }), [err, setErr] = useState(""), [send, busy] = useSend();
  const set = (x: Partial<typeof v>) => { setErr(""); setV({ ...v, ...x }); }, num = (x: string) => (x.trim() ? toNum(x) : null);
  const go = (x: Fix | null) => send(() => editCar(id, x), (r) => (r.error ? setErr(r.error) : onClose()));
  const inp = (k: "y" | "km" | "p" | "ct", l: string, mode: "numeric" | "text" = "numeric") => <label className="fld"><span>{l}</span><input inputMode={mode} className={mode === "numeric" ? "tnum" : ""} value={v[k]} onChange={(e) => set({ [k]: e.target.value })} /></label>;
  const save = () => { const y = num(v.y), km = num(v.km), p = num(v.p); if ([y, km, p].some((x) => Number.isNaN(x))) return setErr("Год, пробег и цена — только цифрами"); go({ mk: v.mk, md: v.md, y, km, p, rg: v.rg || null, ct: v.ct || null, rs: Number(v.rs) as 0 | 1 | 2 }); };
  const mds = models[v.mk] ?? [];
  return <Sheet title="Исправить машину" onClose={onClose} foot={<><button className="btn" disabled={busy} onClick={save}>{busy ? "Сохраняем" : "Сохранить"}</button>{edited && <button className="btn ghost" disabled={busy} onClick={() => go(null)}>Как в объявлении</button>}</>}>
    <form className="gr-e" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Pick label="Марка" value={v.mk} set={(mk) => set({ mk, md: models[mk]?.includes(v.md) ? v.md : models[mk]?.[0] ?? "" })} opts={Object.keys(models).sort().map((x) => [x, x])} />
      <Pick label="Модель" value={v.md} set={(md) => set({ md })} opts={(mds.includes(v.md) ? mds : [v.md, ...mds]).map((x) => [x, x])} />
      {inp("y", "Год")}{inp("km", "Пробег, км")}{inp("p", "Цена, $")}
      <Pick label="Какая это цена" value={v.rs} set={(rs) => set({ rs })} opts={RS} />
      <Pick label="Область" value={v.rg} set={(rg) => set({ rg })} opts={[["", "Область не указана"], ...places.map((x): [string, string] => [x, x])]} />{inp("ct", "Город", "text")}
      <p className={`sm ${err ? "acc" : "dim"}`} role={err ? "alert" : undefined}>{err || `Правка живёт, пока продавец сам не поменяет объявление. Сейчас в нём: ${[was.mk, was.md, was.y, was.p && `${n(was.p)} $`].filter(Boolean).join(" ")}.`}</p>
      <button hidden type="submit" /></form></Sheet>;
}
