"use client";
// Ссылки Telegram живут около суток: если фото не открылось, берём свежую ссылку из поста (apps/admin/app/pub/photos).
import { IAPI } from "./import/feed";
import { type Box, photoOf } from "./photo-src";

export { type Box, photoOf };
const asked = new Map<string, Promise<string[]>>();
const fresh = new Map<string, string>();  // умершая ссылка -> живая
/** Живая ссылка вместо умершей; null — взять неоткуда (пост удалён, старое сохранённое фото). */
export async function heal(src: string): Promise<string | null> {
  const { u, post, n } = photoOf(src);
  if (!IAPI || !post) return null;
  if (!asked.has(post)) asked.set(post, fetch(`${IAPI}/pub/photos/?p=${post}`, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : [])).catch(() => []));
  const x = (await asked.get(post)!)[n];
  if (!x || x === u) return null;
  fresh.set(u, x);
  return x;
}
export const known = (src: string) => { const { u } = photoOf(src); return fresh.get(u) ?? u; };
/** Открывается ли фото: true / false; null — не дождались ответа (медленная сеть). */
export function probe(src: string): Promise<boolean | null> {
  const load = (u: string) => new Promise<boolean>((done) => {
    const im = new Image();
    im.referrerPolicy = "no-referrer";
    im.onload = () => done(true);
    im.onerror = () => done(false);
    im.src = u;
  });
  const go = async () => { if (await load(known(src))) return true; const x = await heal(src); return !!x && load(x); };
  return Promise.race([go(), new Promise<null>((r) => setTimeout(() => r(null), 7000))]);
}
