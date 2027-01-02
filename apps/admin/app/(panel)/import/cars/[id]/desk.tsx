"use client";
import { useEffect, useOptimistic, useState, useTransition } from "react";
import { DotShare, type Tone } from "@/app/dots";
import { toast } from "@/app/ui";
import { type ICar, type Rates, turnkey } from "@/lib/import/types.ts";
import { n, pct, usd } from "../../../../../lib/labels";
import { patchCar } from "../../../../actions";
import { Note, Range, Switch, safe, toNum, useSend } from "../../../../ui";

type C = Pick<ICar, "f" | "y" | "reg" | "my" | "cc"> & { id: number; cost: number; p: number; auto: number; own: boolean; hidden: boolean; pinned: boolean; note: string; stop: boolean };
export function Desk({ c, rates, mkt, owner }: { c: C; rates: Rates; mkt: [number, number] | null; owner: boolean }) {
  const [p, setP] = useState(c.p), [txt, setTxt] = useState<string | null>(null), [on, setOn] = useState<number | null>(null), [send, busy] = useSend();
  const [sw, set] = useOptimistic({ hidden: c.hidden, pinned: c.pinned }, (a, x: Partial<{ hidden: boolean; pinned: boolean }>) => ({ ...a, ...x })), [, start] = useTransition();
  useEffect(() => { setP(c.p); setTxt(null); }, [c.p]);
  const flip = (x: Partial<{ hidden: boolean; pinned: boolean }>) => start(async () => { set(x); const r = await safe(patchCar(c.id, x)); toast(r.error ?? r.ok ?? ""); });
  const k = turnkey({ ...c, p }, rates), earn = p - c.cost, d = mkt ? k.total / mkt[0] - 1 : null, dirty = p !== c.p;
  const lo = Math.floor(Math.min(c.cost, c.p) / 100) * 100, hi = Math.ceil(Math.max(c.cost * 1.5, c.p * 1.1, c.auto * 1.1) / 100) * 100;
  const rows: [Tone, string, number][] = [["a", "Закупка", Math.min(c.cost, p)], ["r", "Заработок", earn], ["b", "Доставка", k.delivery], ["c", "Таможня и налоги", k.payments]];
  return <section className="pd">
    <div className="pd-t"><span className="num">{usd(k.total)}</span><p>под ключ в Ташкенте{d != null && <span className="dim">{Math.abs(d) < 0.03 ? "как такие же здесь" : `${pct(d)} к таким же здесь`}, у нас просят {usd(mkt![0])} ({n(mkt![1])} объявл.)</span>}</p></div>
    {owner && !c.stop && <div className="pd-c">
      <Range label="Цена машины" v={p} set={(v) => { setP(v); setTxt(null); }} min={lo} max={hi} step={100} mark={c.auto} />
      <div className="pd-f"><label className="fld"><span>Цена машины, $</span><input className="tnum" inputMode="numeric" value={txt ?? n(p)} onChange={(e) => { setTxt(e.target.value); const v = toNum(e.target.value); if (v > 0 && v <= 1e6) setP(Math.round(v)); }} onBlur={() => setTxt(null)} /></label>
        <p className="sm">{dirty ? <>Было {usd(c.p)}.</> : c.own ? "Цена задана вручную." : "Цена по наценке."} {p !== c.auto && <button className="link u" onClick={() => { setP(c.auto); setTxt(null); }}>По наценке: {usd(c.auto)}</button>}</p></div>
      {dirty && <div className="a-row"><button className="btn sm" disabled={busy} onClick={() => send(() => patchCar(c.id, { price: p === c.auto ? null : p }))}>{busy ? "Сохраняем" : "Сохранить цену"}</button><button className="btn sm ghost" onClick={() => { setP(c.p); setTxt(null); }}>Отмена</button></div>}
    </div>}
    <div className="pd-s" onPointerLeave={() => setOn(null)}><DotShare n={72} on={on} parts={rows.map(([tone, , v]) => ({ tone, v: Math.max(0, v) }))} />
      <dl className="a-kv">{rows.map(([tone, l, v], i) => <div key={l} className={on != null && on !== i ? "off" : ""} onPointerEnter={() => setOn(i)}><dt><i className={`sw-d t-${tone}`} />{l}</dt><dd className={v < 0 ? "acc" : ""}>{usd(l === "Закупка" ? c.cost : v)}{l === "Заработок" && c.cost > 0 && <small>{(earn / c.cost * 100).toFixed(1).replace(".", ",")}%</small>}</dd></div>)}</dl>
      {earn < 0 && <p className="a-warn">Цена ниже закупки.</p>}</div>
    {!c.stop && <div className="pd-w"><Switch g={sw.hidden ? "eyeoff" : "eye"} label="Показывать на сайте" on={!sw.hidden} set={(v) => flip({ hidden: !v })} /><Switch g="pin" label="Закрепить наверху каталога" on={sw.pinned} set={(v) => flip({ pinned: v })} /></div>}
    <Note value={c.note} save={(note) => patchCar(c.id, { note })} ph="Видят только сотрудники" />
  </section>;
}
