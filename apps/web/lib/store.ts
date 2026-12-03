"use client";
// Личное пользователя: избранное, сохранённые поиски, история просмотров, настройки.
// Пока хранится на устройстве (localStorage); формат записей рассчитан на будущую синхронизацию с аккаунтом:
// у каждой записи есть время, у машины — снимок карточки на момент сохранения (цена, фото, заголовок),
// чтобы показать изменение цены и машины, которые уже продали.
import { useSyncExternalStore } from "react";
import type { Car } from "./data";

export type Snap = { id: number; t: string; p: number | null; ph: string | null; y: number | null; km: number | null; rg: string | null; at: number };
export type Saved = { id: string; q: string; name: string; at: number; seen: number };
export type Settings = { cur: "usd" | "uzs"; theme: "system" | "light" | "dark" };

type State = { fav: Snap[]; recent: Snap[]; searches: Saved[]; settings: Settings };
const KEY = "dotavto.v1";
const INIT: State = { fav: [], recent: [], searches: [], settings: { cur: "usd", theme: "system" } };

let state: State = INIT;
let loaded = false;
const subs = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = { ...INIT, ...JSON.parse(raw), settings: { ...INIT.settings, ...JSON.parse(raw).settings } };
  } catch { /* приватный режим или повреждённые данные — начинаем с чистого */ }
  applyTheme(state.settings.theme);
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY || !e.newValue) return;
    try { state = { ...INIT, ...JSON.parse(e.newValue) }; subs.forEach((f) => f()); } catch { /* пропускаем */ }
  });
}

function commit(next: State) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* нет места или запрещено — живём в памяти */ }
  subs.forEach((f) => f());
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

export const snap = (c: Car): Snap => ({ id: c.id, t: c.t, p: c.p, ph: c.ph[0] ?? null, y: c.y, km: c.km, rg: c.rg, at: Date.now() });

export const store = {
  toggleFav(c: Car) {
    const s = get();
    const on = s.fav.some((f) => f.id === c.id);
    commit({ ...s, fav: on ? s.fav.filter((f) => f.id !== c.id) : [snap(c), ...s.fav] });
    return !on;
  },
  removeFav(id: number) { const s = get(); commit({ ...s, fav: s.fav.filter((f) => f.id !== id) }); },
  viewed(c: Car) {
    const s = get();
    commit({ ...s, recent: [snap(c), ...s.recent.filter((r) => r.id !== c.id)].slice(0, 60) });
  },
  clearRecent() { commit({ ...get(), recent: [] }); },
  saveSearch(q: string, name: string) {
    const s = get();
    if (s.searches.some((x) => x.q === q)) return false;
    const now = Date.now();
    commit({ ...s, searches: [{ id: now.toString(36), q, name, at: now, seen: now }, ...s.searches] });
    return true;
  },
  removeSearch(id: string) { const s = get(); commit({ ...s, searches: s.searches.filter((x) => x.id !== id) }); },
  seenSearch(id: string) {
    const s = get();
    commit({ ...s, searches: s.searches.map((x) => (x.id === id ? { ...x, seen: Date.now() } : x)) });
  },
  setSettings(p: Partial<Settings>) {
    const s = get();
    const settings = { ...s.settings, ...p };
    applyTheme(settings.theme);
    commit({ ...s, settings });
  },
};
