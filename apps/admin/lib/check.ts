// Проверка объявления, которое человек прислал боту dot: что за машина, вся ли цена, нормальная ли она, где ещё висит, на чём торговаться.
// Чужие сайты не открываем: по ссылке OLX и A-bozor ищем машину в своей ленте, остальное человек присылает скриншотом. Пост Telegram ищем в своей базе, а нет — читаем его открытый виджет.
import { type Car, OTHER_MODEL, counts, isRs } from "@/lib/data";
import { extId } from "@/lib/ext";
import { matcher, EMPTY } from "@/lib/filters";
import { model, paintGap } from "@/lib/insight";
import { worth } from "@/lib/worth";
import { answer } from "./answer";
import { postOk, postText } from "./contact";
import { sha } from "./crypto";
import { sql } from "./db";
import { type Read, judge, readAd, words } from "./engine";
import { type Feed, SITE, feed, full, posts } from "./feed";
import type { Letter } from "./letters";
import { type Lang, say } from "./say";

export type Ask = { text?: string; photos?: string[]; post?: string; video?: boolean; who: string; lang: Lang };
export type Reply = Letter & { res: string };
const PER_DAY = 60;
const POST = /(?:https?:\/\/)?(?:t|telegram)\.me\/(?:s\/)?([A-Za-z]\w{3,31})\/(\d{1,10})(?:\?\S*)?/i;
const OWN = /(?:dotavto\.vercel\.app|dot\.avto)\/car\/?(?:\?\S*?id=)?(\d{1,9})/i;
const SITES = /(?:https?:\/\/|www\.)\S+|\b(?:olx|avtoelon|a-bozor|auto|turbom)\.uz\/\S+/i;
const mid = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);

/** Та же машина по приметам: модель, год и тот же пробег. Пробег обычно округляют до 500–1000 км, с таким нужны ещё та же цена и цвет:
 *  без них с чужой машиной совпадала каждая шестая, с ними — одна из семидесяти (проверено на всей базе). */
export function twinOf(c: Car, items: Car[]): Car | null {
  if (!c.y || !c.km || c.km < 1000 || c.md === OTHER_MODEL) return null;
  const round = c.km % 500 === 0, cl = c.x?.cl;
  if (round && (!c.p || !cl)) return null;
  const xs = items.filter((x) => x.mk === c.mk && x.md === c.md && x.y === c.y && x.km === c.km
    && (!c.p || !x.p ? !round : Math.abs(x.p - c.p) <= c.p * (round ? 0.01 : 0.12)) && (!round || x.cl === cl) && !(c.tr && x.tr && c.tr !== x.tr) && !(cl && x.cl && cl !== x.cl));
  return xs.length === 1 ? xs[0] : null;
}

async function facts(c: Car, f: Feed, o: { twin?: Car | null; same?: boolean; sold?: boolean; brief?: boolean }) {
  const near = f.items.filter((x) => x.mk === c.mk && x.md === c.md && c.y && x.y && Math.abs(x.y - c.y) <= 1 && x.id !== o.twin?.id && counts(x));
  const part = isRs(c), m = part ? null : f.market(c), q = { mk: c.mk, md: c.md, y: c.y ?? 0, skip: o.twin?.id ?? c.id };
  const w = c.y && !part ? worth(f.items, { ...q, km: c.km, tr: c.tr ?? undefined }) : null;
  // дешевле и при этом не хуже: не старше, с тем же или меньшим пробегом; те же условия у ссылки в каталог
  const better = c.p && c.y && !part ? { ...EMPTY, mk: c.mk, md: c.md, yFrom: String(c.y), pTo: String(Math.floor(c.p * 0.98)), kmTo: c.km ? String(c.km) : "", tr: c.tr ?? "", sort: "deal" } : null;
  return { c, rate: f.rate, dyed: c.p && !part && /^крашен/.test(c.x?.paint ?? "") ? paintGap(model(f.items, c.mk, c.md))?.part : null, m, w, usual: part && c.y ? worth(f.items, q)?.mid : null, ...o,
    kmUsual: c.y ? (() => { const k = near.filter((x) => x.y === c.y && x.km).map((x) => x.km!); return k.length >= 8 ? mid(k) : null; })() : null,
    better, cheaper: better ? f.items.filter(matcher(better, f.market)).length : 0 };
}

