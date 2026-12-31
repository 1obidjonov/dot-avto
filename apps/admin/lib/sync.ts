// Каталог Uxin (export.xin.com) и курсы ЦБ → import_cars, app_settings.fx. Запуск: npm run sync, кнопка в админке или таймер на сервере.
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { engineOf } from "../../web/lib/import/customs.ts";
import { canImport } from "../../web/lib/import/types.ts";
import { bodyOf, canonicalBrand, canonicalColor, canonicalModel, cleanTrim, modelByZh, tidyName, translateTrim } from "../../web/lib/import/names.ts";
import { sql, TEST } from "./db.ts";
import { PHOTO } from "./catalog.ts";
import { load, save } from "./settings.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const API = "https://api-export.xin.com/api/cars", MAX_PHOTOS = 20;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<Any> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(25_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 3) throw new Error(`${new URL(url).host}: ${(e as Error).message}`); await sleep(1000 * 2 ** i); }
  }
}
async function pages(extra = "") {
  const one = (p: number) => get(`${API}?page=${p}&pageSize=100${extra}`);
  const r = await one(1), out: Any[] = [...(r.data ?? [])], n = Math.min(200, r.meta?.totalPages ?? 1);
  for (let p = 2; p <= n; p += 3) {
    for (const x of await Promise.all([p, p + 1, p + 2].filter((i) => i <= n).map(one))) out.push(...(x.data ?? []));
    await sleep(100);
  }
  return out;
}

export async function syncFx() {
  const list: Any[] = await get("https://cbu.uz/uz/arkhiv-kursov-valyut/json/");
  const per = (c: string) => { const r = list.find((x) => x.Ccy === c); return Number(r?.Rate) / Number(r?.Nominal || 1); };
  const usd = per("USD"), cny = per("CNY");
  if (!(usd > 5000 && cny > 500)) throw new Error("ЦБ прислал странный курс");
  await save("fx", { usdUzs: Math.round(usd * 100) / 100, usdCny: Math.round((usd / cny) * 10000) / 10000, at: new Date().toISOString() });
}

const fuelOf = (s: Any) => {
  if (s.isEREV) return "erev";
  if (s.isPHEV) return "phev";
  if (s.isElectric) return "ev";
  const f = (s.fuelTypeEn ?? "").toLowerCase();
  return /diesel/.test(f) ? "diesel" : /hybrid/.test(f) ? "hybrid" : /electric/.test(f) ? "ev" : /gasoline|petrol/.test(f) ? "petrol" : null;
};
/** «X4 (Imported)» → «X4», «Tang New Energy» → «Tang», «Changan Qiyuan A07» → «Qiyuan A07». */
function modelOf(series: string, brandEn: string, brand: string) {
  let m = series.replace(/\((imported|import)\)/gi, "").replace(/\bnew energy\b/gi, "").replace(/\s+/g, " ").trim();
  for (const b of [brandEn, brand, brand.split(" ")[0]]) if (b && m.toLowerCase().startsWith(b.toLowerCase() + " ")) m = m.slice(b.length).trim();
  return canonicalModel(m);
}
function trimOf(c: Any, brand: string, model: string) {
  let t = (c.modelEn ?? "").replace(/\((imported|import)\)/gi, " ").replace(/\s+/g, " ").trim();
  for (const x of [c.brandEn, c.seriesEn?.replace(/\((imported|import)\)/gi, "").trim()]) if (x && t.toLowerCase().startsWith(x.toLowerCase())) t = t.slice(x.length).trim();
  t = t.replace(/^(19|20)\d{2}\s*(model)?\s*/i, "").replace(/\bmodel year\b/i, "").replace(/^[\s,;:–—-]+/, "").trim();
  return cleanTrim(translateTrim(t), brand, model) ?? null;
}


/** Сколько просят за такую же машину в Узбекистане: медиана по году ±1, не меньше трёх объявлений. */
async function market() {
  const src = process.env.MARKET_JSON || "../web/public/data/listings.json";
  const items: Any[] = (/^https?:/.test(src) ? await get(src) : JSON.parse(await readFile(src, "utf8"))).items;
  const norm = (s?: string) => (s ?? "").toLowerCase().replace(/[^a-z0-9а-я]/g, "");
  // гибриды продавцы не различают, газ — это тот же бензин
  const kind = (f: string) => (({ electric: "ev", ev: "ev", hybrid: "h", phev: "h", erev: "h", diesel: "d", petrol: "p", gas_petrol: "p", methane_petrol: "p" }) as Record<string, string>)[f];
  const by = new Map<string, number[]>(), key = (c: Any, y: number) => [norm(c.mk), norm(c.md), kind(c.f), y].join("|");
  for (const c of items) if (c.p >= 2000 && c.y && c.f && !c.rs) { const k = key(c, c.y); by.set(k, [...(by.get(k) ?? []), c.p]); }
  return (c: Any): [number | null, number | null] => {
    const ps = [-1, 0, 1].flatMap((d) => by.get(key(c, c.y + d)) ?? []).sort((a, b) => a - b);
    return ps.length >= 3 ? [Math.round(ps[ps.length >> 1]), ps.length] : [null, null];
  };
}

/** null — уже идёт другая загрузка. */
export async function runSync(note: (s: string) => void = () => {}) {
  // зависшую (перезапуск сервера) считаем упавшей через полчаса
  await sql`update import_runs set finished_at = now(), ok = false, detail = '{"error":"прервана"}' where finished_at is null and started_at < now() - ${TEST ? '6 minutes' : '30 minutes'}::interval`;
  const [run] = await sql`insert into import_runs (detail) select '{}' where not exists (select 1 from import_runs where finished_at is null) returning id`;
  if (!run) return null;
  try {
    const d = await sync(note);
    await sql`update import_runs set finished_at = now(), ok = true, detail = ${sql.json(d as never)} where id = ${run.id}`;
    return d;
  } catch (e) {
    await sql`update import_runs set finished_at = now(), ok = false, detail = ${sql.json({ error: (e as Error).message.slice(0, 300) })} where id = ${run.id}`;
    throw e;
  }
}

