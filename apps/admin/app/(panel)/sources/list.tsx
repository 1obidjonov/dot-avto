"use client";
import Link from "next/link";
import { startTransition, useOptimistic } from "react";
import { Glyph } from "@/app/dots";
import { toast } from "@/app/ui";
import type { Source } from "../../../lib/garage";
import { n, pl, since } from "../../../lib/labels";
import { switchSource } from "../../actions";
import { safe } from "../../ui";

const ago = (d: string) => { const s = since(d); return s === "только что" ? s : `${s} назад`; };
export function Sources({ list, tg, ext }: { list: Source[]; tg: string; ext: string }) {
  const [xs, patch] = useOptimistic(list, (a: Source[], x: { src: string; off: boolean }) => a.map((s) => (s.src === x.src ? { ...s, off: x.off } : s)));
  const flip = (s: Source, on: boolean, back = false) => startTransition(async () => {
    patch({ src: s.src, off: !on });
    const r = await safe(switchSource(s.src, on));
    if (r.error) return toast(r.error);
    toast(on ? `${s.name} снова на сайте` : `${s.name}: ${n(s.n)} ${pl(s.n, "машина убрана", "машины убраны", "машин убрано")} с сайта`, back ? undefined : { label: "Вернуть", run: () => flip(s, !on, true) });
  });
  const top = Math.max(1, ...xs.filter((s) => !s.site).map((s) => s.week));
  const part = (h: string, at: string, rows: Source[], dots: boolean) => rows.length > 0 && <section><div className="hd"><h2 className="h">{h}</h2><p>{at ? `Обновлено ${ago(at)}.` : ""}</p></div>
    <div className="so">{rows.map((s) => <div key={s.src} className={`so-r ${s.off ? "off" : ""}`}>
      <span className="nm"><b><Link href={`/cars/?src=${encodeURIComponent(s.src)}`}>{s.name}</Link><a className="ibtn" href={s.url} target="_blank" rel="noopener" aria-label={`Открыть ${s.name}`}><Glyph name="ext" s="xs" /></a></b><small>{s.off ? "выключен" : s.last ? `последнее объявление ${ago(s.last)}` : "машин пока нет"}</small></span>
      <span className="bar" aria-hidden>{dots && Array.from({ length: 14 }, (_, i) => <i key={i} className={i < Math.ceil((s.week / top) * 14) ? "on" : ""} />)}</span>
      <span className="v"><b>{n(s.n)}</b><small>на сайте</small></span><span className="v"><b>{n(s.week)}</b><small>за неделю</small></span><span className="v x"><b>{n(s.day)}</b><small>за сутки</small></span>
      <button type="button" className="sw so-s" role="switch" aria-checked={!s.off} aria-label={`${s.name}: показывать на сайте`} onClick={() => flip(s, s.off)}><span className="tg" /></button></div>)}</div></section>;
  return <>{part("Площадки", ext, xs.filter((s) => s.site), false)}{part("Каналы Telegram", tg, xs.filter((s) => !s.site), true)}</>;
}