/** Человек задал вопрос одной строкой, а не прислал объявление. */
const brief = (t: string) => t.length <= 80 && !t.includes("\n");
const EX = "Кобальт 2023 10500$";
/** Понять, что прислали, и ответить. null — это не про машину: бот покажет своё меню. */
export async function look(a: Ask): Promise<{ kind: string; reply: Reply | null; c?: Car; verdict?: string; known?: boolean }> {
  const f = await feed(), L = a.lang, t = (a.text ?? "").slice(0, 6000), no = (res: string, s: string, p?: Record<string, string>): { kind: string; reply: Reply } => ({ kind, reply: { res, text: say(L, s, p), rows: [] } });
  const own = OWN.exec(t), site = extId(t), link = POST.exec(t), post = a.post && postOk(a.post) ? a.post : link ? `${link[1]}/${link[2]}` : "";
  const rest = t.replace(POST, " ").replace(OWN, " ").replace(SITES, " ").trim();
  let kind = a.post ? "post" : own || link || (SITES.test(t) && rest.length < 15) ? "link" : a.photos?.length ? "photo" : a.video ? "video" : "text";
  // 1. объявление, которое у нас уже есть
  const at = own ? { id: Number(own[1]), exact: true } : site ? { id: site, exact: true } : post ? await posts(post) : null, mine = at ? f.byId.get(at.id) : null;
  let ad: Read = { ok: false, why: "none" };
  if (rest.length > 2) ad = await readAd(rest, f.rate);
  if (mine && at && (at.exact ? !ad.ok || ad.md === mine.md : ad.ok && ad.md === mine.md && ad.y === mine.y && (!ad.p || ad.p === mine.p))) {
    const big = (await full(mine.id)) ?? mine, c: Car = { ...mine, kw: big.kw, also: big === mine ? mine.also : [...(big.also ?? []), ...(mine.also ?? [])], x: { ...big.x, ...(mine.rs ? { rs: mine.rs } : {}) }, hd: big.hd };
    const r = answer(L, SITE, await facts(c, f, { twin: c, same: true }));
    return { kind, reply: { ...r.letter, res: "ok" }, c, verdict: r.verdict, known: true };
  }
  if (own) return no("gone", "Похоже, машина уже продана.");
  // 2. пост, которого у нас нет; 3. скриншот
  if (!ad.ok && link && !a.post) {
    const html = await postText(post);
    if (html) ad = await readAd(html, f.rate);
    if (!ad.ok && ad.why === "none") return no("gone", "По этой ссылке машину не нашёл: пост удалён или закрыт. Перешлите само объявление.");
  }
  if (!ad.ok && ad.why !== "buy" && a.photos?.length) {
    const seen = (await Promise.all(a.photos.slice(0, 4).map((p) => words(Buffer.from(p, "base64"))))).join("\n");
    const pic = await readAd(seen, f.rate, true);
    if (pic.ok || pic.why !== "none") { ad = pic; if (!rest) kind = "photo"; }
  }
  if (!ad.ok) {
    if (ad.why === "buy") return no("buy", "Это не похоже на продажу машины: ищут, сдают в аренду или рекламируют. Проверяю только объявления о продаже.");
    if (ad.why === "model") return no("model", "Не понял, какая это модель. Напишите одной строкой: модель, год и цена. Например: {s}", { s: say(L, EX) });
    if (kind === "link") return no("link", "Ссылку на этот сайт открыть не могу. Пришлите скриншот объявления: там, где видно цену, год и пробег.");
    if (a.video) return no("video", "Видео без текста проверить не могу. Напишите одной строкой: модель, год и цена.");
    if (a.photos?.length) return no("blank", "На картинке не увидел объявления. Пришлите скриншот, где видно модель, год и цену.");
    return { kind, reply: null };
  }
  const { ok: _, sold, x, ...rd } = ad;
  const near = f.items.filter((i) => i.mk === ad.mk && i.md === ad.md && ad.y && i.y && Math.abs(i.y - ad.y) <= 1 && counts(i)).map((i) => i.p!);
  const c: Car = { id: 0, src: a.post?.split("/")[0] ?? "", t: "", ph: [], d: null, n: 1, ...rd, x };
  c.x = await judge(ad, near, f.rate);
  const hit = twinOf(c, f.items), big = hit ? await full(hit.id) : null, twin = hit ? { ...hit, kw: big?.kw, also: [...(big?.also ?? []), ...(hit.also ?? [])], x: big?.x } : null;
  const r = answer(L, SITE, await facts(c, f, { twin, sold, brief: kind === "text" && brief(rest) }));
  return { kind, reply: { ...r.letter, res: "ok" }, c, verdict: r.verdict, known: !!twin };
}

/** Проверка с учётом: сколько раз человек спрашивал за сутки. Сам текст и Telegram человека не храним. */
export async function check(a: Ask): Promise<Reply | null> {
  const who = sha(`check:${process.env.ADMIN_KEY ?? ""}:${a.who}`);
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from checks where who = ${who} and at > now() - interval '1 day'`;
  if (n >= PER_DAY) return { res: "slow", text: say(a.lang, "Сегодня проверок уже много. Продолжим завтра."), rows: [] };
  const r = await look(a);
  if (r.reply) await sql`insert into checks (who, kind, res, verdict, mk, md, known) values (${who}, ${r.kind}, ${r.reply.res}, ${r.verdict ?? null}, ${r.c?.mk ?? null}, ${r.c?.md ?? null}, ${!!r.known})`;
  return r.reply;
}

/** Для админки: пользуются ли проверкой. Вернулся — проверял в разные дни (по Ташкенту). */
export async function stats() {
  const [[sum], days, kinds, fails, models] = await Promise.all([
    sql<{ n: number; ok: number; people: number; back: number }[]>`with p as (select who, count(distinct (at at time zone 'Asia/Tashkent')::date) as d from checks group by who)
      select (select count(*) from checks)::int as n, (select count(*) from checks where res = 'ok')::int as ok, (select count(*) from p)::int as people, (select count(*) from p where d > 1)::int as back`,
    sql<{ d: string; n: number; people: number }[]>`select to_char((at at time zone 'Asia/Tashkent')::date, 'YYYY-MM-DD') as d, count(*)::int as n, count(distinct who)::int as people from checks where at > now() - interval '21 days' group by 1 order by 1`,
    sql<{ k: string; n: number }[]>`select kind as k, count(*)::int as n from checks group by 1 order by 2 desc`,
    sql<{ k: string; n: number }[]>`select res as k, count(*)::int as n from checks where res <> 'ok' group by 1 order by 2 desc`,
    sql<{ k: string; n: number }[]>`select mk || ' ' || md as k, count(*)::int as n from checks where mk is not null group by 1 order by 2 desc limit 8`]);
  return { ...sum, days, kinds, fails, models };
}
