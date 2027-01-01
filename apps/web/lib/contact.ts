"use client";
// Номер продавца: сервер читает исходное объявление в момент открытия страницы (apps/admin/lib/contact.ts), в файлах сайта номеров нет.
import { useEffect, useState } from "react";
import type { Car } from "./data";
import { IAPI } from "./import/feed";

export type Contact = { state: "ok" | "sold" | "gone" | "none"; phones: { n: string; note?: string }[]; tg?: string };
/** undefined — ещё грузится, null — узнать не вышло: ведём в исходное объявление. */
export function useContact(c: Car): Contact | null | undefined {
  const [r, setR] = useState<Contact | null>();
  const p = [{ url: c.url, d: c.d }, ...(c.also ?? [])].sort((a, b) => (b.d ?? "").localeCompare(a.d ?? "")).slice(0, 3)
    .map((s) => { const u = s.url ?? "", ab = u.match(/a-bozor\.uz\/.*-(\d+)$/); return ab ? `a-bozor.uz/${ab[1]}` : u.match(/t\.me\/(\w+\/\d+)/)?.[1]; }).filter(Boolean).join(",");
  useEffect(() => {
    if (!IAPI || !p) { setR(null); return; }
    let live = true;
    setR(undefined);
    fetch(`${IAPI}/pub/contact/?p=${p}`, { signal: AbortSignal.timeout(9000) }).then((x) => (x.ok ? (x.json() as Promise<Contact>) : null)).catch(() => null).then((x) => { if (live) setR(x); });
    return () => { live = false; };
  }, [p]);
  return r;
}
/** +998901234567 -> +998 90 123 45 67 */
export const telFmt = (n: string) => n.replace(/^(\+998)(\d\d)(\d{3})(\d\d)(\d\d)$/, "$1 $2 $3 $4 $5");
