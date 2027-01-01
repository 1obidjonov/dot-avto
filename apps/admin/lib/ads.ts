// Объявления, поданные прямо у нас. Поля и проверка общие с формой сайта: apps/web/lib/ad.ts.
import { randomBytes, randomInt } from "node:crypto";
import { type AdIn, type MyAd, LIVE_DAYS, MAX_ADS, OWN_FROM, RENEW_DAYS, check, recheck, tidy } from "../../web/lib/ad.ts";
import { sql } from "./db.ts";

export type Row = { id: number; user_id: number; status: MyAd["status"]; reason: string | null; mk: string; md: string; y: number; km: number; price: number; cur: "usd" | "uzs"; f: AdIn["f"]; tr: AdIn["tr"]; e: number | null;
  rg: string; ct: string | null; x: Partial<AdIn>; tx: string; name: string; phone: string; tg: string | null; created_at: Date; updated_at: Date; published_at: Date | null; bumped_at: Date | null; expires_at: Date | null; ph: string[] };
const photos = sql`coalesce((select array_agg(p.id order by p.pos, p.created_at) from ad_photos p where p.ad_id = a.id), '{}') as ph`;
export const rows = (where: ReturnType<typeof sql>) => sql<Row[]>`select a.*, ${photos} from ads a where ${where}`;
export const visible = sql`a.status = 'live' and a.expires_at > now() and not exists (select 1 from users u where u.id = a.user_id and u.blocked)`;

const EXTRA = ["paint", "cl", "pos", "awd", "torg", "obmen", "kredit"] as const;
export const toIn = (r: Row): AdIn => ({ paint: "", cl: "", pos: null, awd: false, torg: false, obmen: false, kredit: false, ...r.x, mk: r.mk, md: r.md, y: r.y, km: r.km, price: r.price, cur: r.cur, f: r.f, tr: r.tr, e: r.e, rg: r.rg, ct: r.ct ?? "", tx: r.tx, name: r.name, phone: r.phone, tg: r.tg ?? "", ph: r.ph });
export const toMine = (r: Row): MyAd => ({ ...toIn(r), id: r.id, status: r.status, reason: r.reason, created: r.created_at.toISOString(), d: r.bumped_at?.toISOString() ?? null, until: r.expires_at?.toISOString() ?? null });
/** То, что видят все: форма — как у машин из каналов (Car в apps/web/lib/data.ts), цена — как назвал продавец. Телефона здесь нет, он отдельным запросом. */
export function toPublic(r: Row, full = false) {
  const a = toIn(r), x = Object.fromEntries(Object.entries({ cl: a.cl, paint: a.paint, posn: a.pos, gas: a.f === "gas_petrol" ? "пропан" : a.f === "methane_petrol" ? "метан" : "", drive: a.awd ? "полный" : "", torg: a.torg && 1, obmen: a.obmen && 1, kredit: a.kredit && 1 }).filter(([, v]) => v));
  return { id: r.id, mk: r.mk, md: r.md, y: r.y, km: r.km, price: r.price, cur: r.cur, f: r.f, tr: r.tr, e: r.e, rg: r.rg, ct: r.ct, d: r.bumped_at?.toISOString() ?? null, fd: r.published_at?.toISOString() ?? null, x, ph: full ? r.ph : r.ph.slice(0, 1), pc: r.ph.length, ...(full ? { tx: r.tx } : {}) };
}
export type Pub = ReturnType<typeof toPublic>;

const cols = (a: AdIn) => ({ mk: a.mk, md: a.md, y: a.y!, km: a.km!, price: a.price!, cur: a.cur, f: a.f, tr: a.tr, e: a.e, rg: a.rg, ct: a.ct || null, x: sql.json(Object.fromEntries(EXTRA.filter((k) => a[k]).map((k) => [k, a[k]])) as never), tx: a.tx, name: a.name, phone: a.phone, tg: a.tg || null });
export type Saved = { ad: MyAd } | { error: string; fields?: [string, string][] };

