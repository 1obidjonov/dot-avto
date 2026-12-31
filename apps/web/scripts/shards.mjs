// Перед сборкой: full.json → public/data/car/<id/100>.json — подробности машин частями по 100.
// Страница /car/?id= берёт только свою часть (≈150 КБ) вместо отдельной страницы на каждую машину.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const { items } = JSON.parse(readFileSync("full.json", "utf8"));
const out = "public/data/car";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const parts = new Map();
for (const c of items) {
  const k = Math.floor(c.id / 100);
  (parts.get(k) ?? parts.set(k, []).get(k)).push(c);
}
for (const [k, a] of parts) writeFileSync(`${out}/${k}.json`, JSON.stringify(a));
console.log(`shards: ${items.length} машин → ${parts.size} файлов`);

// Раздел «Из Китая»: список с ценами таких же машин в Узбекистане и фото частями. Нет import.json — раздел пишет «скоро».
const imp = "public/data/import";
rmSync(imp, { recursive: true, force: true });
if (existsSync("import.json")) {
  mkdirSync(imp, { recursive: true });
  const d = JSON.parse(readFileSync("import.json", "utf8")), photos = JSON.parse(readFileSync("import-photos.json", "utf8"));
  const norm = (s) => (s ?? "").toLowerCase().replace(/[^a-z0-9а-я]/g, "");
  // гибриды продавцы не различают, газ — это тот же бензин
  const kind = (f) => ({ electric: "ev", ev: "ev", hybrid: "h", phev: "h", erev: "h", diesel: "d", petrol: "p", gas_petrol: "p", methane_petrol: "p" })[f];
  const by = new Map();
  for (const c of JSON.parse(readFileSync("public/data/listings.json", "utf8")).items) {
    if (!c.p || c.p < 2000 || !c.y || !c.f || c.rs) continue;
    const k = [norm(c.mk), norm(c.md), kind(c.f), c.y].join("|");
    (by.get(k) ?? by.set(k, []).get(k)).push(c.p);
  }
  let n = 0;
  for (const c of d.items) {
    const ps = [-1, 0, 1].flatMap((dy) => by.get([norm(c.mk), norm(c.md), kind(c.f), c.y + dy].join("|")) ?? []).sort((a, b) => a - b);
    if (ps.length >= 3) { c.mkt = [ps[Math.floor(ps.length / 2)], ps.length]; n++; }
  }
  delete d.fxCny;
  writeFileSync(`${imp}/list.json`, JSON.stringify(d));
  const ph = Array.from({ length: 64 }, () => ({}));
  for (const c of d.items) ph[c.id % 64][c.id] = photos[c.id];
  ph.forEach((o, k) => writeFileSync(`${imp}/${k}.json`, JSON.stringify(o)));
  console.log(`импорт: ${d.items.length} машин, с ценой в Узбекистане ${n}`);
}
