"use client";
import Link from "next/link";
import { startTransition, useDeferredValue, useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { Glyph } from "@/app/dots";
import { toast } from "@/app/ui";
import { BAN, FUEL, LOW, n, pct, usd } from "../../../../lib/labels";
import { patchCar } from "../../../actions";
import { Pick, safe, Wait } from "../../../ui";

export type Row = { id: number; mk: string; t: string; tr: string; y: number; km: number; f: string; cost: number; e: number; p: number; d: number | null; ph: string; seen: number; src: string; hid: boolean; pin: boolean; own: boolean; ban: string | null; gone: boolean };
type St = { v: string; s: string; q: string; f: string; mk: string };
const VIEW: [string, string, (c: Row) => boolean][] = [
  ["", "На сайте", (c) => !c.gone && !c.hid && !c.ban && !!c.ph], ["low", "Дешевле рынка", (c) => !c.gone && !c.hid && !c.ban && !!c.ph && c.d != null && c.d <= LOW], ["pin", "Закреплённые", (c) => c.pin && !c.gone],
  ["own", "Своя цена", (c) => c.own && !c.gone], ["hid", "Скрыли вы", (c) => c.hid && !c.gone], ["ban", "Нельзя ввозить", (c) => !!c.ban && !c.gone], ["noph", "Ждут фото", (c) => !c.ph && !c.ban && !c.hid && !c.gone], ["gone", "Проданы", (c) => c.gone],
];
const COL: [string, string, (c: Row) => number][] = [["cost", "Закупка", (c) => c.cost], ["e", "Заработок", (c) => c.e], ["p", "Под ключ", (c) => c.p], ["d", "К рынку", (c) => c.d ?? 99]];
const PAGE = 40;

export function List({ rows, photo, start }: { rows: Row[]; photo: string; start: St }) {
  const [st, setSt] = useState<St>(() => ({ ...start, v: VIEW.some(([k]) => k === start.v) ? start.v : "" })), [max, setMax] = useState(PAGE), q = useDeferredValue(st.q), end = useRef<HTMLDivElement>(null);
  const [list, patch] = useOptimistic(rows, (a: Row[], x: { id: number } & Partial<Row>) => a.map((c) => (c.id === x.id ? { ...c, ...x } : c)));
  const up = (x: Partial<St>) => { setSt((a) => ({ ...a, ...x })); setMax(PAGE); };
  useEffect(() => { const u = new URLSearchParams(Object.entries(st).filter(([, v]) => v)).toString(); history.replaceState(history.state, "", `/import/cars/${u ? `?${u}` : ""}`); }, [st]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), [col, dir] = st.s.split("-");
  const base = useMemo(() => list.filter((c) => (!st.f || c.f === st.f) && (!st.mk || c.mk === st.mk) && words.every((w) => `${c.id} ${c.t} ${c.tr} ${c.y} ${c.src}`.toLowerCase().includes(w))), [list, st.f, st.mk, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const found = useMemo(() => {
    const f = VIEW.find(([k]) => k === st.v)![2], by = COL.find(([k]) => k === col)?.[2], out = base.filter(f);
    return by ? out.sort((a, b) => ((by(a) === 99 ? 1 : 0) - (by(b) === 99 ? 1 : 0)) || (by(a) - by(b)) * (dir === "desc" ? -1 : 1)) : out.sort((a, b) => Number(b.pin) - Number(a.pin) || b.seen - a.seen || a.id - b.id);
  }, [base, st.v, col, dir]);
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setMax((m) => m + PAGE); }, { rootMargin: "900px" }); if (end.current) io.observe(end.current); return () => io.disconnect(); }, [found, max]);
  const brands = useMemo(() => [...new Set(rows.map((c) => c.mk))].sort(), [rows]);
  const act = (c: Row, x: { hid?: boolean; pin?: boolean }, back = false) => startTransition(async () => {
    patch({ id: c.id, ...x });
    const r = await safe(patchCar(c.id, { hidden: x.hid, pinned: x.pin }));
    if (r.error) return toast(r.error);
    if (r.ok) toast(back ? "Вернули как было" : r.ok, back ? undefined : { label: "Вернуть", run: () => act(c, x.hid !== undefined ? { hid: !x.hid } : { pin: !x.pin }, true) });
  });
  const sort = (k: string) => up({ s: col !== k ? `${k}-${k === "e" ? "desc" : "asc"}` : (dir === "asc") === (k !== "e") ? `${k}-${k === "e" ? "asc" : "desc"}` : "" });
  const dirty = !!(st.q || st.f || st.mk);
  return <>
    <header className="a-hero"><h1 className="display">Машины</h1></header>
    <div className="cl-f"><div className="qbox"><Glyph name="search" s="md" /><input value={st.q} placeholder="Марка, модель, год или номер" aria-label="Найти машину" onChange={(e) => up({ q: e.target.value })} />{st.q && <button className="ibtn" aria-label="Очистить" onClick={() => up({ q: "" })}><Glyph name="x" s="sm" /></button>}</div>
      <Pick label="Марка" value={st.mk} set={(mk) => up({ mk })} opts={[["", "Все марки"], ...brands.map((b) => [b, b] as [string, string])]} /><Pick label="Двигатель" value={st.f} set={(f) => up({ f })} opts={[["", "Любой двигатель"], ...Object.entries(FUEL)]} />
      <span className="m-only"><Pick label="Порядок" value={st.s} set={(s) => up({ s })} opts={[["", "Сначала новые"], ["p-asc", "Дешевле"], ["p-desc", "Дороже"], ["e-desc", "Больше заработок"], ["d-asc", "Выгоднее рынка"]]} /></span></div>
    <div className="chips scroll a-tabs">{VIEW.map(([k, l, f]) => { const c = base.filter(f).length; return (c > 0 || k === st.v || !k) && <button key={k} className={`chip ${st.v === k ? "on" : ""}`} aria-pressed={st.v === k} onClick={() => up({ v: k })}>{l}<span className="c">{n(c)}</span></button>; })}</div>
    {st.v === "ban" && <p className="cl-why">Эти машины на сайте не показываем: {Object.entries(BAN).map(([k, l]) => [l.toLowerCase(), found.filter((c) => c.ban === k).length] as const).filter(([, c]) => c).map(([l, c]) => `${l} (${n(c)})`).join(", ")}. Предел возраста меняется в <Link className="u" href="/import/settings/#rules">настройках</Link>.</p>}
    {found.length ? <div className="cl">
      <div className="cl-h"><span />{["Машина"].map((x) => <span key={x}>{x}</span>)}{COL.map(([k, l]) => <button key={k} aria-pressed={col === k} className={col === k ? "on" : ""} onClick={() => sort(k)}>{l}{col === k && <Glyph name={dir === "desc" ? "down" : "up"} s="xs" />}</button>)}<span /></div>
      {found.slice(0, max).map((c) => <div key={c.id} className={`cl-r ${c.hid || c.gone ? "off" : ""}`}>
        <Link href={`/import/cars/${c.id}/`} className="ph" tabIndex={-1} aria-hidden>{c.ph ? <img src={photo + c.ph} alt="" className="ok" loading="lazy" referrerPolicy="no-referrer" /> : <Glyph name="camera" s="sm" />}</Link>
        <Link href={`/import/cars/${c.id}/`} className="nm"><Wait /><b>{c.t} {c.y}</b><small>{n(c.km)} км, {FUEL[c.f]}{c.own && ", своя цена"}{c.ban && st.v !== "ban" && ", ввозить нельзя"}{st.v === "ban" && c.ban && `. ${BAN[c.ban]}`}</small></Link>
        <span className="v c1">{usd(c.cost)}</span><span className={`v c2 ${c.e < 0 ? "acc" : ""}`}>{usd(c.e)}</span><span className="v c3">{usd(c.p)}</span><span className={`v c4 ${c.d != null && c.d <= LOW ? "good" : ""}`}>{c.d == null ? "" : pct(c.d)}</span>
        <span className="do">{!c.gone && !c.ban && <><button className={`ibtn ${c.pin ? "on" : ""}`} aria-pressed={c.pin} data-tip={c.pin ? "Открепить" : "Закрепить наверху"} aria-label={c.pin ? "Открепить" : "Закрепить наверху каталога"} onClick={() => act(c, { pin: !c.pin })}><Glyph name="pin" s="sm" /></button><button className={`ibtn ${c.hid ? "on" : ""}`} aria-pressed={c.hid} data-tip={c.hid ? "Вернуть на сайт" : "Скрыть с сайта"} aria-label={c.hid ? "Вернуть на сайт" : "Скрыть с сайта"} onClick={() => act(c, { hid: !c.hid })}><Glyph name={c.hid ? "eyeoff" : "eye"} s="sm" /></button></>}</span></div>)}
      {max < found.length && <div ref={end} className="cl-end" />}</div>
      : <div className="a-nil"><Glyph name="car" s="xl" /><p className="title">{dirty ? "Таких машин нет" : "Здесь пока пусто"}</p>{dirty && <button className="btn sm" onClick={() => up({ q: "", f: "", mk: "" })}>Сбросить поиск</button>}</div>}</>;
}
