// Картинка к ссылке на машину: фото, цена и насколько она дешевле рынка. Её показывают Telegram, WhatsApp и соцсети.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { type Car, carName, isOwn, rsKind } from "@/lib/data";
import { photoOf } from "@/lib/photo-src";
import { photo } from "./ads";
import { photos, round } from "./contact";
import { type Feed, SITE } from "./feed";
import { type Lang, num, say } from "./say";

const file = (n: string) => readFile(join(process.cwd(), "og", n));
let kit: Promise<[Buffer, Buffer, Buffer, string]> | null = null;
const assets = () => (kit ??= Promise.all([file("sans.ttf"), file("bold.ttf"), file("pixel.ttf"), file("mark.png").then((b) => `data:image/png;base64,${b.toString("base64")}`)]));

/** Рисовальщик картинок не понимает webp (обложки круглых видео, фото своих объявлений): переводим в jpeg. */
const uri = async (type: string, b: Buffer) => {
  if (/webp/.test(type)) { const sharp = (await import("sharp")).default; b = await sharp(b).jpeg({ quality: 86 }).toBuffer(); type = "image/jpeg"; }
  return `data:${type};base64,${b.toString("base64")}`;
};
const grab = async (url: string): Promise<string | null> => {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) }), type = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(jpeg|png|webp)/.test(type)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length < 3_000_000 ? await uri(type, b) : null;
  } catch { return null; }
};
type Shot = { src: string; round: boolean; box?: ReturnType<typeof photoOf>["box"] } | null;
/** Первое фото машины. Ссылки Telegram со временем умирают — тогда берём свежую из поста. */
async function shot(c: Car): Promise<Shot> {
  if (isOwn(c.id)) { const id = /\/ph\/([\w-]{22})/.exec(c.ph[0] ?? "")?.[1], x = id ? await photo(id, false) : null; return x ? { src: await uri(x.type, Buffer.from(x.b)), round: false } : null; }
  if (!c.ph[0]) return null;
  const p = photoOf(c.ph[0]), now = await grab(p.u.startsWith("/") ? SITE + p.u : p.u);
  if (now) return { src: now, round: p.round, box: p.box };
  const more = p.post ? (p.round ? (await round(p.post))?.th : (await photos(p.post))?.[p.n]) : null, s = more ? await grab(photoOf(more).u) : null;
  return s ? { src: s, round: p.round, box: p.round ? null : p.box } : null;
}

/** «дешевле рынка на 8%»: только когда есть с чем сравнить. Намного дешевле — уже не выгода, а повод проверить. */
export function verdictOf(L: Lang, c: Car, f: Feed) {
  if (rsKind(c)) return { low: false, text: say(L, rsKind(c) === 2 ? "плюс остаток кредита" : "это первый взнос") }; // цена не вся: сравнивать с рынком нельзя
  const m = f.market(c), n = m ? Math.round(Math.abs(m.diff) * 100) : 0;
  if (!m) return null;
  return { low: m.diff <= -0.05 && m.diff > -0.4, text: m.diff <= -0.05 && m.diff > -0.4 ? say(L, "дешевле рынка на {n}%", { n }) : say(L, "обычно {p} $", { p: num(m.median) }) };
}
export const factsOf = (L: Lang, c: Car) => [c.km ? `${num(c.km)} ${say(L, "км")}` : "", c.tr ? say(L, c.tr === "automatic" ? "автомат" : "механика") : "", c.ct ?? c.rg ? say(L, (c.ct ?? c.rg)!) : ""].filter(Boolean);

const size = { width: 1200, height: 630 };
export async function carImage(c: Car, f: Feed, L: Lang) {
  const [[sans, bold, pixel, mark], s] = await Promise.all([assets(), shot(c)]), v = verdictOf(L, c, f), facts = factsOf(L, c), name = carName(c);
  const W = 700, H = 630, b = s?.box;
  // кадр коллажа: растягиваем всю картинку так, чтобы нужная часть закрыла место под фото
  const [rw, rh] = b && b[4] > W / H ? [H * b[4], H] : [W, W / (b?.[4] ?? 1)];
  const part = b ? { position: "absolute" as const, width: rw / b[2], height: rh / b[3], left: -b[0] * (rw / b[2]) - (rw - W) / 2, top: -b[1] * (rh / b[3]) - (rh - H) / 2 } : null;
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#fff", color: "#0a0a0a", fontFamily: "sans" }}>
      <div style={{ position: "relative", display: "flex", width: W, height: 630, background: s?.round || !s ? "#0a0a0a" : "#f4f4f4", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s ? s.round ? <img src={s.src} width={560} height={560} style={{ borderRadius: 280, objectFit: "cover" }} /> : part ? <img src={s.src} width={part.width} height={part.height} style={part} /> : <img src={s.src} width={W} height={H} style={{ objectFit: "cover" }} />
          : <div style={{ display: "flex", width: 250, height: 250, borderRadius: 125, background: "#d71921" }} />}
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 500, padding: "48px 40px 44px 48px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 600 }}><img src={mark} width={48} height={48} />dot.avto</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: name.length > 22 ? 40 : 50, lineHeight: 1.08, fontWeight: 600 }}>{name}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 12, fontSize: 27, color: "#6b6b6b", lineHeight: 1.35 }}>{[[c.y, facts[0]].filter(Boolean).join(", "), facts.slice(1).join(", ")].filter(Boolean).map((x) => <div key={x} style={{ display: "flex" }}>{x}</div>)}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: c.p ? "pixel" : "sans", fontSize: c.p ? (c.p >= 1e5 ? 78 : 92) : 36, lineHeight: 1, whiteSpace: "nowrap" }}>{c.p ? `${num(c.p)} $` : say(L, "цена не указана")}</div>
          {v && <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 20, fontSize: 28, color: v.low ? "#d71921" : "#6b6b6b" }}>{v.low && <div style={{ display: "flex", width: 16, height: 16, borderRadius: 8, background: "#d71921" }} />}{v.text}</div>}
        </div>
      </div>
    </div>,
    { ...size, fonts: [{ name: "sans", data: sans, weight: 400 }, { name: "sans", data: bold, weight: 600 }, { name: "pixel", data: pixel, weight: 400 }],
      headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
}
