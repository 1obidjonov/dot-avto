"use client";
import { useRef, useState } from "react";
import { MAX_PHOTOS } from "@/lib/ad";
import { t } from "@/lib/i18n";
import { DotLoader, Glyph } from "../dots";
import { Sheet } from "../ui";

/** k — ключ фото: у уже загруженных это id на сервере. busy — ещё сжимается. */
export type Shot = { k: string; url: string; busy?: boolean };
const HINT = ["Спереди", "Сбоку", "Сзади", "Салон", "Приборы"];

/** Сетка фото: первое — главное. Переставить можно мышью или в окне фото. Пустые места подсказывают, что снять. */
export function Photos({ list, add, move, drop, err }: { list: Shot[]; add: (f: File[]) => void; move: (from: number, to: number) => void; drop: (k: string) => void; err?: string }) {
  const file = useRef<HTMLInputElement>(null), [over, setOver] = useState(false), [from, setFrom] = useState<number | null>(null), [to, setTo] = useState<number | null>(null), [open, setOpen] = useState<string | null>(null);
  const left = MAX_PHOTOS - list.length, ghosts = Math.max(0, Math.min(left, 6 - list.length)), at = list.findIndex((s) => s.k === open), shot = list[at];
  const take = (fs: FileList | null) => { const a = [...(fs ?? [])]; if (a.length) add(a); };
  const pick = () => file.current?.click();
  return (
    <div className={`sl-ph ${over ? "over" : ""} ${err ? "err" : ""}`}
      onDragOver={(e) => { e.preventDefault(); if (e.dataTransfer.types.includes("Files")) setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) take(e.dataTransfer.files); }}>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { take(e.target.files); e.target.value = ""; }} />
      {list.map((s, i) => (
        <div key={s.k} className={`sl-s ${to === i && from !== i ? "to" : ""} ${from === i ? "mv" : ""}`} draggable={!s.busy}
          onDragStart={(e) => { setFrom(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", s.k); }} onDragEnter={() => { if (from != null) setTo(i); }}
          onDragEnd={() => { if (from != null && to != null && from !== to) move(from, to); setFrom(null); setTo(null); }}>
          <button type="button" className="im" disabled={s.busy} onClick={() => setOpen(s.k)} aria-label={t("Фото {n}: переставить или удалить", { n: i + 1 })}>{s.busy ? <DotLoader label={t("Сжимаем фото")} /> : <img src={s.url} alt="" draggable={false} />}</button>
          {i === 0 && !s.busy && <span className="tag">{t("главное")}</span>}
          {!s.busy && <button type="button" className="rm" onClick={() => drop(s.k)} aria-label={t("Удалить фото {n}", { n: i + 1 })}><Glyph name="x" s="xs" /></button>}
        </div>))}
      {Array.from({ length: Math.max(ghosts, left > 0 ? 1 : 0) }, (_, j) => {
        const i = list.length + j, first = j === 0;
        return <button type="button" key={`g${i}`} id={first ? "sell-ph" : undefined} className={`sl-s gh ${first ? "add" : i === 5 ? "sixth" : ""}`} onClick={pick} tabIndex={first ? 0 : -1} aria-label={first ? t("Добавить фото") : undefined} aria-hidden={first ? undefined : true}>
          <Glyph name={first ? "plus" : "camera"} s={first ? "md" : "sm"} /><span>{first ? t("Добавить фото") : t(HINT[i] ?? "Детали")}</span></button>;
      })}
      {shot && <Sheet title={t("Фото {n}", { n: at + 1 })} onClose={() => setOpen(null)} foot={<><button type="button" className="btn ghost" onClick={() => { drop(shot.k); setOpen(null); }}>{t("Удалить")}</button><button type="button" className="btn" onClick={() => setOpen(null)}>{t("Готово")}</button></>}>
        <div className="sl-big"><img src={shot.url} alt="" />
          {list.length > 1 && <div className="sl-row"><button type="button" className="btn soft sm" disabled={at === 0} onClick={() => move(at, 0)}>{t("Сделать главным")}</button><button type="button" className="btn soft sm" disabled={at === 0} onClick={() => move(at, at - 1)}><Glyph name="left" s="xs" />{t("Раньше")}</button><button type="button" className="btn soft sm" disabled={at === list.length - 1} onClick={() => move(at, at + 1)}>{t("Позже")}<Glyph name="right" s="xs" /></button></div>}</div>
      </Sheet>}
    </div>);
}
