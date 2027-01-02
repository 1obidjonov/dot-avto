// Перед сборкой: всё, чем сервер читает присланные объявления, — в bin/ (в репозиторий не попадает).
// Разбор текста тот же, что у сборщика: workers/dotavto, его запускает Pyodide. Скриншоты читает Tesseract. Наружу ничего не уходит.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const at = (p) => new URL(`../${p}`, import.meta.url), py = (p) => new URL(`../../../workers/dotavto/${p}`, import.meta.url);
rmSync(at("bin"), { recursive: true, force: true });
mkdirSync(at("bin/py"), { recursive: true });
for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json", "package.json"]) cpSync(at(`node_modules/pyodide/${f}`), at(`bin/py/${f}`), { dereference: true });
const FILES = ["__init__.py", "text.py", "details.py", "look.py", "catalog/__init__.py", "catalog/models.json", "catalog/regions.json", "sources/__init__.py", "sources/telegram.py"];
writeFileSync(at("bin/dotavto.json"), JSON.stringify(Object.fromEntries(FILES.map((f) => [f, readFileSync(py(f), "utf8")]))));
mkdirSync(at("bin/ocr"));
for (const f of ["js", "wasm"]) cpSync(at(`node_modules/tesseract.js-core/tesseract-core-simd-lstm.${f}`), at(`bin/ocr/core.${f === "js" ? "cjs" : f}`), { dereference: true });
for (const l of ["rus", "uzb"]) writeFileSync(at(`bin/ocr/${l}.traineddata`), gunzipSync(readFileSync(at(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`))));
console.log("engine: bin/ готов");
