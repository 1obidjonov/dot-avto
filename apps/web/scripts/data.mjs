// Перед сборкой: копия файлов машин из ветки data. По ней собираются страницы цен, и она же запасная, если свежие файлы (/live/*) не ответят.
// На своём компьютере качаем один раз; обновить: node scripts/data.mjs --fresh
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL_ = "https://codeload.github.com/1obidjonov/dot-avto/tar.gz/refs/heads/data", have = existsSync("public/data/listings.json");
if (have && !process.env.VERCEL && !process.argv.includes("--fresh")) process.exit(0);
const dir = mkdtempSync(join(tmpdir(), "data-"));
try {
  const r = await fetch(URL_, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  writeFileSync(join(dir, "a.tgz"), Buffer.from(await r.arrayBuffer()));
  execFileSync("tar", ["-xzf", join(dir, "a.tgz"), "-C", dir, "--strip-components=1"]);
  if (!existsSync(join(dir, "data/listings.json"))) throw new Error("в ветке нет ленты");
  for (const p of ["data", "rv"]) { rmSync(`public/${p}`, { recursive: true, force: true }); if (existsSync(join(dir, p))) cpSync(join(dir, p), `public/${p}`, { recursive: true }); }
  rmSync("public/version.json", { force: true }); // дату обновления отдаём живую, из ветки
  console.log("данные: взяты из ветки data");
} catch (e) {
  if (!have) throw e; // без ленты не собираем: на сайте останется прошлая версия
  console.warn(`данные: ветка не ответила (${e.message}), собираем из того, что есть`);
} finally { rmSync(dir, { recursive: true, force: true }); }
