// Машины под заказ из Китая: каталог Uxin (export.xin.com) → import.json и import-photos.json (на сайт их раскладывает shards.mjs).
//   IMPORT_MARKUP — наценка (lib/import/markup.ts), IMPORT_KEY — ключ номеров машин. Обе настройки закрытые.
//   node scripts/import.mjs                    собрать
//   node scripts/import.mjs --find 123456789   номер на нашем сайте → ссылка у поставщика (для менеджера)
// В данные сайта не попадают закупочная цена, номер и ссылка у поставщика.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { engineOf } from "../lib/import/customs.ts";
import { carPrice, parseMarkup } from "../lib/import/markup.ts";
import { canonicalBrand, canonicalColor, canonicalModel, cleanTrim, translateTrim } from "../lib/import/names.ts";
import { canImport } from "../lib/import/types.ts";

const API = "https://api-export.xin.com/api/cars";
const OUT = "import.json", PHOTOS = "import-photos.json";
const PHOTO_BASE = "https://c1.xinstatic.com/o/";
const DELIVERY = 2100, DAYS = [30, 45], BRV = 440_000, MAX_PHOTOS = 20;

// ── номера: обратимая перестановка с ключом ─────────
const P = 999_999_937n;
const key = process.env.IMPORT_KEY;
if (!key) throw new Error("IMPORT_KEY не задан");
const h = createHash("sha256").update(key).digest();
const A = (h.readBigUInt64BE(0) % (P - 2n)) + 2n, B = h.readBigUInt64BE(8) % P;
const pow = (b, e) => { let r = 1n; for (b %= P; e; e >>= 1n) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; } return r; };
const toOurs = (id) => Number((BigInt(id) * A + B) % P);
const toTheirs = (n) => (((BigInt(n) - B + P) % P) * pow(A, P - 2n)) % P;

const find = process.argv.indexOf("--find");
if (find > 0) { console.log(`https://export.xin.com/detail/${toTheirs(process.argv[find + 1])}`); process.exit(0); }

const markup = parseMarkup(process.env.IMPORT_MARKUP);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(25_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i === 3) throw new Error(`${new URL(url).pathname}: ${e.message}`); await sleep(1000 * 2 ** i); }
  }
}
async function pages(extra = "") {
  const out = [];
  for (let p = 1, n = 1; p <= n; p++) {
    const r = await get(`${API}?page=${p}&pageSize=100${extra}`);
    n = Math.min(200, r.meta?.totalPages ?? 1);
    out.push(...(r.data ?? []));
    await sleep(100);
  }
  return out;
}

/** Курсы ЦБ; не ответил — остаёмся на прошлых. */
async function fx(prev) {
  try {
    const list = await get("https://cbu.uz/uz/arkhiv-kursov-valyut/json/");
    const per = (c) => { const r = list.find((x) => x.Ccy === c); return Number(r.Rate) / Number(r.Nominal || 1); };
    const usd = per("USD"), cny = per("CNY");
    if (!(usd > 5000 && cny > 500)) throw new Error("странный курс");
    return { usdUzs: Math.round(usd * 100) / 100, usdCny: usd / cny };
  } catch (e) {
    if (!prev?.fxCny) throw new Error(`нет курса ЦБ: ${e.message}`);
    console.log(`курс ЦБ недоступен (${e.message}) — прошлый`);
    return { usdUzs: prev.rates.usdUzs, usdCny: prev.fxCny };
  }
}

const fuelOf = (s) => {
  if (s.isEREV) return "erev";
  if (s.isPHEV) return "phev";
  if (s.isElectric) return "ev";
  const f = (s.fuelTypeEn ?? "").toLowerCase();
  return /diesel/.test(f) ? "diesel" : /hybrid/.test(f) ? "hybrid" : /electric/.test(f) ? "ev" : /gasoline|petrol/.test(f) ? "petrol" : null;
};
/** «X4 (Imported)» → «X4», «Tang New Energy» → «Tang», «Changan Qiyuan A07» → «Qiyuan A07». */
function modelOf(series, brandEn, brand) {
  let m = series.replace(/\((imported|import)\)/gi, "").replace(/\bnew energy\b/gi, "").replace(/\s+/g, " ").trim();
  for (const b of [brandEn, brand, brand.split(" ")[0]]) if (b && m.toLowerCase().startsWith(b.toLowerCase() + " ")) m = m.slice(b.length).trim();
  return canonicalModel(m);
}
function trimOf(c, brand, model) {
  let t = (c.modelEn ?? "").replace(/\((imported|import)\)/gi, " ").replace(/\s+/g, " ").trim();
  for (const x of [c.brandEn, c.seriesEn?.replace(/\((imported|import)\)/gi, "").trim()]) if (x && t.toLowerCase().startsWith(x.toLowerCase())) t = t.slice(x.length).trim();
  t = t.replace(/^(19|20)\d{2}\s*(model)?\s*/i, "").replace(/\bmodel year\b/i, "").replace(/^[\s,;:–—-]+/, "").trim();
  return cleanTrim(translateTrim(t), brand, model) ?? undefined;
}

