"use client";
import { useMemo, useState } from "react";
import type { Feed } from "@/lib/feed";
import { OTHER_MODEL, carName, fmt } from "@/lib/data";
import { t } from "@/lib/i18n";
import { suggest } from "@/lib/search";
import { Glyph } from "../dots";

type M = { mk: string; md: string; n: number };
/** Марка и модель одной строкой поиска: понимает «джентра», «кобальт», «byd сонг». Популярное — одним касанием. */
export function ModelPick({ feed, mk, md, set, err }: { feed: Feed | null; mk: string; md: string; set: (mk: string, md: string) => void; err?: string }) {
  const [q, setQ] = useState(""), [edit, setEdit] = useState(false), [own, setOwn] = useState<{ mk: string; md: string } | null>(null), [hi, setHi] = useState(0);
  const models = useMemo(() => {
    const m = new Map<string, M>();
    feed?.dict?.models.forEach(([, a, b]) => { if (b !== OTHER_MODEL) m.set(`${a}|${b}`, { mk: a, md: b, n: 0 }); });
    feed?.data.items.forEach((c) => { if (!c.mk || !c.md || c.md === OTHER_MODEL) return; const k = `${c.mk}|${c.md}`, x = m.get(k); if (x) x.n++; else m.set(k, { mk: c.mk, md: c.md, n: 1 }); });
    return [...m.values()].sort((a, b) => b.n - a.n);
  }, [feed]);
  const hits = useMemo(() => (q.trim().length < 2 ? [] : suggest(q.trim(), models, feed?.dict ?? null, 7)), [q, models, feed]);
  const pick = (m: { mk: string; md: string }) => { set(m.mk, m.md); setQ(""); setEdit(false); setOwn(null); setHi(0); };

  if (mk && md && !edit) return (
    <div className="sl-car"><b className="display">{carName({ mk, md, t: "" })}</b><button type="button" className="btn ghost sm" onClick={() => setEdit(true)}>{t("Изменить")}</button></div>);
  if (own) return (
    <div className="sl-g">
      <label className="fld"><span>{t("Марка")}</span><input autoFocus value={own.mk} maxLength={40} onChange={(e) => setOwn({ ...own, mk: e.target.value })} /></label>
      <label className="fld"><span>{t("Модель")}</span><input value={own.md} maxLength={40} onChange={(e) => setOwn({ ...own, md: e.target.value })} /></label>
      <div className="sl-row"><button type="button" className="btn sm" disabled={!own.mk.trim() || !own.md.trim()} onClick={() => pick({ mk: own.mk.trim(), md: own.md.trim() })}>{t("Готово")}</button><button type="button" className="btn ghost sm" onClick={() => setOwn(null)}>{t("Назад к списку")}</button></div>
    </div>);
  return (
    <div className="sl-m">
      <div className={`qbox ${err ? "err" : ""}`}><Glyph name="search" s="md" />
        <input id="sell-model" autoFocus={edit} value={q} placeholder={t("Марка и модель")} aria-label={t("Марка и модель")} aria-invalid={!!err} autoComplete="off" autoCorrect="off" spellCheck={false} role="combobox" aria-expanded={hits.length > 0} aria-controls="sell-models"
          onChange={(e) => { setQ(e.target.value); setHi(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
            if (e.key === "Enter") { e.preventDefault(); if (hits[hi]) pick(hits[hi]); }
            if (e.key === "Escape") { setQ(""); setEdit(false); }
          }} />
        {edit && <button type="button" className="ibtn" aria-label={t("Отмена")} onClick={() => { setEdit(false); setQ(""); }}><Glyph name="x" s="sm" /></button>}</div>
      {hits.length > 0 ? (
        <div className="sl-hits" id="sell-models" role="listbox">
          {hits.map((m, i) => <button type="button" key={`${m.mk}|${m.md}`} role="option" aria-selected={i === hi} className={i === hi ? "on" : ""} onPointerMove={() => setHi(i)} onClick={() => pick(m)}><span>{carName({ ...m, t: "" })}</span><Glyph name="right" s="xs" /></button>)}
        </div>
      ) : q.trim().length >= 2 ? <p className="sm dim">{t("Такой модели в списке нет.")}</p>
        : <div className="chips">{models.slice(0, 12).map((m) => <button type="button" key={`${m.mk}|${m.md}`} className="chip" onClick={() => pick(m)}>{m.md}</button>)}</div>}
      {q.trim().length >= 2 && <button type="button" className="link u" onClick={() => setOwn({ mk: hits.length ? "" : q.trim(), md: "" })}>{t("Написать марку и модель самому")}</button>}
    </div>);
}
