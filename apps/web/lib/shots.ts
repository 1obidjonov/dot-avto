"use client";
// Фото объявления на устройстве: сжимаем до отправки (заодно исчезают геометки) и храним черновик, пока его не опубликовали.

export type Packed = { big: Blob; small: Blob };
const BIG = 1600, SMALL = 720;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* старый браузер или формат, который умеет только <img> */ }
  const u = URL.createObjectURL(file), im = new Image();
  im.src = u;
  try { await im.decode(); return im; } finally { URL.revokeObjectURL(u); }
}
const blob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
function draw(src: CanvasImageSource, w: number, h: number, side: number) {
  const k = Math.min(1, side / Math.max(w, h)), c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
/** Файл с телефона или камеры -> крупное фото и маленькое для карточки. Не картинка — исключение. */
export async function pack(file: Blob): Promise<Packed> {
  const im = await decode(file), w = "naturalWidth" in im ? im.naturalWidth : im.width, h = "naturalHeight" in im ? im.naturalHeight : im.height;
  if (!w || !h) throw new Error("image");
  const c = draw(im, w, h, BIG), s = draw(c, c.width, c.height, SMALL);
  if ("close" in im) im.close();
  // Safari не умеет сохранять webp и отдаёт png: тогда jpeg
  const type = (await blob(s, "image/webp", 0.8))?.type === "image/webp" ? "image/webp" : "image/jpeg";
  let big: Blob | null = null;
  for (const q of [0.82, 0.68, 0.5]) { big = await blob(c, type, q); if (big && big.size < 900_000) break; }
  const small = await blob(s, type, 0.78);
  if (!big || !small) throw new Error("image");
  return { big, small };
}

// ——— черновик: IndexedDB, а где он запрещён — память вкладки ———
const mem = new Map<string, Packed>();
let opened: Promise<IDBDatabase> | null = null;
const db = () => (opened ??= new Promise((ok, no) => { const r = indexedDB.open("dotavto", 1); r.onupgradeneeded = () => r.result.createObjectStore("shots"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => { const d = await db(); return new Promise((ok, no) => { const r = f(d.transaction("shots", mode).objectStore("shots")); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
export const shots = {
  async put(k: string, p: Packed) { mem.set(k, p); try { await run("readwrite", (s) => s.put(p, k)); } catch { /* останется в памяти */ } },
  async get(k: string): Promise<Packed | null> { const m = mem.get(k); if (m) return m; try { return (await run<Packed | undefined>("readonly", (s) => s.get(k))) ?? null; } catch { return null; } },
  async del(k: string) { mem.delete(k); try { await run("readwrite", (s) => s.delete(k)); } catch { /* нечего удалять */ } },
  async clear() { mem.clear(); try { await run("readwrite", (s) => s.clear()); } catch { /* нечего удалять */ } },
};
