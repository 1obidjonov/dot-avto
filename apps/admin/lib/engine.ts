// Чтение присланных объявлений на нашем сервере: текст разбирает тот же Python, что и сборщик (workers/dotavto/look.py), скриншот читает Tesseract.
// Файлы кладёт в bin/ сборка (scripts/engine.mjs). Запуск около двух секунд, дальше разбор идёт за миллисекунды.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Details } from "@/lib/data";

export type Read = { ok: true; mk: string; md: string; y: number | null; km: number | null; p: number | null; f: string | null; tr: string | null; e: number | null; rg: string | null; ct: string | null; sold: boolean; x: Details }
  | { ok: false; why: "none" | "buy" | "model" };
type Py = { read: (text: string, rate: number, ocr: boolean) => string; judge: (car: string, prices: string, rate: number) => string };
const bin = (...p: string[]) => join(process.cwd(), "bin", ...p);

let py: Promise<Py> | null = null;
async function start(): Promise<Py> {
  const { loadPyodide } = await import(/* webpackIgnore: true */ pathToFileURL(bin("py", "pyodide.mjs")).href);
  const [p, src] = await Promise.all([loadPyodide({ indexURL: bin("py") + "/" }), readFile(bin("dotavto.json"), "utf8").then((s) => JSON.parse(s) as Record<string, string>)]);
  for (const d of ["catalog", "sources"]) p.FS.mkdirTree(`/app/dotavto/${d}`);
  for (const [f, s] of Object.entries(src)) p.FS.writeFile(`/app/dotavto/${f}`, s);
  // httpx и selectolax нужны сборщику для скачивания страниц; здесь ничего не скачиваем
  p.runPython(`import sys, types
sys.path.insert(0, "/app")
for n in ("httpx", "selectolax", "selectolax.lexbor"): sys.modules[n] = types.ModuleType(n)
sys.modules["httpx"].Client = sys.modules["selectolax.lexbor"].LexborHTMLParser = object
from dotavto import look`);
  const look = p.globals.get("look");
  return { read: look.read_json, judge: look.judge_json };
}
const engine = () => (py ??= start().catch((e) => { py = null; throw e; }));
export const readAd = async (text: string, rate: number, ocr = false) => JSON.parse((await engine()).read(text, rate, ocr)) as Read;
/** Вся ли это цена: x.rs и x.pay, с оглядкой на цены таких же машин. */
export const judge = async (car: object, prices: number[], rate: number) => JSON.parse((await engine()).judge(JSON.stringify(car), JSON.stringify(prices), rate)) as Details;

type Api = { Init: (a: null, langs: string, oem: number) => number; SetVariable: (k: string, v: string) => void; SetImageFile: (exif: number, angle: number) => number; Recognize: (x: null) => number; GetUTF8Text: () => string; Clear?: () => void };
let ocr: Promise<{ fs: { writeFile: (p: string, b: Uint8Array) => void }; api: Api }> | null = null;
async function startOcr() {
  // обычный import: require сборщик Next подменяет пустышкой
  const { default: core } = await import(/* webpackIgnore: true */ pathToFileURL(bin("ocr", "core.cjs")).href), wasm = await readFile(bin("ocr", "core.wasm"));
  const m = await core({ wasmBinary: wasm, print() {}, printErr() {}, TesseractProgress() {} }), api = new m.TessBaseAPI() as Api;
  for (const l of ["rus", "uzb"]) m.FS.writeFile(`${l}.traineddata`, await readFile(bin("ocr", `${l}.traineddata`)));
  if (api.Init(null, "rus+uzb", 1) === -1) throw new Error("ocr init");
  api.SetVariable("tessedit_pageseg_mode", "3");
  return { fs: m.FS, api };
}
/** Стираем тонкие рамки: поля «Пробег: 41 500 км» сайты обводят, и Tesseract принимает их за картинку. */
function unframe(d: Buffer, w: number, h: number) {
  const ink = (i: number) => d[i] < 170, GAP = 7;
  const sweep = (rows: number, len: number, min: number, step: number, next: number) => {
    for (let y = GAP; y < rows - GAP; y++) for (let x = 0, run = 0; x <= len; x++) {
      const i = y * next + x * step;
      if (x < len && ink(i)) { run++; continue; }
      if (run >= min) {
        let thin = 0;
        for (let k = x - run; k < x; k++) if (!ink((y - GAP) * next + k * step) || !ink((y + GAP) * next + k * step)) thin++;
        if (thin > run * 0.8) for (let k = x - run; k < x; k++) { const j = y * next + k * step; d[j] = Math.max(d[j - GAP * next], d[j + GAP * next]); }
      }
      run = 0;
    }
  };
  sweep(h, w, 90, 1, w); sweep(w, h, 55, w, 1);
}
/** Слова с картинки. Мелкую увеличиваем: буквы ниже 20 точек читаются плохо. */
export async function words(img: Buffer): Promise<string> {
  const { default: sharp } = await import("sharp");
  const pic = sharp(img, { limitInputPixels: 40_000_000 }).rotate(), { width: w = 0, height: h = 0 } = await pic.metadata().catch(() => ({ width: 0, height: 0 })); // не картинка
  if (!w || !h) return "";
  const k = Math.min(w < 1000 ? 1000 / w : 1, 3000 / Math.max(w, h)), gray = await pic.resize(Math.round(w * k)).grayscale().png({ compressionLevel: 1 }).toBuffer();
  const dark = (await sharp(gray).resize(1, 1, { fit: "fill" }).raw().toBuffer())[0] < 110; // тёмная тема: белые буквы на чёрном читаются хуже
  const { data, info } = await (dark ? sharp(gray).negate({ alpha: false }) : sharp(gray)).toColourspace("b-w").raw().toBuffer({ resolveWithObject: true });
  unframe(data, info.width, info.height);
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } }).png({ compressionLevel: 1 }).toBuffer();
  const { fs, api } = await (ocr ??= startOcr().catch((e) => { ocr = null; throw e; }));
  fs.writeFile("/input", png);
  if (api.SetImageFile(1, 0) === 1) return "";
  api.Recognize(null);
  return api.GetUTF8Text();
}
