// Аккаунт dot.avto: вход через dot ID и запросы к API (сервер — apps/admin). Контракт: docs/api/account.md.
// Адреса задаются при сборке: NEXT_PUBLIC_API — API, если он не там же, где админка (пусто — вход выключен), NEXT_PUBLIC_DOT_ID — общий вход dot ID.
import type { AdIn, MyAd } from "./ad";

export const API = (process.env.NEXT_PUBLIC_API ?? process.env.NEXT_PUBLIC_IMPORT_API ?? "").replace(/\/$/, "");
export const DOT = (process.env.NEXT_PUBLIC_DOT_ID || "https://dot-id.vercel.app").replace(/\/$/, "");
/** Общий бот dot, сразу на проверке объявления. */
export const CHECK_BOT = "https://t.me/dotofficial_bot?start=check";
export const accountsOn = API !== "";

export type Kind = "fav" | "recent" | "search" | "set";
/** Изменение одной записи: v = null — удалить, t — время изменения на устройстве. */
export type Op = { k: Kind; id: string; v: unknown; t: number };
/** name, nick и photo человек ведёт в dot ID; пусто — не указал. Из почты имя не делаем. */
export type User = { id: string; email: string; name?: string | null; nick?: string | null; photo?: string | null };
/** Как обращаемся к человеку: имя, нет имени — ник. Пусто — ни того, ни другого. */
export const callOf = (u: User) => u.name || (u.nick ? `@${u.nick}` : "");
/** Разделы страницы аккаунта dot ID. */
export const ID_PAGE = { home: `${DOT}/`, profile: `${DOT}/#profile`, signin: `${DOT}/#signin`, where: `${DOT}/#where` };
export type SyncRes = { cursor: string; changes: Op[]; more: boolean; reset?: boolean; user?: User };

/** on — сообщения приходят; linked — бот подключён; link — ссылка, которая его подключит; want — человек включил. */
export type Alerts = { on: boolean; linked: boolean; link: string | null; want: boolean };

/** status 0 — нет сети или сервер не ответил. */
export class ApiError extends Error {
  status: number; code: string; fields?: [string, string][];
  constructor(status: number, code: string, fields?: [string, string][]) { super(code); this.status = status; this.code = code; this.fields = fields; }
}

async function call<T>(path: string, { method = "POST", body, token }: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const form = body instanceof FormData;
  if (body !== undefined && !form) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  let r: Response;
  try {
    r = await fetch(`${API}${path}/`, { method, headers, body: form ? body : body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "net");
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, typeof j?.error === "string" ? j.error : "bad", Array.isArray(j?.fields) ? j.fields : undefined);
  return j as T;
}

export const api = {
  redeem: (code: string, verifier: string) =>
    call<{ token: string; user: User; created: boolean }>("/v1/auth/dot", { body: { code, verifier } }),
  logout: (token: string) => call<object>("/v1/auth/logout", { token, body: {} }),
  me: (token: string) => call<{ user: User }>("/v1/me", { method: "GET", token }),
  sync: (token: string, cursor: string | null, ops: Op[]) => call<SyncRes>("/v1/sync", { token, body: { cursor, ops } }),
  ads: (token: string) => call<{ ads: MyAd[]; blocked: boolean }>("/v1/ads", { method: "GET", token }),
  /** Подать (id нет) или исправить своё объявление. */
  putAd: (token: string, ad: AdIn, id?: number) => call<{ ad: MyAd }>(id ? `/v1/ads/${id}` : "/v1/ads", { method: id ? "PATCH" : "POST", token, body: ad }),
  actAd: (token: string, id: number, act: "sold" | "hide" | "show" | "renew") => call<{ ad: MyAd }>(`/v1/ads/${id}`, { method: "PATCH", token, body: { act } }),
  /** Сообщения от бота dot в Telegram: о новых машинах по поискам и о снижении цены в избранном. */
  alerts: (token: string, set?: { on: boolean; lang: string }) => call<Alerts>("/v1/alerts", set ? { token, body: set } : { method: "GET", token }),
  delAd: (token: string, id: number) => call<object>(`/v1/ads/${id}`, { method: "DELETE", token }),
  photo: (token: string, big: Blob, small: Blob) => { const f = new FormData(); f.append("big", big); f.append("small", small); return call<{ id: string }>("/v1/photos", { token, body: f }); },
  wipe: (token: string) => call<object>("/v1/me", { method: "DELETE", token }),
};

// ——— dot ID: вход с одноразовым кодом и PKCE ———
// verifier остаётся на устройстве; dot возвращает код на /login/, сервер dot.avto меняет код + verifier на почту.
const PEND = "dotavto.login";
const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rnd = (n: number) => b64u(crypto.getRandomValues(new Uint8Array(n)));

export const returnUrl = () => `${location.origin}/login/`;

/** Уходим в dot ID. back — куда вернуть человека после входа; replace — не оставлять страницу входа в истории. */
export async function startLogin(back: string, replace = false) {
  const verifier = rnd(32), state = rnd(16);
  const challenge = b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  // localStorage, а не sessionStorage: подтверждение почты в dot может открыть новую вкладку.
  localStorage.setItem(PEND, JSON.stringify({ verifier, state, back, at: Date.now() }));
  location[replace ? "replace" : "assign"](`${DOT}/connect?${new URLSearchParams({ app: "avto", return: returnUrl(), state, challenge })}`);
}

/** Вернулись из dot: сверяем state и забираем verifier (одноразово). */
export function takeLogin(state: string): { verifier: string; back: string } | null {
  try {
    const p = JSON.parse(localStorage.getItem(PEND) ?? "null");
    localStorage.removeItem(PEND);
    if (!p || p.state !== state || Date.now() - p.at > 30 * 60_000) return null;
    return { verifier: p.verifier, back: typeof p.back === "string" && /^\/(?!\/)/.test(p.back) ? p.back : "/me/" };
  } catch {
    return null;
  }
}