async function sync(note: (s: string) => void) {
  const until = Date.now() + (TEST && !process.env.CI ? 240_000 : 3600_000); // функция Vercel живёт 5 минут: остальные фото — следующим запуском
  let warn: string | undefined;
  await syncFx().catch((e) => { warn = `курс не обновился: ${e.message}`; });
  const near = await market().catch((e) => { warn = `нет цен Узбекистана: ${e.message}`; return null; });
  const [all, suv, sedan] = await Promise.all([pages(), pages("&bodyType=suv"), pages("&bodyType=sedan")]);
  const body = new Map([...suv.map((c) => [String(c.id), "suv"] as const), ...sedan.map((c) => [String(c.id), "sedan"] as const)]);
  const rows: Any[] = [], first = new Map<string, Any>();
  let skipped = 0;
  for (const c of new Map(all.map((c) => [String(c.id), c])).values()) {
    if (c.status !== undefined && c.status !== 1) continue;
    const s = c.specs ?? {}, cny = Number(c.car_price_cn) || (Number(c.priceWan) || 0) * 10_000;
    const mk0 = canonicalBrand(c.brandEn) ?? (c.brandEn ?? "").replace(/\s+(auto|motors)$/i, "").trim();
    const { mk, md } = tidyName(mk0, mk0 && c.seriesEn ? modelByZh(c.seriesZh, mk0, modelOf(c.seriesEn, c.brandEn, mk0)) : ""), f = fuelOf(s), y = Number(c.year);
    if (!(cny > 3000) || !mk || !md || /[\u3400-\u9fff]/.test(mk + md) || !f || !(y > 1990)) { skipped++; continue; }
    const my = Number((c.modelZh ?? "").match(/(20\d{2})款/)?.[1]) || null;
    const r: Any = {
      src_id: String(c.id), mk, md, tr: trimOf(c, mk, md), y, my: my && my < y ? my : null, reg: /^\d{4}-\d{2}-\d{2}$/.test(s.registDate ?? "") ? s.registDate : null,
      km: Math.round(Number(c.mileageKm) || 0), f: engineOf(f),
      b: bodyOf(mk, md, body.get(String(c.id)) ?? (/mpv/i.test(s.structureEn ?? "") || s.seatNum >= 6 ? "minivan" : null)) ?? null,  // 6–7 мест и не внедорожник
      cc: f !== "ev" && Number(s.displacement) > 0 ? Math.round(Number(s.displacement) * 1000) : null,
      at: s.gearboxEn === "Auto" ? "auto" : s.gearboxEn === "Manual" ? "manual" : null,
      cl: canonicalColor(c.colorEn) ?? null, st: Number(s.seatNum) || null, ct: c.cityEn || null, cost_cny: Math.round(cny), listed_at: Number(c.listedAtTs) || 0,
    };
    rows.push(r); first.set(r.src_id, c);
  }
  const known = new Map((await sql`select src_id, id, cardinality(photos) as n, gone_at from import_cars`).map((r) => [r.src_id, r]));
  // сбой у поставщика не должен опустошить каталог
  const live = [...known.values()].filter((r) => !r.gone_at).length;
  if (rows.length < live / 2 || !rows.length) throw new Error(`слишком мало машин: ${rows.length} против ${live}`);

  const ids = new Set([...known.values()].map((r) => r.id));
  const freeId = () => { let n; do n = randomInt(100_000, 1_000_000); while (ids.has(n)); ids.add(n); return n; };
  let added = 0;
  const put = async (r: Any) => {
    const [mkt_med, mkt_n] = near ? near(r) : [undefined, undefined];
    if (near) Object.assign(r, { mkt_med, mkt_n });
    const old = known.get(r.src_id);
    if (!old) { added++; await sql`insert into import_cars ${sql({ ...r, id: freeId() })}`; }
    else await sql`update import_cars set ${sql(r)}, gone_at = null where src_id = ${r.src_id}`;
  };
  for (let i = 0; i < rows.length; i += 50) await Promise.all(rows.slice(i, i + 50).map(put));
  const seen = rows.map((r) => r.src_id);
  const gone = await sql`update import_cars set gone_at = now() where gone_at is null and not (src_id = any(${seen}))`;
  note(`машин ${rows.length}, новых ${added}`);

  // фото: подробности открываем только у машин без фото, которые вообще можно ввезти
  const { rates } = await load();
  const cut = (im: Any) => { const u = typeof im === "string" ? im : im?.big ?? im?.small; return u?.startsWith(PHOTO) ? u.slice(PHOTO.length) : null; };
  const queue = rows.filter((r) => !known.get(r.src_id)?.n && canImport(r, rates)).map((r) => r.src_id as string);
  let done = 0, failed = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let s; Date.now() < until && (s = queue.pop());) {
      let ph: string[] = [];
      try { const r = await get(`${API}/${s}`); ph = ((r.data ?? r).images ?? []).map(cut).filter(Boolean).slice(0, MAX_PHOTOS); }
      catch { failed++; }
      if (ph.length) await sql`update import_cars set photos = ${ph} where src_id = ${s}`;
      if (++done % 300 === 0) note(`фото: ${done}`);
    }
  }));
  return { found: rows.length, added, gone: gone.count, skipped, photos: done, photoFails: failed, ...(queue.length ? { photosLeft: queue.length } : {}), ...(warn ? { warn } : {}) };
}
