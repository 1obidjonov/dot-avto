// После сбора (перед отправкой в ветку data): full.json → public/data/car/<id/100>.json — подробности машин частями по 100.
// Страница /car/?id= берёт только свою часть (≈150 КБ) вместо отдельной страницы на каждую машину.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const { items, updated, pre = [] } = JSON.parse(readFileSync("full.json", "utf8"));
// сборки, которая раньше отсекла бы испорченный файл, на этом пути нет — проверяем здесь
if (items.length < 1000 || JSON.parse(readFileSync("public/data/listings.json", "utf8")).n !== items.length) throw new Error(`лента подозрительная: ${items.length} машин, на сайт не отправляем`);
const out = "public/data/car";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const parts = new Map();
const long = (u) => (/^\d\|/.test(u) ? pre[+u[0]] + u.slice(2) : u);
for (const it of items) {
  // в full.json пустые поля опущены, а начало ссылок на фото сокращено
  const c = { pn: null, y: null, km: null, p: null, f: null, tr: null, e: null, pt: null, rg: null, ct: null, d: null, fd: null, tx: "", also: [], x: {}, ...it, ph: (it.ph ?? []).map(long) };
  const k = Math.floor(c.id / 100);
  (parts.get(k) ?? parts.set(k, []).get(k)).push(c);
}
for (const [k, a] of parts) writeFileSync(`${out}/${k}.json`, JSON.stringify(a));
// пост канала → машина: сервер находит по нему объявление, которое переслали боту (apps/admin/lib/check.ts)
const posts = {};
for (const { id, url, also = [], rvs = [] } of items) for (const u of [...rvs.map(([p]) => p), ...also.map((a) => a.url), url]) {
  const [, ch, n] = /(?:^|t\.me\/)(\w+)\/(\d+)$/.exec(u ?? "") ?? [];
  if (ch) (posts[ch.toLowerCase()] ??= {})[n] = id;
}
writeFileSync("public/data/posts.json", JSON.stringify(posts));
writeFileSync("public/version.json", JSON.stringify({ updated })); // открытая дата обновления
console.log(`shards: ${items.length} машин → ${parts.size} файлов`);
