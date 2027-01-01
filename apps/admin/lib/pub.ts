// Открытые адреса для сайта: списки машин, фото, заявки; /v1 — то, что доступно после входа (lib/user.ts).
const SITES = () => (process.env.SITE_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const siteOk = (req: Request) => SITES().includes(req.headers.get("origin") ?? "");
export function cors(req: Request, extra: Record<string, string> = {}) {
  return { vary: "Origin", ...(siteOk(req) ? { "access-control-allow-origin": req.headers.get("origin")! } : {}), "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS", "access-control-max-age": "86400", ...extra };
}
/** Закрытый просмотр: по ссылке с ключом PREVIEW_KEY раздел виден и до открытия. */
export const canView = (key: unknown) => { const k = process.env.PREVIEW_KEY ?? ""; return k.length >= 16 && key === k; };
export const viewKey = (req: Request) => new URL(req.url).searchParams.get("view");
/** Адрес посетителя: берём последним, его дописывает наш сервер, а начало заголовка может прислать кто угодно. */
export const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",").pop()!.trim() || "?";
// Ограничение частоты: сервер один, счётчик в памяти.
const hits = new Map<string, number[]>();
export function allow(key: string, max: number, ms: number) {
  const now = Date.now(), a = (hits.get(key) ?? []).filter((t) => t > now - ms);
  if (hits.size > 10_000) hits.clear();
  if (a.length >= max) { hits.set(key, a); return false; }
  hits.set(key, [...a, now]);
  return true;
}
/** Адрес на сайте. Пока раздел закрыт, добавляем ключ закрытого просмотра: сотрудник видит то же, что увидит клиент. */
export const siteUrl = (path: string, open: boolean) => { const k = process.env.PREVIEW_KEY ?? "", u = new URL(path, SITES()[0] ?? "https://dotavto.vercel.app"); if (!open && k.length >= 16) u.searchParams.set("view", k); return u.href; };