const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);
const prev = read(OUT), known = read(PHOTOS) ?? {};
const rate = await fx(prev);
const rates = { usdUzs: rate.usdUzs, brvUzs: BRV, delivery: DELIVERY, days: DAYS };

const [all, suv, sedan] = await Promise.all([pages(), pages("&bodyType=suv"), pages("&bodyType=sedan")]);
const body = new Map([...suv.map((c) => [String(c.id), "suv"]), ...sedan.map((c) => [String(c.id), "sedan"])]);

const items = [], src = new Map(), skip = { цена: 0, имя: 0, возраст: 0, двигатель: 0 };
for (const c of new Map(all.map((c) => [String(c.id), c])).values()) {
  if (c.status !== undefined && c.status !== 1) continue;
  const s = c.specs ?? {};
  const cny = Number(c.car_price_cn) || (Number(c.priceWan) || 0) * 10_000;
  if (!(cny > 3000)) { skip["цена"]++; continue; }
  const brand = canonicalBrand(c.brandEn) ?? (c.brandEn ?? "").replace(/\s+(auto|motors)$/i, "").trim();
  const model = brand && c.seriesEn ? modelOf(c.seriesEn, c.brandEn, brand) : "";
  if (!brand || !model || /[\u3400-\u9fff]/.test(brand + model)) { skip["имя"]++; continue; }
  const f = fuelOf(s);
  if (!f) { skip["двигатель"]++; continue; }
  const reg = /^\d{4}-\d{2}-\d{2}$/.test(s.registDate ?? "") ? s.registDate : undefined;
  const y = Number(c.year);
  const model_y = Number((c.modelZh ?? "").match(/(20\d{2})款/)?.[1]) || undefined;
  const my = model_y && model_y < y ? model_y : undefined;
  if (!(y > 1990) || !canImport({ f, y, reg, my }, rates)) { skip["возраст"]++; continue; }
  const id = toOurs(c.id);
  src.set(id, c);
  const cl = canonicalColor(c.colorEn) ?? undefined;
  items.push({
    id, mk: brand, md: model, tr: trimOf(c, brand, model), y, km: Math.round(Number(c.mileageKm) || 0), f: engineOf(f),
    b: body.get(String(c.id)) ?? (/mpv/i.test(s.structureEn ?? "") || s.seatNum >= 6 ? "minivan" : undefined)  /* 6–7 мест и не внедорожник */,
    cc: f !== "ev" && Number(s.displacement) > 0 ? Math.round(Number(s.displacement) * 1000) : undefined,
    at: s.gearboxEn === "Auto" ? "auto" : s.gearboxEn === "Manual" ? "manual" : undefined,
    cl, st: s.seatNum || undefined, reg, my, ct: c.cityEn || undefined,
    p: carPrice(cny / rate.usdCny, { brand, fuel: f }, markup), n: 0, d: c.listedAtTs ?? 0,
  });
}
// сбой у поставщика не должен опустошить каталог
if (prev && items.length < prev.items.length / 2) throw new Error(`слишком мало машин: ${items.length} против ${prev.items.length}`);

// фото: подробности открываем только у новых машин
const photos = {};
const cut = (im) => { const u = typeof im === "string" ? im : im?.big ?? im?.small; return u?.startsWith(PHOTO_BASE) ? u.slice(PHOTO_BASE.length) : null; };
let done = 0, failed = 0;
const queue = [...items];
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let c; (c = queue.pop());) {
    let ph = known[c.id];
    if (!ph?.length) {
      const o = src.get(c.id);
      try { const r = await get(`${API}/${o.id}`); ph = ((r.data ?? r).images ?? []).map(cut).filter(Boolean).slice(0, MAX_PHOTOS); }
      catch { failed++; ph = (o.images ?? []).map(cut).filter(Boolean); }
      if (++done % 200 === 0) console.log(`фото: ${done}`);
    }
    photos[c.id] = ph; c.n = ph.length; c.ph = ph[0];
  }
}));

const good = items.filter((c) => c.ph).sort((a, b) => b.d - a.d || a.id - b.id);
writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), rates, fxCny: rate.usdCny, photos: PHOTO_BASE, items: good }));
writeFileSync(PHOTOS, JSON.stringify(photos));
console.log(`машин ${good.length} из ${all.length}, пропущено ${JSON.stringify(skip)}, новых фото ${done}, не открылось ${failed}`);
