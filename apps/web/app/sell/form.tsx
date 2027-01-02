"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, accountsOn, api, startLogin } from "@/lib/account";
import { type AdIn, type AdKey, COLORS, EMPTY_AD, FUELS, LIVE_DAYS, MAX_PHOTOS, MAX_TEXT, type MyAd, PAINT, REGIONS, TRANSM, check, hasPos, recheck, tidy } from "@/lib/ad";
import { fmtTel, telFmt } from "@/lib/contact";
import { fmt, fmtUzs } from "@/lib/data";
import { useFeed } from "@/lib/feed";
import { t } from "@/lib/i18n";
import { patchMine, useMyAds } from "@/lib/myads";
import { draftCar, shotUrl } from "@/lib/own";
import { pack, shots } from "@/lib/shots";
import { store, useStore } from "@/lib/store";
import { DotLoader, Glyph, MarketBar } from "../dots";
import { CarScene } from "../scene";
import { Pick } from "../pick";
import { CarCard, MarketMark, toast } from "../ui";
import { ModelPick } from "./model";
import { Photos, type Shot } from "./photos";

const KEY = "dotavto.sell";
/** Черновик на устройстве: поля и соответствие «фото на устройстве → загруженное», чтобы после обрыва не грузить дважды. */
type Draft = { a: AdIn; up?: Record<string, string> };
const readDraft = (): Draft | null => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? "null"); return d?.a ? { a: { ...EMPTY_AD, ...d.a }, up: d.up } : null; } catch { return null; } };
const writeDraft = (d: Draft | null) => { try { if (d) localStorage.setItem(KEY, JSON.stringify(d)); else localStorage.removeItem(KEY); } catch { /* нет места: останется в памяти вкладки */ } };
const WORD: Record<AdKey, string> = { car: "модель", y: "год", km: "пробег", ph: "фото", price: "цена", f: "топливо", tr: "коробка", e: "двигатель", rg: "область", name: "имя", phone: "телефон", tg: "Telegram" };
const WHY: Record<string, string> = {
  net: "Нет связи с сервером. Всё сохранено, попробуйте ещё раз.", slow: "Слишком много попыток подряд. Подождите минуту.", limit: "У вас уже 10 объявлений. Удалите или отметьте проданным одно из них.",
  blocked: "Вы больше не можете подавать объявления.", full: "Сейчас не можем принять новые фото. Попробуйте позже.", gone: "Этого объявления уже нет.",
};
const only = (v: string, n: number) => { const d = v.replace(/\D/g, "").slice(0, n); return d ? Number(d) : null; };
const same = (a: AdIn, b: AdIn) => JSON.stringify(a) === JSON.stringify(b);

function Chips<T extends string>({ value, opts, set, label, none = true }: { value: T | ""; opts: readonly (readonly [T, string])[]; set: (v: T | "") => void; label: string; none?: boolean }) {
  return <div className="chips" role="radiogroup" aria-label={label}>{opts.map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={value === k} className={`chip ${value === k ? "on" : ""}`} onClick={() => set(none && value === k ? "" : k)}>{t(l)}</button>)}</div>;
}

