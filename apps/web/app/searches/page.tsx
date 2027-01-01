"use client";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { useMemo } from "react";
import { fmt, plural } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { useImport } from "@/lib/import/feed";
import { EMPTY, type FKey, fromQuery, isImpQ, matcher } from "@/lib/filters";
import { parseQuery } from "@/lib/search";
import { store, useStore } from "@/lib/store";
import { TgAlerts } from "../alerts";
import { DotLoader, Glyph } from "../dots";
import { toast } from "../ui";

export default function Searches() {
  const me = useStore();
  const local = useFeed(), china = useImport(me.searches.some((s) => isImpQ(s.q)));
  // для каждого поиска: сколько машин сейчас и сколько новых с последнего просмотра
  const stats = useMemo(() => {
    return new Map<string, { all: number; fresh: number }>(me.searches.flatMap((s) => {
      const feed = isImpQ(s.q) ? china?.cat : local;
      if (!feed) return [];
      const f = fromQuery(s.q);
      const parsed = parseQuery(f.q, feed.dict);
      const eff = { ...f } as Record<string, string | boolean>;
      for (const [k, v] of Object.entries(parsed.filters)) if (eff[k] === EMPTY[k as FKey]) eff[k] = v as string | boolean;
      const xs = feed.data.items.filter(matcher(eff as typeof f, feed.market));
      return [[s.id, { all: xs.length, fresh: xs.filter((c) => c.d && new Date(c.d).getTime() > s.seen).length }] as [string, { all: number; fresh: number }]];
    }));
  }, [local, china, me.searches]);
  return (
    <main className="wrap">
      <div className="page-h">
        <h1 className="display" style={{ fontSize: "clamp(34px, 5vw, 52px)" }}>{t("Мои поиски")}</h1>
        <p className="sm dim" style={{ margin: 0, maxWidth: 560 }}>{t("Сохраните поиск в ленте кнопкой с колокольчиком — здесь будет видно, сколько машин появилось с прошлого раза.")}</p>
      </div>
      {me.searches.some((s) => !isImpQ(s.q)) && <TgAlerts sub="Напишем, как только по вашему поиску появится новая машина." back="/searches/" />}
      {me.searches.length === 0 ? (
        <div className="blank">
          <Glyph name="bell" s="xl" />
          <p className="title" style={{ margin: 0 }}>{t("Сохранённых поисков пока нет")}</p>
          <p className="sm dim" style={{ margin: 0, maxWidth: 440 }}>{t("Найдите машину в ленте — например, «кобальт 2020 автомат до 12к» — и нажмите на колокольчик.")}</p>
          <Link href="/cars/" className="btn">{t("Начать поиск")}</Link>
        </div>
      ) : (
        <div className="stack">
          {me.searches.map((s, i) => {
            const st = stats.get(s.id);
            return (
              <div key={s.id} className={`search-row ${st && st.fresh > 0 ? "glow" : ""}`} style={{ ["--i" as string]: i }}>
                <div className="tp">
                  <span className="title">{s.name}</span>
                  <button className="ibtn" onClick={() => { store.removeSearch(s.id); toast("Поиск удалён", { label: "Вернуть", run: () => store.putBack({ searches: [s] }) }); }} aria-label={t("Удалить поиск")}><Glyph name="trash" s="sm" /></button>
                </div>
                <div className="tp">
                  {st ? <span className="newn">{st.fresh > 0 && <i />}{st.fresh > 0 ? `${fmt(st.fresh)} ${plural(st.fresh, "новая", "новые", "новых")} · ` : ""}{fmt(st.all)} {plural(st.all, "машина", "машины", "машин")}</span> : <DotLoader />}
                  <Link className="btn sm" href={`${isImpQ(s.q) ? "/import/" : "/cars/"}?${s.q}`} onClick={() => store.seenSearch(s.id)}>{t("Смотреть")}</Link>
                </div>
              </div>);
          })}
        </div>
      )}
    </main>
  );
}
