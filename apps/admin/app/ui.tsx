"use client";
import { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Glyph, type GlyphName } from "@/app/dots";
import { toast } from "@/app/ui";
import type { Res } from "./actions";

/** Вызов действия: обрыв связи превращаем в понятный текст, а закончившийся вход — в страницу входа. */
export const safe = <T extends Res>(p: Promise<T>): Promise<T | Res> => p.catch((e) => {
  if (String(e?.digest ?? "").startsWith("NEXT_REDIRECT")) { location.reload(); return {}; }
  return { error: "Нет связи с сервером. Попробуйте ещё раз" };
});

/** Отправить изменение и показать ответ внизу экрана. Возвращает, получилось ли. */
export function useSend() {
  const [busy, start] = useTransition();
  const send = useCallback((f: () => Promise<Res>, then?: (r: Res) => void, quiet = false) => start(async () => {
    const r = await safe(f());
    if (r?.error) toast(r.error); else if (r?.ok && !quiet) toast(r.ok);
    then?.(r ?? {});
  }), []);
  return [send, busy] as const;
}

export function Switch({ on, set, label, hint, g, disabled }: { on: boolean; set: (v: boolean) => void; label: string; hint?: string; g?: GlyphName; disabled?: boolean }) {
  return <button type="button" className="sw a-sw" role="switch" aria-checked={on} disabled={disabled} onClick={() => set(!on)}>
    <span className="t">{g && <Glyph name={g} s="sm" />}<span>{label}{hint && <small>{hint}</small>}</span></span><span className="tg" /></button>;
}

/** Опасное действие: первое нажатие спрашивает, второе делает. */
export function Sure({ label, yes, onYes, busy, cls = "ghost" }: { label: string; yes: string; onYes: () => void; busy?: boolean; cls?: string }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (!ask) return; const x = setTimeout(() => setAsk(false), 6000); return () => clearTimeout(x); }, [ask]);
  return ask ? <span className="a-sure"><button type="button" className="btn sm red" autoFocus disabled={busy} onClick={() => { setAsk(false); onYes(); }}>{yes}</button><button type="button" className="btn sm ghost" onClick={() => setAsk(false)}>Отмена</button></span>
    : <button type="button" className={`btn sm ${cls}`} disabled={busy} onClick={() => setAsk(true)}>{label}</button>;
}

/** Заметка сохраняется сама: через секунду после последней буквы или когда ушли из поля. */
export function Note({ value, save, ph }: { value: string; save: (s: string) => Promise<Res>; ph: string }) {
  const [v, setV] = useState(value), [st, setSt] = useState<"" | "wait" | "ok" | "err">(""), was = useRef(value), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const go = async (s: string) => { clearTimeout(timer.current); if (s === was.current) return; const r = await safe(save(s)); if (r.error) setSt("err"); else { was.current = s; setSt("ok"); } };
  return <label className="fld a-note"><span>Заметка для команды<em role="status">{st === "wait" ? "пишете" : st === "ok" ? "сохранено" : st === "err" ? "не сохранилось" : ""}</em></span>
    <textarea value={v} placeholder={ph} maxLength={1000} onChange={(e) => { const s = e.target.value; setV(s); setSt("wait"); clearTimeout(timer.current); timer.current = setTimeout(() => go(s), 1000); }} onBlur={() => go(v)} /></label>;
}

/** Выбор из списка в виде кнопки-капсулы. */
export function Pick({ value, set, opts, label }: { value: string; set: (v: string) => void; opts: [string, string][]; label: string }) {
  return <span className={`a-pick ${value ? "on" : ""}`}><select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><Glyph name="down" s="xs" /></span>;
}

/** Плашка снизу: есть несохранённые изменения. Пока она видна, страницу не закрыть случайно. */
export function SaveBar({ show, text, busy, bad, onSave, onReset }: { show: boolean; text: string; busy: boolean; bad?: boolean; onSave: () => void; onReset: () => void }) {
  useEffect(() => { if (!show) return; const f = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", f); return () => removeEventListener("beforeunload", f); }, [show]);
  return <div className={`a-bar ${show ? "show" : ""}`} aria-hidden={!show} inert={!show}><span>{text}</span><button type="button" className="btn sm ghost" onClick={onReset}>Вернуть</button><button type="button" className="btn sm" disabled={busy || bad} onClick={onSave}>{busy ? "Сохраняем" : "Сохранить"}</button></div>;
}

/** Кладётся внутрь Link: пока следующая страница загружается, вверху бегут точки. */
export function Wait() { return useLinkStatus().pending ? <span className="a-wait" role="status" aria-label="Загружаю"><i /><i /><i /><i /><i /></span> : null; }

/** Страница сама подтягивает новое: пока идёт загрузка машин — часто, иначе раз в полминуты. */
export function Live({ fast = false }: { fast?: boolean }) {
  const r = useRouter();
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") r.refresh(); };
    const x = setInterval(go, fast ? 4000 : 30_000);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(x); document.removeEventListener("visibilitychange", go); };
  }, [r, fast]);
  return null;
}

/** Лицо сотрудника: симметричный узор из точек, у каждой почты свой. */
export function Face({ of, s = 36 }: { of: string; s?: number }) {
  let h = 2166136261;
  for (const c of of) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const on = (x: number, y: number) => (h >>> ((y * 3 + (x > 2 ? 4 - x : x)) % 31)) & 1;
  return <svg className="a-face" width={s} height={s} viewBox="0 0 9 9" aria-hidden>{Array.from({ length: 25 }, (_, i) => { const x = i % 5, y = (i / 5) | 0; return <circle key={i} cx={2.1 + x * 1.2} cy={2.1 + y * 1.2} r={0.45} className={on(x, y) ? "df" : "dg"} />; })}</svg>;
}

/** Ползунок из точек. */
export function Range({ v, set, min, max, step, label, mark }: { v: number; set: (v: number) => void; min: number; max: number; step: number; label: string; mark?: number }) {
  const at = (x: number) => Math.min(1, Math.max(0, (x - min) / (max - min || 1)));
  return <div className="a-range" style={{ ["--p" as string]: at(v) }}><span /><b />{mark != null && <em style={{ ["--m" as string]: at(mark) }} />}<input type="range" aria-label={label} min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} /></div>;
}
export const toNum = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/\s/g, "").replace(",", ".")));