export function Sell({ id, go, pre }: { id?: number; go: boolean; pre?: Partial<AdIn> }) {
  const me = useStore(), feed = useFeed(), mine = useMyAds(accountsOn), rate = feed?.rate ?? 0;
  const [a, setA] = useState<AdIn>(EMPTY_AD), [list, setList] = useState<Shot[]>([]), [ready, setReady] = useState(false), [was, setWas] = useState<MyAd | null>(null);
  const [show, setShow] = useState(false), [touched, setTouched] = useState<Set<AdKey>>(new Set()), [back, setBack] = useState<[AdKey, string][]>([]);
  const [busy, setBusy] = useState<[number, number] | null>(null), [fail, setFail] = useState(""), [done, setDone] = useState<MyAd | null>(null), [vol, setVol] = useState("");
  const up = useRef<Record<string, string>>({}), live = useRef(true), went = useRef(false);
  const set = useCallback((p: Partial<AdIn>) => { setA((x) => ({ ...x, ...p })); setBack((b) => b.filter(([k]) => !(k in p))); setFail(""); }, []);
  const touch = (k: AdKey) => setTouched((s) => (s.has(k) ? s : new Set(s).add(k)));
  const signed = !!me.acct && !me.acct.expired;

  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  // новое объявление: поднимаем черновик вместе с фото
  useEffect(() => {
    if (id) return;
    const old = readDraft(), d = pre ? { up: old?.up, a: { ...EMPTY_AD, ...old?.a, ...pre } } : old; // пришли с оценкой — машину берём из неё, остальное из черновика
    if (pre) history.replaceState(null, "", "/sell/");
    if (!d) { setReady(true); return; }
    up.current = d.up ?? {};
    setA(d.a); setVol(d.a.e ? String(d.a.e).replace(".", ",") : "");
    void Promise.all(d.a.ph.map(async (k) => { const p = await shots.get(k); return p && { k, url: URL.createObjectURL(p.small) }; })).then((xs) => { if (live.current) { setList(xs.filter((x): x is { k: string; url: string } => !!x)); setReady(true); } });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // правка: данные с сервера
  const src = id ? mine.ads?.find((x) => x.id === id) : undefined;
  useEffect(() => {
    if (!src || was) return;
    setWas(src); up.current = Object.fromEntries(src.ph.map((k) => [k, k]));
    setA({ ...tidy(src as unknown as Record<string, unknown>), phone: telFmt(src.phone) }); setVol(src.e ? String(src.e).replace(".", ",") : "");
    setList(src.ph.map((k) => ({ k, url: shotUrl(k, true) }))); setReady(true);
  }, [src, was]);
  // уже подавали — имя, телефон и место подставляем из последнего объявления
  const last = mine.ads?.[0];
  const call = me.acct?.user.name?.slice(0, 40) ?? "";
  useEffect(() => { if (!id && ready && last) setA((x) => ((x.name && x.name !== call) || x.phone.replace(/\D/g, "").length > 3 || x.rg ? x : { ...x, name: last.name, phone: telFmt(last.phone), tg: last.tg, rg: last.rg, ct: last.ct })); }, [id, ready, last, call]);

  // первое объявление: имя берём из dot ID, его можно поправить прямо здесь
  useEffect(() => { if (!id && ready && call) setA((x) => (x.name ? x : { ...x, name: call })); }, [id, ready, call]);

  const clean = useMemo(() => tidy({ ...a, ph: list.map((s) => s.k) }), [a, list]);
  useEffect(() => { if (id || !ready || done) return; if (same(clean, { ...EMPTY_AD, phone: clean.phone, name: clean.name === call ? call : "" }) && !list.length) writeDraft(null); else writeDraft({ a: { ...a, ph: list.filter((s) => !s.busy).map((s) => s.k) }, up: up.current }); }, [a, list, ready, id, done, clean, call]);

  const bad = useMemo(() => check(clean), [clean]), errs = new Map([...bad.filter(([k]) => show || touched.has(k)), ...back]);
  const err = (k: AdKey) => { const s = errs.get(k); return s && t(s); };
  const car = useMemo(() => draftCar(clean, list.filter((s) => !s.busy).map((s) => s.url), rate), [clean, list, rate]);
  const usual = useMemo(() => (feed && clean.mk && clean.md && clean.y ? feed.market({ ...car, p: car.p || 1 }) : null), [feed, clean.mk, clean.md, clean.y, car]), m = car.p && usual ? feed!.market(car) : null;
  const again = !!was && (was.status === "rejected" || (was.status !== "review" && recheck(tidy(was as unknown as Record<string, unknown>), clean)));
  const dirty = !was || !same(tidy(was as unknown as Record<string, unknown>), clean);

  const add = async (files: File[]) => {
    const room = MAX_PHOTOS - list.length, take = files.slice(0, room);
    if (files.length > room) toast(t("Можно не больше {n} фото", { n: MAX_PHOTOS }));
    const news = take.map((f) => ({ f, k: crypto.randomUUID() }));
    setList((x) => [...x, ...news.map(({ k }) => ({ k, url: "", busy: true }))]);
    let lost = 0;
    for (const { f, k } of news) { // по одному: дюжина кадров разом роняет вкладку на слабом телефоне
      try { const p = await pack(f); await shots.put(k, p); const url = URL.createObjectURL(p.small); setList((x) => x.map((s) => (s.k === k ? { k, url } : s))); } catch { lost++; setList((x) => x.filter((s) => s.k !== k)); }
    }
    setBack((b) => b.filter(([k]) => k !== "ph"));
    if (lost) toast(t("Не открылись фото: {n}. Сохраните их в JPG и добавьте снова.", { n: lost }));
  };
  const move = (from: number, to: number) => setList((x) => { const y = [...x], [s] = y.splice(from, 1); y.splice(to, 0, s); return y; });
  const drop = (k: string) => {
    const i = list.findIndex((s) => s.k === k), gone = list[i];
    if (!gone) return;
    setList((x) => x.filter((s) => s.k !== k));
    // файл убираем, когда вернуть фото уже нельзя
    const late = setTimeout(() => { if (!was) void shots.del(k); delete up.current[k]; }, 7000);
    toast("Фото удалено", { label: "Вернуть", run: () => { clearTimeout(late); setList((x) => [...x.slice(0, i), gone, ...x.slice(i)].slice(0, MAX_PHOTOS)); } });
  };
  const jump = (k: AdKey) => { const el = document.querySelector<HTMLElement>(`[data-k="${k}"]`); el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); el?.querySelector<HTMLElement>("input:not([type=file]), button")?.focus({ preventScroll: true }); };

  const submit = async () => {
    setShow(true); setFail("");
    if (busy || list.some((s) => s.busy)) return;
    if (bad.length) { jump(bad[0][0]); return; }
    if (!me.acct || me.acct.expired) { writeDraft({ a: { ...a, ph: list.map((s) => s.k) }, up: up.current }); await startLogin(id ? `/sell/?id=${id}` : "/sell/?go=1").catch(() => setFail("Браузер не дал начать вход. Откройте сайт по https и попробуйте ещё раз.")); return; }
    const token = me.acct.token, n = list.length;
    try {
      for (let round = 0; ; round++) {
        let ok = list.filter((s) => up.current[s.k]).length;
        setBusy([ok, n]);
        const wait = list.filter((s) => !up.current[s.k]);
        await Promise.all([0, 1, 2].map(async () => { for (let s = wait.shift(); s; s = wait.shift()) { const p = await shots.get(s.k); if (!p) throw new ApiError(400, "photos"); up.current[s.k] = (await api.photo(token, p.big, p.small)).id; if (live.current) setBusy([++ok, n]); } }));
        try {
          const { ad } = await api.putAd(token, { ...clean, ph: list.map((s) => up.current[s.k]) }, id);
          patchMine(ad); writeDraft(null); void shots.clear();
          if (live.current) { setDone(ad); window.scrollTo({ top: 0 }); }
          return;
        } catch (e) {
          // черновик пролежал, и загруженные фото уже убраны с сервера: грузим ещё раз
          if (!(e instanceof ApiError && e.code === "photos") || round || was) throw e;
          up.current = {};
        }
      }
    } catch (e) {
      const x = e instanceof ApiError ? e : new ApiError(0, "net");
      if (x.status === 401) { store.expire(); setFail("Сеанс закончился. Нажмите кнопку ещё раз, чтобы войти: всё сохранено."); }
      else if (x.fields?.length) { setBack(x.fields as [AdKey, string][]); jump(x.fields[0][0] as AdKey); }
      else setFail(WHY[x.status === 0 ? "net" : x.code] ?? "Не получилось отправить. Всё сохранено, попробуйте ещё раз.");
    } finally { if (live.current) setBusy(null); }
  };
  // вернулись после входа: человек уже нажал «Опубликовать», второй раз не просим
  useEffect(() => { if (!go || !ready || !signed || went.current) return; went.current = true; history.replaceState(null, "", "/sell/"); if (readDraft()) void submit(); }, [go, ready, signed]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!accountsOn) return <main className="wrap" style={{ maxWidth: 560 }}><section className="blank" style={{ marginTop: 32 }}><p className="title" style={{ margin: 0 }}>{t("Подать объявление пока нельзя")}</p></section></main>;
  if (done) return (
    <main className="wrap sl-done">
      <CarScene mode="lit" />
      <h1 className="display">{done.status === "review" ? t("Отправили на проверку") : t("Сохранено")}</h1>
      <p className="dim">{done.status === "review" ? t("Посмотрим объявление и откроем его на сайте. Состояние видно в «Моих объявлениях».") : t("Изменения уже видны на сайте.")}</p>
      <div className="sl-row"><Link href="/my/" className="btn">{t("Мои объявления")}</Link>{!id && <button type="button" className="btn ghost" onClick={() => { const { name, phone, tg, rg, ct } = a; up.current = {}; went.current = true; setList([]); setVol(""); setShow(false); setTouched(new Set()); setA({ ...EMPTY_AD, name, phone, tg, rg, ct }); setDone(null); }}>{t("Подать ещё одно")}</button>}</div>
    </main>);
  if (id && !signed && me.acct !== undefined && !was) return <main className="wrap" style={{ maxWidth: 560 }}><section className="blank" style={{ marginTop: 32 }}><p className="title" style={{ margin: 0 }}>{t("Войдите, чтобы изменить объявление")}</p><button type="button" className="btn" onClick={() => void startLogin(`/sell/?id=${id}`)}>{t("Войти с dot ID")}</button></section></main>;
  if (id && !was && (mine.ads || mine.err)) return <main className="wrap" style={{ maxWidth: 560 }}><section className="blank" style={{ marginTop: 32 }}><p className="title" style={{ margin: 0 }}>{mine.err ? t("Нет связи с сервером") : t("Такого объявления у вас нет")}</p><Link href="/my/" className="btn">{t("Мои объявления")}</Link></section></main>;
  if (!ready) return <main className="wrap"><div className="wait-c"><DotLoader /></div></main>;

  const label = busy ? (busy[0] < busy[1] ? t("Загружаем фото {a} из {b}", { a: busy[0] + 1, b: busy[1] }) : t("Отправляем")) : id ? (again ? t("Сохранить и проверить") : t("Сохранить")) : signed ? t("Опубликовать") : t("Войти и опубликовать");
  const main = <button type="button" className="btn" disabled={!!busy || !dirty} aria-busy={!!busy} onClick={() => void submit()}>{label}{busy && <DotLoader label={label} />}</button>;
  const years = Array.from({ length: new Date().getFullYear() + 1 - 1960 + 1 }, (_, i) => new Date().getFullYear() + 1 - i);
  const other = car.p && rate > 0 ? (a.cur === "usd" ? `≈ ${fmtUzs(car.p, rate)}` : `≈ ${fmt(car.p)} $`) : "";
  const median = usual && (a.cur === "usd" ? Math.round(usual.median / 50) * 50 : Math.round((usual.median * rate) / 1e6) * 1e6);
  const sec = (k: AdKey, title: string, body: React.ReactNode, sub?: React.ReactNode) => <section className="sl-sec" data-k={k}><div className="hd"><h2 className="h2">{t(title)}</h2>{errs.get(k) ? <p className="sm sl-err" role="alert">{err(k)}</p> : sub && <p className="sm dim">{sub}</p>}</div>{body}</section>;
  const row = (k: AdKey | "", title: string, body: React.ReactNode, opt = false) => <div className="sl-f" data-k={k || undefined}><span className={`sm ${k && errs.get(k) ? "sl-err" : ""}`}>{k && errs.get(k) ? err(k) : t(title)}{opt && <span className="dim"> {t("по желанию")}</span>}</span>{body}</div>;
  const fld = (k: AdKey, title: string, body: React.ReactNode) => <label className={`fld ${errs.get(k) ? "err" : ""}`} data-k={k}><span>{err(k) ?? t(title)}</span>{body}</label>;

  return (
    <main className="wrap sl">
      <div className="page-h"><h1 className="display">{id ? t("Изменить объявление") : t("Продать машину")}</h1>
        {!id && <p className="sm dim">{t("Бесплатно. Объявление увидят все, кто ищет такую машину на dot.avto.")}</p>}
        {was?.status === "rejected" && was.reason && <p className="sl-why"><b>{t("Не прошло проверку")}</b><span>{t(was.reason)}</span></p>}</div>
      <div className="sl-cols">
        <form className="sl-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {sec("car", "Какая машина", <>
            <ModelPick feed={feed} mk={a.mk} md={a.md} set={(mk, md) => set({ mk, md, pos: hasPos(mk) ? a.pos : null })} err={err("car")} />
            {a.mk && <div className="sl-g">
              {fld("y", "Год выпуска", <Pick label={t("Год выпуска")} cols={4} value={a.y ? String(a.y) : ""} invalid={!!err("y")} onClose={() => touch("y")} set={(y) => set({ y: Number(y) || null })} opts={years.map((y) => [String(y), String(y)] as const)} />)}
              {fld("km", "Пробег, км", <input className="tnum" inputMode="numeric" value={a.km == null ? "" : fmt(a.km)} placeholder="85 000" aria-invalid={!!err("km")} onBlur={() => touch("km")} onChange={(e) => set({ km: only(e.target.value, 7) })} />)}
            </div>}</>)}
          {sec("ph", "Фото", <Photos list={list} add={(f) => void add(f)} move={move} drop={drop} err={err("ph")} />, t("До {n} штук. Первое увидят в каталоге.", { n: MAX_PHOTOS }))}
          {sec("price", "Цена", <>
            <div className={`sl-p ${errs.get("price") ? "err" : ""}`}><input className="num" inputMode="numeric" value={a.price == null ? "" : fmt(a.price)} placeholder="0" aria-label={t("Цена")} aria-invalid={!!err("price")} size={1} onBlur={() => touch("price")} onChange={(e) => set({ price: only(e.target.value, 11) })} />
              <div className="seg" role="radiogroup" aria-label={t("Валюта")}>{(["usd", "uzs"] as const).map((c) => <button type="button" key={c} role="radio" aria-checked={a.cur === c} className={a.cur === c ? "on" : ""} onClick={() => set({ cur: c, price: a.price && rate && a.cur !== c ? (c === "uzs" ? Math.round((a.price * rate) / 1e5) * 1e5 : Math.round(a.price / rate / 10) * 10) : a.price })}>{c === "usd" ? "$" : t("сум")}</button>)}</div></div>
            {other && <p className="sm dim tnum sl-o">{other}</p>}
            {usual && <div className="sl-mk">
              {m ? <div className="verdict"><MarketMark m={m} /><span className="sm dim">{t("обычно {p} $", { p: fmt(usual.median) })}</span></div> : <p className="sm">{t("Такие машины обычно продают за {p} $", { p: fmt(usual.median) })}</p>}
              <MarketBar key={m ? 1 : 0} diff={m ? m.diff : 0} />
              {!!median && a.price !== median && <button type="button" className="link u" onClick={() => set({ price: median })}>{t("Поставить {p}", { p: `${fmt(median)} ${a.cur === "usd" ? "$" : t("сум")}` })}</button>}</div>}
            <div className="chips">{([["torg", "Торг"], ["obmen", "Обмен"], ["kredit", "Кредит или рассрочка"]] as const).map(([k, l]) => <button type="button" key={k} aria-pressed={a[k]} className={`chip ${a[k] ? "on" : ""}`} onClick={() => set({ [k]: !a[k] })}>{t(l)}</button>)}</div></>)}
          <section className="sl-sec"><div className="hd"><h2 className="h2">{t("Подробности")}</h2></div>
            {row("f", "Топливо", <Chips label={t("Топливо")} value={a.f} opts={FUELS} none={false} set={(f) => { set({ f }); if (f === "electric") { setVol(""); set({ e: null, ...(a.tr ? {} : { tr: "automatic" }) }); } }} />)}
            {row("tr", "Коробка", <Chips label={t("Коробка")} value={a.tr} opts={TRANSM} none={false} set={(tr) => set({ tr })} />)}
            {hasPos(a.mk) && row("", "Позиция", <Chips label={t("Позиция")} value={a.pos ? String(a.pos) : ""} opts={["1", "2", "3", "4"].map((x) => [x, x] as const)} set={(v) => set({ pos: v ? Number(v) : null })} />, true)}
            {row("", "Крашеные детали", <Chips label={t("Крашеные детали")} value={a.paint} opts={PAINT} set={(paint) => set({ paint })} />, true)}
            {row("", "Цвет", <Chips label={t("Цвет")} value={a.cl} opts={COLORS.map((c) => [c, c] as const)} set={(cl) => set({ cl })} />, true)}
            <div className="sl-g">
              {a.f !== "electric" && fld("e", "Двигатель, л", <input className="tnum" inputMode="decimal" value={vol} placeholder="1,5" aria-invalid={!!err("e")} onBlur={() => touch("e")} onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, "").slice(0, 4); setVol(v); set({ e: v ? Number(v.replace(",", ".")) || 0 : null }); }} />)}
              <button type="button" role="switch" aria-checked={a.awd} className="sw sl-sw" onClick={() => set({ awd: !a.awd })}><span className="t">{t("Полный привод")}</span><span className="tg" aria-hidden /></button>
            </div></section>
          <section className="sl-sec"><div className="hd"><h2 className="h2">{t("Описание")}</h2><p className="sm dim">{t("По желанию. Что делали с машиной, что менять, какие документы.")}</p></div>
            <label className="fld"><span className="sl-cnt">{t("Своими словами")}{a.tx.length > MAX_TEXT - 300 && <i className="tnum">{MAX_TEXT - a.tx.length}</i>}</span><textarea rows={4} maxLength={MAX_TEXT} value={a.tx} onChange={(e) => set({ tx: e.target.value })} /></label></section>
          <section className="sl-sec"><div className="hd"><h2 className="h2">{t("Место и связь")}</h2><p className="sm dim">{t("Имя и номер увидят все, кто откроет объявление.")}</p></div>
            <div className="sl-g">
              {fld("rg", "Область", <Pick label={t("Область")} value={a.rg} invalid={!!err("rg")} onClose={() => touch("rg")} set={(rg) => set({ rg })} opts={REGIONS.map((r) => [r, t(r)] as const)} />)}
              <label className="fld"><span>{t("Город или район")}</span><input value={a.ct} maxLength={40} onChange={(e) => set({ ct: e.target.value })} /></label>
              {fld("name", "Имя", <input autoComplete="given-name" value={a.name} maxLength={40} aria-invalid={!!err("name")} onBlur={() => touch("name")} onChange={(e) => set({ name: e.target.value })} />)}
              {fld("phone", "Телефон", <input className="tnum" type="tel" autoComplete="tel" maxLength={24} placeholder="+998 90 123 45 67" value={a.phone} aria-invalid={!!err("phone")} onFocus={() => { if (!a.phone) set({ phone: "+998 " }); }} onBlur={() => { if (a.phone.replace(/\D/g, "").length > 3) touch("phone"); }} onChange={(e) => set({ phone: fmtTel(e.target.value) })} />)}
              {fld("tg", "Telegram, по желанию", <input value={a.tg} maxLength={64} placeholder="@avto_uz" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-invalid={!!err("tg")} onBlur={() => touch("tg")} onChange={(e) => set({ tg: e.target.value })} />)}
            </div></section>
          <div className="sl-end">{main}{fail && <p className="sm sl-err" role="alert">{t(fail)}</p>}
            {!id && <p className="sm dim">{t("Отправляя объявление, вы принимаете правила и соглашаетесь, что данные будут храниться на серверах за пределами Узбекистана.")} <Link className="u" href="/legal/terms/">{t("Правила")}</Link>, <Link className="u" href="/legal/privacy/">{t("Ваши данные")}</Link></p>}
            <p className="sm dim">{!id ? t("Сначала посмотрим объявление сами, потом откроем его на сайте на {n} дней.", { n: LIVE_DAYS }) : again && was?.status === "live" ? t("Вы изменили машину, фото или текст. Пока проверяем, объявления на сайте не будет.") : again ? t("После сохранения проверим объявление ещё раз.") : t("Эти правки появятся на сайте сразу.")}</p></div>
        </form>
        <aside className="sl-side"><div>
          <div className="sl-prev" inert><CarCard key={list[0]?.url ?? "-"} c={{ ...car, mk: car.mk || t("Марка"), md: car.md || t("и модель") }} m={m} rate={rate} /></div>
          {bad.length > 0 ? <div className="sl-todo"><span className="sm dim">{t("Осталось указать")}</span><div className="chips">{bad.map(([k]) => <button type="button" key={k} className="chip" onClick={() => jump(k)}>{t(WORD[k])}</button>)}</div></div> : <p className="sm sl-ok"><Glyph name="check" s="sm" />{t("Всё заполнено")}</p>}
          {main}{fail && <p className="sm sl-err">{t(fail)}</p>}
          {!id && <p className="xs dim">{t("Черновик хранится на этом устройстве.")}</p>}</div></aside>
      </div>
      <div className="buybar show sl-bar"><span className="sm dim">{fail ? <span className="sl-err">{t(fail)}</span> : id && !dirty ? t("Изменений пока нет") : bad.length ? t("Осталось: {x}", { x: bad.length > 2 ? `${t(WORD[bad[0][0]])}, ${t(WORD[bad[1][0]])} ${t("и ещё {n}", { n: bad.length - 2 })}` : bad.map(([k]) => t(WORD[k])).join(", ") }) : t("Всё заполнено")}</span>{main}</div>
    </main>);
}
