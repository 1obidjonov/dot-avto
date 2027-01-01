"use client";
// Мои объявления: одна копия на сайт, обновляется после каждого действия и при возврате на вкладку.
import { useEffect, useSyncExternalStore } from "react";
import { ApiError, api } from "./account";
import type { MyAd } from "./ad";
import { plural } from "./data";
import { t } from "./i18n";
import { store, useStore } from "./store";

type S = { of: string; ads: MyAd[] | null; err: boolean };
let st: S = { of: "", ads: null, err: false };
const subs = new Set<() => void>();
const set = (p: Partial<S>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
const none: S = { of: "", ads: null, err: false };

export async function reload(token: string, user: string) {
  if (st.of !== user) set({ of: user, ads: null, err: false });
  try { const r = await api.ads(token); if (st.of === user) set({ ads: r.ads, err: false }); } catch (e) { if (e instanceof ApiError && e.status === 401) store.expire(); else if (st.of === user) set({ err: true }); }
}
export const patchMine = (ad: MyAd) => set({ ads: st.ads?.some((x) => x.id === ad.id) ? st.ads.map((x) => (x.id === ad.id ? ad : x)) : [ad, ...(st.ads ?? [])] });
export const dropMine = (id: number) => set({ ads: st.ads?.filter((x) => x.id !== id) ?? null });

/** ads: null — ещё грузится или не вошли. */
export function useMyAds(on = true) {
  const { acct } = useStore(), token = acct && !acct.expired && on ? acct.token : "", user = acct?.user.id ?? "";
  const s = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => st, () => none);
  useEffect(() => {
    if (!token) return;
    const go = () => { if (document.visibilityState === "visible") void reload(token, user); };
    go();
    document.addEventListener("visibilitychange", go);
    return () => document.removeEventListener("visibilitychange", go);
  }, [token, user]);
  const live = !!token && s.of === user;
  return { token, ads: live ? s.ads : null, err: live && s.err };
}

export const left = (a: MyAd) => (a.until ? Math.ceil((new Date(a.until).getTime() - Date.now()) / 864e5) : 0);
export const old = (a: MyAd) => a.status === "live" && left(a) <= 0;
/** Что сейчас с объявлением, словами. */
export function adState(a: MyAd): { k: string; text: string; sub: string } {
  const n = left(a);
  if (a.status === "review") return { k: "wait", text: t("На проверке"), sub: t("Посмотрим и откроем на сайте.") };
  if (a.status === "rejected") return { k: "bad", text: t("Не прошло проверку"), sub: a.reason ? t(a.reason) : "" };
  if (a.status === "sold") return { k: "off", text: t("Продана"), sub: "" };
  if (a.status === "hidden") return { k: "off", text: t("Скрыто с сайта"), sub: t("Видите только вы.") };
  return n <= 0 ? { k: "bad", text: t("Срок вышел"), sub: t("Продлите, если ещё продаёте.") } : { k: "on", text: t("На сайте"), sub: t("ещё {n} {u}", { n, u: plural(n, "день", "дня", "дней") }) };
}
