// Перед сборкой: full.json → public/data/car/<id/100>.json — подробности машин частями по 100.
// Страница /car/?id= берёт только свою часть (≈150 КБ) вместо отдельной страницы на каждую машину.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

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
