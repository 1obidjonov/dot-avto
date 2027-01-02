"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Glyph } from "@/app/dots";
import { Photo, toast } from "@/app/ui";
import type { Place } from "../../../lib/garage";
import { LOW, n, pct, pl, since } from "../../../lib/labels";
import { markCar } from "../../actions";
import { Pick, Wait, safe } from "../../ui";

type St = { q: string; v: string; src: string; s: string };
const VIEWS: [string, string][] = [["", "На сайте"], ["new", "Новые за сутки"], ["odd", "Слишком дёшево"], ["rs", "Цена не вся"], ["nop", "Без цены"], ["dn", "Подешевели"], ["fix", "Исправили"], ["off", "Убраны"], ["old", "Забытые"]];
const HINT: Record<string, string> = { odd: "Ниже рынка больше чем на 40%. Чаще всего это опечатка, первый взнос или обман: проверьте цену и исправьте.", rs: "Назван первый взнос или не посчитан остаток кредита. В ценах рынка не участвуют.", old: "Висят на площадке в разы дольше, чем такая модель обычно продаётся. Убирать их или показывать, решается в настройках.", off: "Проданные вернутся сами, если выйдет новый пост. Скрытые — только если вы вернёте.", fix: "Правка действует, пока продавец сам не поменяет объявление." };
export function Garage({ st, max, rows, total, counts, by, direct }: { st: St; max: number; rows: Place[]; total: number; counts: Record<string, number>; by: Record<string, number>; direct: boolean }) {
  const r = useRouter(), [q, setQ] = useState(st.q), [busy, go] = useTransition(), timer = useRef<ReturnType<typeof setTimeout>>(undefined), sent = useRef(st.q);
  const [list, patch] = useOptimistic(rows, (a: Place[], x: { id: number } & Partial<Place>) => a.map((c) => (c.id === x.id ? { ...c, ...x } : c)));
  const up = (x: Partial<St> & { n?: number }) => { const v: Record<string, unknown> = { ...st, q, ...x }; sent.current = String(v.q); const u = new URLSearchParams(Object.entries(v).filter(([, a]) => a).map(([k, a]) => [k, String(a)])).toString(); go(() => r.replace(`/cars/${u ? `?${u}` : ""}`, { scroll: false })); };
  const type = (s: string) => { setQ(s); clearTimeout(timer.current); timer.current = setTimeout(() => up({ q: s }), 300); };
  useEffect(() => { if (st.q !== sent.current) { sent.current = st.q; setQ(st.q); } }, [st.q]); // «назад» в браузере
  useEffect(() => () => clearTimeout(timer.current), []);
  const act = (c: Place, to: "hidden" | "", back = false) => startTransition(async () => {
    patch({ id: c.id, off: to !== "", state: to ? "скрыли вы" : "" });
    const x = await safe(markCar(c.id, to));
    if (x.error) return toast(x.error);
    toast(back ? "Вернули как было" : x.ok ?? "", back || c.state && c.state !== "скрыли вы" ? undefined : { label: "Вернуть", run: () => act(c, to ? "" : "hidden", true) });
  });
  const tg = by.tg ?? 0, srcs: [string, string][] = [["", "Все источники"], ["tg", `Telegram, ${n(tg)}`], ["olx.uz", `OLX, ${n(by["olx.uz"] ?? 0)}`], ["a-bozor.uz", `A-bozor, ${n(by["a-bozor.uz"] ?? 0)}`], ["dot.avto", `Поданы у нас, ${n(by["dot.avto"] ?? 0)}`]];
  if (st.src && !srcs.some(([k]) => k === st.src)) srcs.push([st.src, `@${st.src}`]);
  return <>
    <header className="a-hero"><h1 className="display">Машины</h1></header>
    <div className="cl-f"><div className="qbox"><Glyph name="search" s="md" /><input value={q} placeholder="Кобальт 2020, номер или ссылка" aria-label="Найти машину" onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { clearTimeout(timer.current); up({ q }); } }} />{busy ? <span className="dload"><i /><i /><i /></span> : q && <button className="ibtn" aria-label="Очистить" onClick={() => { setQ(""); up({ q: "" }); }}><Glyph name="x" s="sm" /></button>}</div>
      <Pick label="Источник" value={st.src} set={(src) => up({ src })} opts={srcs} /><Pick label="Порядок" value={st.s} set={(s) => up({ s })} opts={[["", "Сначала новые"], ["seen", "Чаще смотрят"], ["deal", "Выгоднее рынка"], ["cheap", "Дешевле"], ["dear", "Дороже"]]} /></div>
    {!direct && <div className="chips scroll a-tabs">{VIEWS.map(([k, l]) => (counts[k] > 0 || k === st.v || !k) && <button key={k} className={`chip ${st.v === k ? "on" : ""}`} aria-pressed={st.v === k} onClick={() => up({ v: k })}>{l}<span className="c">{n(counts[k] ?? 0)}</span></button>)}</div>}
    {!direct && HINT[st.v] && <p className="cl-why">{HINT[st.v]}</p>}
    {list.length ? <div className={`gr ${busy ? "busy" : ""}`}>{list.map((c) => <div key={c.id} className={`gr-r ${c.off ? "off" : ""}`}>
      <Link href={`/cars/${c.id}/`} className="ph" tabIndex={-1} aria-hidden>{c.ph ? <Photo src={c.ph} alt="" /> : <Glyph name="camera" s="sm" />}</Link>
      <Link href={`/cars/${c.id}/`} className="nm"><Wait /><b>{c.t}</b><small>{[c.km != null && `${n(c.km)} км`, c.place, c.fix && "исправлена"].filter(Boolean).join(", ")}</small></Link>
      <span className="gp"><b>{c.p ? `${n(c.p)} $` : "Без цены"}</b><small className={c.diff != null && c.diff <= LOW ? "good" : ""}>{c.rs ? "цена не вся" : c.diff != null ? Math.abs(c.diff) < 0.03 ? "в рынке" : `${pct(c.diff)} к рынку` : ""}</small></span>
      <span className="gf">{c.from}<small>{c.state || (c.d ? (since(c.d) === "только что" ? "только что" : `${since(c.d)} назад`) : "")}{c.views > 0 && !c.state && `, ${n(c.views)} ${pl(c.views, "просмотр", "просмотра", "просмотров")}`}</small></span>
      <span className="do">{!c.lock && !c.own && <button className="ibtn" data-tip={c.off ? "Вернуть на сайт" : "Убрать с сайта"} aria-label={`${c.off ? "Вернуть на сайт" : "Убрать с сайта"}: ${c.t}`} onClick={() => act(c, c.off ? "" : "hidden")}><Glyph name={c.off ? "eyeoff" : "eye"} s="sm" /></button>}</span></div>)}</div>
      : <div className="a-nil"><Glyph name="car" s="xl" /><p className="title">{q || st.src ? "Таких машин нет" : "Здесь пусто"}</p>{(q || st.src) && <button className="btn sm" onClick={() => { setQ(""); up({ q: "", src: "" }); }}>Сбросить поиск</button>}</div>}
    {total > list.length && <div className="gr-m"><span className="dim">Показаны {n(list.length)} из {n(total)}</span>{max < 600 ? <button className="btn sm soft" disabled={busy} onClick={() => up({ n: max + 50 })}>{busy ? "Загружаем" : "Ещё 50"}</button> : <span className="dim">Уточните поиск, чтобы увидеть остальные</span>}</div>}</>;
}
