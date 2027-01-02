// Файлы машин на сервере: сначала свежие из ветки data, не ответила — копия, которая уехала вместе с сайтом.
export const SITE = (process.env.SITE_URL || (process.env.SITE_ORIGINS ?? "").split(",")[0]?.trim() || "https://dotavto.vercel.app").replace(/\/$/, "");
const DATA = (process.env.DATA_URL || "https://raw.githubusercontent.com/1obidjonov/dot-avto/data").replace(/\/$/, "");
export async function get(path: string) {
  let last: unknown;
  for (const from of [DATA, SITE]) try {
    const r = await fetch(from + path, { headers: { "x-dot": "avto" }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (r.ok) return await r.json();
    last = new Error(`${path}: ${r.status}`);
  } catch (e) { last = e; }
  throw last;
}
