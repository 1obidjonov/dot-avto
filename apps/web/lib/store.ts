"use client";
// Личное пользователя: избранное, сохранённые поиски, история просмотров, настройки.
// Хранится на устройстве (localStorage). После входа через dot ID каждое изменение становится операцией
// и уходит на сервер (POST /v1/sync, docs/api/account.md), а изменения с других устройств приходят обратно.
// У каждой записи есть время, у машины — снимок карточки на момент сохранения (цена, фото, заголовок),
// чтобы показать изменение цены и машины, которые уже продали.
import { blurOf, isExt } from "./ext";
import { useSyncExternalStore } from "react";
import type { Car } from "./data";
import { type Kind, type Op, type User, ApiError, accountsOn, api } from "./account";

export type Snap = { id: number; t: string; p: number | null; ph: string | null; y: number | null; km: number | null; rg: string | null; at: number };
export type Saved = { id: string; q: string; name: string; at: number; seen: number };
export type Settings = { cur: "usd" | "uzs"; theme: "system" | "light" | "dark" };
/** Вход на этом устройстве. ops — изменения, ещё не принятые сервером; synced — время последней удачной синхронизации. */
export type Acct = { token: string; user: User; cursor: string | null; ops: Op[]; synced: number; err: "net" | null; expired: boolean };

type Mine = { fav: Snap[]; recent: Snap[]; searches: Saved[] };
type State = Mine & { settings: Settings; acct: Acct | null };
const KEY = "dotavto.v1";
const KEPT = "dotavto.v1.device"; // личное устройства, которое не стали переносить в аккаунт: вернётся после выхода
const RECENT = 60;
const BATCH = 200;
const INIT: State = { fav: [], recent: [], searches: [], settings: { cur: "usd", theme: "system" }, acct: null };
const OPTS: { [K in keyof Settings]: Settings[K][] } = { cur: ["usd", "uzs"], theme: ["system", "light", "dark"] };

let state: State = INIT;
let loaded = false;
const subs = new Set<() => void>();

function parse(raw: string): State {
  const j = JSON.parse(raw);
  return { ...INIT, ...j, settings: { ...INIT.settings, ...j.settings }, acct: j.acct ? { err: null, expired: false, ...j.acct } : null };
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = parse(raw);
  } catch { /* приватный режим или повреждённые данные — начинаем с чистого */ }
  applyTheme(state.settings.theme);
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try { state = parse(e.newValue); applyTheme(state.settings.theme); subs.forEach((f) => f()); } catch { /* пропускаем */ }
  });
  if (accountsOn) {
    // Синхронизация: при открытии, при возврате на вкладку, при появлении сети и раз в минуту, пока вкладка видна.
    const fg = () => document.visibilityState === "visible";
    document.addEventListener("visibilitychange", () => { if (fg()) void sync(); });
    window.addEventListener("online", () => void sync());
    setInterval(() => { if (fg()) void sync(); }, 60_000);
    setTimeout(() => void sync(), 0);
  }
}

const opKey = (o: Op) => `${o.k}:${o.id}`;
/** Очередь изменений: по каждой записи важна только последняя операция. */
function enqueue(q: Op[], ops: Op[]) {
  const m = new Map(q.map((o) => [opKey(o), o]));
  for (const o of ops) { m.delete(opKey(o)); m.set(opKey(o), o); }
  return [...m.values()];
}

function commit(next: State, ops: Op[] = []) {
  if (next.acct && ops.length) next = { ...next, acct: { ...next.acct, ops: enqueue(next.acct.ops, ops) } };
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* нет места или запрещено — живём в памяти */ }
  subs.forEach((f) => f());
  if (next.acct && ops.length) soon();
}

