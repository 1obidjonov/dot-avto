"use client";
// Мои объявления: одна копия на сайт, обновляется после каждого действия и при возврате на вкладку.
import { useEffect, useSyncExternalStore } from "react";
import { ApiError, api } from "./account";
import type { MyAd } from "./ad";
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