/** Новое объявление или правка своего. Возвращает, как оно теперь выглядит. */
export async function put(user: number, body: Record<string, unknown>, id?: number): Promise<Saved> {
  const a = tidy(body), bad = check(a);
  if (bad.length) return { error: "fields", fields: bad };
  return sql.begin(async (q) => {
    await q`select 1 from users where id = ${user} for update`; // двойное нажатие не создаст два объявления сверх предела
    const [old] = id ? await q<Row[]>`select a.*, ${photos} from ads a where a.id = ${id} and a.user_id = ${user}` : [];
    if (id && !old) return { error: "gone" };
    if (!id) {
      // ответ на прошлую отправку потерялся, и сайт прислал её ещё раз: фото уже в объявлении — его и возвращаем
      const [same] = await q<Row[]>`select a.*, ${photos} from ads a where a.user_id = ${user} and a.created_at > now() - interval '1 day' and a.id = (select ad_id from ad_photos where id = ${a.ph[0]})`;
      if (same) return { ad: toMine(same) };
    }
    const own = await q`select id from ad_photos where id = any(${a.ph}) and user_id = ${user} and (ad_id is null or ad_id = ${id ?? 0})`;
    if (own.length !== a.ph.length) return { error: "photos", fields: [["ph", "Фото не загрузились. Добавьте их ещё раз"]] };
    let ad = id;
    if (!old) {
      const [{ n }] = await q`select count(*)::int as n from ads where user_id = ${user} and status <> 'sold'`;
      if (n >= MAX_ADS) return { error: "limit" };
      ad = OWN_FROM + randomInt(1_000_000_000);
      await q`insert into ads ${q({ id: ad, user_id: user, ...cols(a) })}`;
    } else {
      // отклонённое после правки проверяем снова; опубликованное — только если сменились машина, фото или слова
      const again = old.status === "rejected" || (old.status !== "review" && recheck(toIn(old), a));
      await q`update ads set ${q({ ...cols(a), ...(again ? { status: "review", reason: null } : {}) })}, updated_at = now() where id = ${id!}`;
      await q`delete from ad_photos where ad_id = ${id!} and not (id = any(${a.ph}))`;
    }
    await q`update ad_photos p set ad_id = ${ad!}, pos = o.n from unnest(${a.ph}::text[]) with ordinality as o(id, n) where p.id = o.id`;
    const [r] = await q<Row[]>`select a.*, ${photos} from ads a where a.id = ${ad!}`;
    return { ad: toMine(r) };
  }) as Promise<Saved>;
}

/** Действия владельца в «Моих объявлениях». */
export async function act(user: number, id: number, what: unknown): Promise<MyAd | null> {
  const mine = sql`id = ${id} and user_id = ${user}`, days = `${LIVE_DAYS} days`;
  const done = what === "sold" ? await sql`update ads set status = 'sold', updated_at = now() where ${mine} and status in ('live', 'hidden')`
    : what === "hide" ? await sql`update ads set status = 'hidden', updated_at = now() where ${mine} and status = 'live'`
    : what === "show" ? await sql`update ads set status = 'live', bumped_at = case when expires_at < now() then now() else bumped_at end, expires_at = case when expires_at < now() then now() + ${days}::interval else expires_at end, updated_at = now() where ${mine} and status in ('hidden', 'sold') and published_at is not null`
    // продлить можно в последнюю неделю: иначе объявление поднимали бы каждый день
    : what === "renew" ? await sql`update ads set status = 'live', bumped_at = now(), expires_at = now() + ${days}::interval, updated_at = now() where ${mine} and status in ('live', 'hidden', 'sold') and published_at is not null and expires_at < now() + ${`${RENEW_DAYS} days`}::interval`
    : { count: 0 };
  if (!done.count) return null;
  return toMine((await rows(sql`a.id = ${id}`))[0]);
}

// ——— фото ———
const MAX_BIG = 1_200_000, MAX_SMALL = 250_000;
/** Хранилище — сама база, у тестовой она маленькая: дальше этого предела новые фото не берём, чтобы не встала вся админка. */
const CAP = () => (Number(process.env.PHOTO_CAP_MB) || 300) * 1e6;
export const kind = (b: Uint8Array) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? "image/jpeg" : String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP" ? "image/webp" : null);
export async function addPhoto(user: number, big: Uint8Array, small: Uint8Array): Promise<{ id: string } | { error: "bad" | "limit" | "full" }> {
  const type = kind(big);
  if (!type || kind(small) !== type || big.length > MAX_BIG || small.length > MAX_SMALL) return { error: "bad" };
  await sql`delete from ad_photos where ad_id is null and created_at < now() - interval '2 days'`; // загрузили и передумали
  const [s] = await sql`select coalesce(sum(bytes), 0)::bigint as all, count(*) filter (where user_id = ${user} and ad_id is null)::int as loose from ad_photos`;
  if (s.loose >= 40) return { error: "limit" };
  if (s.all + big.length > CAP()) return { error: "full" };
  const id = randomBytes(16).toString("base64url");
  await sql`insert into ad_photos (id, user_id, type, big, small, bytes) values (${id}, ${user}, ${type}, ${Buffer.from(big)}, ${Buffer.from(small)}, ${big.length + small.length})`;
  return { id };
}
export async function photo(id: string, small: boolean) {
  const [p] = await sql`select type, ${small ? sql`small` : sql`big`} as b from ad_photos where id = ${id}`;
  return p ? { type: p.type as string, b: p.b as Buffer } : null;
}

// ——— админка ———
export async function decide(id: number, ok: boolean, reason = "") {
  const [r] = ok ? await sql`update ads set status = 'live', reason = null, published_at = coalesce(published_at, now()), bumped_at = coalesce(bumped_at, now()), expires_at = greatest(expires_at, now() + ${`${LIVE_DAYS} days`}::interval), updated_at = now() where id = ${id} and status in ('review', 'rejected') returning id`
    : await sql`update ads set status = 'rejected', reason = ${reason}, updated_at = now() where id = ${id} and status in ('review', 'live', 'hidden') returning id`;
  return !!r;
}