function applyTheme(t: Settings["theme"]) {
  if (typeof document === "undefined") return;
  if (t === "system") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

const subscribe = (f: () => void) => { load(); subs.add(f); return () => { subs.delete(f); }; };
const get = () => { load(); return state; };
const getServer = () => INIT;

/** Всё состояние; на сервере и в первом кадре — пустое, затем подхватывается из устройства. */
export const useStore = () => useSyncExternalStore(subscribe, get, getServer);

export const snap = (c: Car): Snap => ({ id: c.id, t: c.t, p: c.p, ph: c.ph[0] ?? (isExt(c.id) ? blurOf(c) : null), y: c.y, km: c.km, rg: c.rg, at: Date.now() });

const put = (k: Kind, id: string | number, v: unknown, t = Date.now()): Op => ({ k, id: String(id), v, t });
const del = (k: Kind, id: string | number): Op => put(k, id, null);
const byAt = <T extends { at: number }>(a: T, b: T) => b.at - a.at;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** Применить операции к состоянию (свои или пришедшие с сервера). */
function applyOps(s: State, ops: Op[]): State {
  if (!ops.length) return s;
  const fav = new Map(s.fav.map((x) => [String(x.id), x]));
  const recent = new Map(s.recent.map((x) => [String(x.id), x]));
  const searches = new Map(s.searches.map((x) => [x.id, x]));
  let settings = s.settings;
  for (const o of ops) {
    const m = o.k === "fav" ? fav : o.k === "recent" ? recent : o.k === "search" ? searches : null;
    if (m) {
      if (o.v === null) m.delete(o.id);
      else if (isObj(o.v) && typeof o.v.at === "number") (m as Map<string, unknown>).set(o.id, o.v);
    } else if (o.k === "set" && o.id in OPTS) {
      const k = o.id as keyof Settings;
      const v = o.v === null ? INIT.settings[k] : o.v;
      if ((OPTS[k] as unknown[]).includes(v)) settings = { ...settings, [k]: v };
    }
  }
  if (settings.theme !== s.settings.theme) applyTheme(settings.theme);
  return {
    ...s, settings,
    fav: [...fav.values()].sort(byAt),
    recent: [...recent.values()].sort(byAt).slice(0, RECENT),
    searches: [...searches.values()].sort(byAt),
  };
}

/** Один и тот же поиск, сохранённый на двух устройствах до синхронизации: оставляем более ранний. */
function dupSearches(s: State): Op[] {
  const seen = new Set<string>();
  return [...s.searches].sort((a, b) => a.at - b.at).flatMap((x) => (seen.has(x.q) ? [del("search", x.id)] : (seen.add(x.q), [])));
}

const mineOps = (s: Mine): Op[] => [
  ...s.fav.map((x) => put("fav", x.id, x, x.at)),
  ...s.recent.map((x) => put("recent", x.id, x, x.at)),
  ...s.searches.map((x) => put("search", x.id, x, x.at)),
];
const EMPTY: Mine = { fav: [], recent: [], searches: [] };
const hasMine = (s: Mine) => s.fav.length + s.recent.length + s.searches.length > 0;

// ——— синхронизация ———
let running: Promise<void> | null = null;
let again = false;
let asked = 0; // сколько раз уже пришёл ответ whoami: синхронизация, начатая раньше него, несёт старое имя
let timer: ReturnType<typeof setTimeout> | undefined;
const soon = (ms = 800) => { clearTimeout(timer); timer = setTimeout(() => void sync(), ms); };
const setAcct = (p: Partial<Acct>) => { const s = get(); if (s.acct) commit({ ...s, acct: { ...s.acct, ...p } }); };

/** Отправить накопленное и забрать чужие изменения. Повторный вызов во время синхронизации — ещё один круг после неё. */
export function sync(): Promise<void> {
  if (running) { again = true; return running; }
  const a = get().acct;
  if (!accountsOn || !a || a.expired) return Promise.resolve();
  running = (async () => {
    try {
      for (let i = 0; i < 50; i++) {
        const cur = get().acct;
        if (!cur || cur.token !== a.token || cur.expired) return;
        const sent = cur.ops.slice(0, BATCH);
        const was = asked;
        const r = await api.sync(cur.token, cur.cursor, sent);
        const s = get();
        if (!s.acct || s.acct.token !== a.token) return; // вышли, пока запрос был в пути
        // Отправленное принято; то, что изменилось за время запроса, уйдёт следующим кругом.
        const rest = s.acct.ops.filter((o) => !sent.some((x) => opKey(x) === opKey(o) && x.t === o.t));
        const base = cur.cursor === null || r.reset ? { ...s, ...EMPTY } : s;
        const next = applyOps(applyOps(base, r.changes), rest);
        commit({ ...next, acct: { ...s.acct, user: r.user && was === asked ? r.user : s.acct.user, cursor: r.cursor, ops: rest, synced: Date.now(), err: null } }, dupSearches(next));
        if (!r.more && !get().acct?.ops.length) break;
      }
    } catch (e) {
      const st = e instanceof ApiError ? e.status : 0;
      if (st === 401) setAcct({ expired: true, err: null });
      else if (st === 400) setAcct({ ops: get().acct?.ops.slice(BATCH) ?? [], err: null }); // сервер не принял пачку — не застреваем на ней
      else setAcct({ err: "net" });
    } finally {
      running = null;
      if (again) { again = false; soon(0); }
    }
  })();
  return running;
}

/** Что лежит на устройстве до входа — для вопроса о переносе. null — спрашивать не о чем. */
export function deviceData(): { fav: number; recent: number; searches: number } | null {
  const s = get();
  if (s.acct || !hasMine(s)) return null;
  return { fav: s.fav.length, recent: s.recent.length, searches: s.searches.length };
}

function readKept(): Mine | null {
  try { const j = JSON.parse(localStorage.getItem(KEPT) ?? "null"); return j ? { ...EMPTY, ...j } : null; } catch { return null; }
}

export const store = {
  toggleFav(c: Car) {
    const s = get();
    const on = s.fav.some((f) => f.id === c.id);
    const sn = snap(c);
    commit({ ...s, fav: on ? s.fav.filter((f) => f.id !== c.id) : [sn, ...s.fav] }, [on ? del("fav", c.id) : put("fav", c.id, sn)]);
    return !on;
  },
  /** «Вернуть» после удаления: записи встают на прежние места по времени. */
  putBack(x: Partial<Pick<Mine, "fav" | "recent" | "searches">>) {
    const s = get(), join = <T extends { id: number | string; at: number }>(a: T[], b: T[] = []) => [...a, ...b.filter((y) => !a.some((z) => z.id === y.id))].sort((p, q) => q.at - p.at);
    commit({ ...s, fav: join(s.fav, x.fav), recent: join(s.recent, x.recent), searches: join(s.searches, x.searches) },
      [...(x.fav ?? []).map((v) => put("fav", v.id, v)), ...(x.recent ?? []).map((v) => put("recent", v.id, v)), ...(x.searches ?? []).map((v) => put("search", v.id, v))]);
  },
  removeFav(id: number) { const s = get(); commit({ ...s, fav: s.fav.filter((f) => f.id !== id) }, [del("fav", id)]); },
  viewed(c: Car) {
    const s = get();
    const sn = snap(c);
    commit({ ...s, recent: [sn, ...s.recent.filter((r) => r.id !== c.id)].slice(0, RECENT) }, [put("recent", c.id, sn)]);
  },
  clearRecent() { const s = get(); commit({ ...s, recent: [] }, s.recent.map((r) => del("recent", r.id))); },
  saveSearch(q: string, name: string) {
    const s = get();
    if (s.searches.some((x) => x.q === q)) return false;
    const now = Date.now();
    // id из самого поиска: один поиск, сохранённый на двух устройствах, станет одной записью.
    let h = 2166136261;
    for (let i = 0; i < q.length; i++) h = Math.imul(h ^ q.charCodeAt(i), 16777619);
    const x: Saved = { id: "q" + (h >>> 0).toString(36), q, name, at: now, seen: now };
    commit({ ...s, searches: [x, ...s.searches] }, [put("search", x.id, x)]);
    return true;
  },
  removeSearch(id: string) { const s = get(); commit({ ...s, searches: s.searches.filter((x) => x.id !== id) }, [del("search", id)]); },
  seenSearch(id: string) {
    const s = get();
    const x = s.searches.find((v) => v.id === id);
    if (!x) return;
    const y = { ...x, seen: Date.now() };
    commit({ ...s, searches: s.searches.map((v) => (v.id === id ? y : v)) }, [put("search", id, y)]);
  },
  setSettings(p: Partial<Settings>) {
    const s = get();
    const settings = { ...s.settings, ...p };
    applyTheme(settings.theme);
    commit({ ...s, settings }, (Object.keys(p) as (keyof Settings)[]).map((k) => put("set", k, settings[k])));
  },

  /** Вошли через dot ID. transfer — перенести личное устройства в аккаунт (иначе оно отложится до выхода). */
  signIn(token: string, user: User, transfer: boolean) {
    const s = get();
    const acct: Acct = { token, user, cursor: null, ops: [], synced: 0, err: null, expired: false };
    if (s.acct?.user.id === user.id) {
      // Тот же человек после истёкшего сеанса: всё накопленное остаётся и уходит на сервер.
      commit({ ...s, acct: { ...s.acct, token, user, expired: false, err: null } });
    } else if (s.acct) {
      // Другой аккаунт на этом устройстве: личное прежнего не смешиваем.
      commit({ ...s, ...EMPTY, acct });
    } else if (transfer) {
      // Настройки с t = 0: если в аккаунте они уже есть, важнее они.
      const sets = (Object.keys(OPTS) as (keyof Settings)[]).map((k) => put("set", k, s.settings[k], 0));
      commit({ ...s, acct }, [...mineOps(s), ...sets]);
    } else {
      if (hasMine(s)) try { localStorage.setItem(KEPT, JSON.stringify({ fav: s.fav, recent: s.recent, searches: s.searches })); } catch { /* не вышло — значит не вернём */ }
      commit({ ...s, ...EMPTY, acct });
    }
    return sync();
  },

  /** Выйти на этом устройстве: личное аккаунта убираем, отложенное до входа — возвращаем. */
  async signOut() {
    const a = get().acct;
    if (!a) return;
    if (a.ops.length && !a.expired) await Promise.race([sync(), new Promise((r) => setTimeout(r, 3000))]);
    if (!a.expired) api.logout(a.token).catch(() => { /* сеанс истечёт сам */ });
    store.forget();
  },

  /** Удалить личное dot.avto на сервере (аккаунт dot остаётся) и выйти. Ошибка — исключение. */
  async wipe() {
    const a = get().acct;
    if (!a) return;
    await api.wipe(a.token);
    store.forget();
  },

  /** Забрать из dot ID свежие имя, ник и фото. Нет сети — остаётся прежнее. */
  async whoami() {
    const a = get().acct;
    if (!accountsOn || !a || a.expired) return;
    try { const { user } = await api.me(a.token); if (get().acct?.token === a.token) { asked++; setAcct({ user }); } } catch (e) { if (e instanceof ApiError && e.status === 401 && get().acct?.token === a.token) store.expire(); }
  },

  /** Сервер ответил, что сеанс закончился. */
  expire() { setAcct({ expired: true, err: null }); },

  /** Убрать аккаунт с устройства без запросов к серверу. */
  forget() {
    const kept = readKept();
    try { localStorage.removeItem(KEPT); } catch { /* пропускаем */ }
    commit({ ...get(), ...EMPTY, ...kept, acct: null });
  },
};
