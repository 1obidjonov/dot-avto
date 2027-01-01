"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { t } from "@/lib/i18n";
import { Glyph } from "./dots";
import { Sheet } from "./ui";

// Единственный список выбора для сайта и админки вместо системного: на компьютере раскрывается у поля, на телефоне выезжает снизу.
type Opt = readonly [string, string];
const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е");

function Options({ id, opts, value, choose, close, cols, phone, label }: { id: string; opts: readonly Opt[]; value: string; choose: (v: string) => void; close: (focus: boolean) => void; cols: number; phone: boolean; label: string }) {
  const find = cols === 1 && opts.length > 18;
  const [q, setQ] = useState(""), list = q ? opts.filter(([, l]) => norm(l).includes(norm(q.trim()))) : opts;
  const [at, setAt] = useState(() => Math.max(0, opts.findIndex(([k]) => k === value)));
  const box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null), typed = useRef({ s: "", t: 0 }), first = useRef(true);
  useEffect(() => { (find && !phone ? inp.current : box.current)?.focus({ preventScroll: true }); }, [find, phone]);
  useLayoutEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>(`[data-i="${at}"]`);
    if (!b || !el) return;
    // прокручиваем только сам список: scrollIntoView сдвинул бы и страницу
    const r = el.getBoundingClientRect(), f = b.getBoundingClientRect();
    if (first.current) b.scrollTop += r.top - f.top - (f.height - r.height) / 2;
    else if (r.top < f.top) b.scrollTop += r.top - f.top; else if (r.bottom > f.bottom) b.scrollTop += r.bottom - f.bottom;
    first.current = false;
  }, [at, q]);
  const key = (e: React.KeyboardEvent) => {
    const go = (n: number) => { e.preventDefault(); setAt(Math.min(list.length - 1, Math.max(0, n))); }, text = e.target === inp.current;
    if (e.key === "ArrowDown") go(at + cols); else if (e.key === "ArrowUp") go(at - cols);
    else if (!text && e.key === "ArrowRight") go(at + 1); else if (!text && e.key === "ArrowLeft") go(at - 1);
    else if (!text && e.key === "Home") go(0); else if (!text && e.key === "End") go(list.length - 1);
    else if (e.key === "Enter" || (!text && e.key === " ")) { e.preventDefault(); if (list[at]) choose(list[at][0]); }
    else if (e.key === "Escape" && !phone) { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === "Tab" && !phone) close(true);
    else if (!text && e.key.length === 1 && !e.metaKey && !e.ctrlKey) { // набор первых букв или цифр года
      const now = Date.now(), s = (now - typed.current.t < 900 ? typed.current.s : "") + norm(e.key), i = list.findIndex(([, l]) => norm(l).startsWith(s));
      typed.current = { s, t: now }; if (i >= 0) setAt(i);
    }
  };
  return (
    <div className="pk-in" onKeyDown={key}>
      {find && <label className="pk-q"><Glyph name="search" s="sm" /><input ref={inp} value={q} placeholder={t("Найти")} aria-label={t("Найти")} autoComplete="off" spellCheck={false} onChange={(e) => { setQ(e.target.value); setAt(0); }} /></label>}
      <div ref={box} id={id} className={`pk-l ${cols > 1 ? "cells" : ""}`} style={{ ["--n" as string]: cols }} role="listbox" aria-label={label} tabIndex={-1} aria-activedescendant={list[at] ? `${id}-${at}` : undefined}>
        {list.map(([k, l], i) => <button type="button" key={k} id={`${id}-${i}`} data-i={i} role="option" tabIndex={-1} aria-selected={k === value} className={`${k === value ? "on" : ""} ${i === at && !phone ? "at" : ""}`} onPointerMove={() => { if (i !== at) setAt(i); }} onClick={() => choose(k)}>{l}</button>)}
        {!list.length && <p className="sm dim">{t("Ничего не нашлось")}</p>}
      </div>
    </div>);
}

export function Pick({ value, set, opts, label, cls = "", cols = 1, invalid, onClose }: { value: string; set: (v: string) => void; opts: readonly Opt[]; label: string; cls?: string; cols?: number; invalid?: boolean; onClose?: () => void }) {
  const [open, setOpen] = useState<"" | "pop" | "sheet">(""), [pos, setPos] = useState<React.CSSProperties>({});
  const btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null), id = useId();
  const close = (focus: boolean) => { setOpen(""); onClose?.(); if (focus) btn.current?.focus({ preventScroll: true }); };
  const off = useRef(close); off.current = close;
  const show = () => {
    if (open) return close(true);
    if (!matchMedia("(min-width: 900px)").matches) return setOpen("sheet");
    const host = btn.current!.closest(".fld") ?? btn.current!, r = host.getBoundingClientRect(), under = innerHeight - r.bottom - 20, over = r.top - 20, up = under < 280 && over > under;
    const w = Math.max(r.width, cols > 1 ? 300 : 220);
    setPos({ width: w, left: Math.max(12, Math.min(r.left, document.documentElement.clientWidth - w - 12)) + scrollX, maxHeight: Math.min(388, up ? over : under), ...(up ? { top: r.top + scrollY - 8, translate: "0 -100%" } : { top: r.bottom + scrollY + 8 }) });
    setOpen("pop");
  };
  useEffect(() => {
    if (open !== "pop") return;
    const out = (e: Event) => { const x = e.target as Node; if (!pop.current?.contains(x) && !btn.current?.contains(x)) off.current(false); };
    const scr = (e: Event) => { if (e.target !== document && !pop.current?.contains(e.target as Node)) off.current(false); }, size = () => off.current(false);
    document.addEventListener("pointerdown", out); document.addEventListener("scroll", scr, true); addEventListener("resize", size);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("scroll", scr, true); removeEventListener("resize", size); };
  }, [open]);
  const now = opts.find(([k]) => k === value)?.[1] ?? "";
  const body = open && <Options id={id} opts={opts} value={value} cols={cols} phone={open === "sheet"} label={label} close={close} choose={(v) => { set(v); close(true); }} />;
  return <>
    <button ref={btn} type="button" className={`pk ${cls}`} role="combobox" aria-haspopup="listbox" aria-expanded={!!open} aria-controls={open ? id : undefined} aria-label={label} aria-invalid={invalid || undefined}
      onClick={show} onKeyDown={(e) => { if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); show(); } }}><span>{now}</span><Glyph name="down" s="xs" /></button>
    {open === "pop" && createPortal(<div ref={pop} className="pop pk-pop" style={pos}>{body}</div>, document.body)}
    {open === "sheet" && <Sheet title={label} onClose={() => close(true)} cls="pk-sheet">{body}</Sheet>}
  </>;
}
