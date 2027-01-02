"use server";
// Все изменения админки. Каждое действие само проверяет вход и роль и пишет в журнал.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { type Area, need, signIn, signOut } from "../lib/auth";
import { log, sql, TEST } from "../lib/db";
import { parseMarkup } from "../lib/markup";
import { iName, tidyName } from "@/lib/import/names.ts";
import { PHOTO } from "../lib/catalog";
import { decide } from "../lib/ads";
import { isOwn } from "@/lib/data";
import type { Fix } from "@/lib/marks";
import { raw } from "../lib/feed";
import { type Place, look } from "../lib/garage";
import { OLD, loadSite, saveSite } from "../lib/site";
import { runAlerts } from "../lib/alerts";
import { AD, FUEL, LEAD1, n } from "../lib/labels";
import { type ImportSettings, load, save } from "../lib/settings";
import { runSync } from "../lib/sync";
export type Res = { ok?: string; error?: string };

const done = (ok = "Сохранено"): Res => { revalidatePath("/", "layout"); return { ok }; };

export async function login(code: string, verifier: string) { return signIn(String(code).slice(0, 200), String(verifier).slice(0, 200)); }
export async function leave() { await signOut(); redirect("/login/"); }

export async function saveMarkup(json: string): Promise<Res> {
  const me = await need("owner");
  let m;
  try { m = parseMarkup(String(json).slice(0, 20_000)); } catch (e) { return { error: (e as Error).message }; }
  // берём только известные поля
  const clean = { default: m.default, rules: m.rules.slice(0, 100).map((r) => ({
    ...(r.brand ? { brand: String(r.brand).slice(0, 60) } : {}), ...(r.fuel ? { fuel: String(r.fuel).slice(0, 20) } : {}),
    ...(Number(r.min) > 0 ? { min: Number(r.min) } : {}), ...(Number(r.max) > 0 ? { max: Number(r.max) } : {}), pct: r.pct, ...(Number(r.fixed) > 0 ? { fixed: Number(r.fixed) } : {}) })) };
  const { markup: old } = await load();
  await save("markup", clean);
  await log(me.id, "markup", null, { old, new: clean });
  return done("Сохранено. Цены на сайте обновятся в течение минуты");
}

export type SettingsIn = Omit<ImportSettings, "open" | "chat">;
export async function saveSettings(x: SettingsIn): Promise<Res & { field?: string }> {
  const me = await need("owner");
  const { s: old } = await load();
  const num = (v: unknown) => (typeof v === "number" ? v : NaN), text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const v: ImportSettings = { open: old.open, delivery: num(x.delivery), days: [num(x.days?.[0]), num(x.days?.[1])], brv: num(x.brv), utilFree: num(x.utilFree), erevAsEv: x.erevAsEv === true, maxAge: num(x.maxAge),
    usdUzs: num(x.usdUzs), usdCny: num(x.usdCny), tg: text(x.tg, 60).replace(/^(https?:\/\/)?(t\.me\/)?@?/, ""), phone: text(x.phone, 24), chat: old.chat };
  if (v.phone === "+998") v.phone = "";
  const bad = (n: number, a: number, b: number) => !Number.isFinite(n) || n < a || n > b, no = (field: string, error: string) => ({ field, error });
  if (bad(v.delivery, 0, 50_000)) return no("delivery", "Доставка: от 0 до 50 000 $");
  if (bad(v.days[0], 1, 365) || bad(v.days[1], v.days[0], 365)) return no("days", "Срок: от меньшего к большему, до 365 дней");
  if (bad(v.brv, 100_000, 5_000_000)) return no("brv", "БРВ: от 100 000 до 5 000 000 сум");
  if (bad(v.utilFree, 0, 500_000)) return no("utilFree", "Предел цены: от 0 до 500 000 $");
  if (bad(v.maxAge, 1, 50)) return no("maxAge", "Возраст: от 1 до 50 лет");
  if (v.usdUzs && bad(v.usdUzs, 5000, 100_000)) return no("usdUzs", "Доллар: от 5 000 до 100 000 сум");
  if (v.usdCny && bad(v.usdCny, 3, 20)) return no("usdCny", "Юань: от 3 до 20 за доллар");
  if (v.tg && !/^\w{4,32}$/.test(v.tg)) return no("tg", "Telegram: только имя, например dotavto");
  if (v.phone && !/^\+[\d\s()-]{9,}$/.test(v.phone)) return no("phone", "Телефон: с плюсом и кодом страны");
  const keys = Object.keys(v) as (keyof ImportSettings)[], diff = keys.filter((k) => JSON.stringify(v[k]) !== JSON.stringify(old[k]));
  if (!diff.length) return { ok: "Ничего не изменилось" };
  await save("import", v);
  await log(me.id, "settings", null, Object.fromEntries(diff.map((k) => [k, [old[k], v[k]]])));
  return done("Настройки сохранены");
}

export async function toggleOpen(): Promise<Res> {
  const me = await need("owner");
  const { s, markup, ready } = await load();
  if (!s.open) {
    if (!markup) return { error: "Сначала сохраните наценку" };
    if (!ready) return { error: "Нет курса: обновите машины или задайте свой курс" };
  }
  await save("import", { ...s, open: !s.open });
  await log(me.id, s.open ? "close" : "open");
  return done(s.open ? "Раздел закрыт, посетители видят «скоро»" : "Раздел открыт для всех");
}

export async function syncNow(): Promise<Res> {
  const me = await need("import");
  const [r] = await sql`select 1 from import_runs where finished_at is null and started_at > now() - ${TEST ? "6 minutes" : "30 minutes"}::interval`;
  if (r) return { error: "Обновление уже идёт" };
  await log(me.id, "sync");
  after(() => runSync().catch((e) => console.error("sync", e.message))); // в фоне после ответа; итог — в import_runs
  await new Promise((r) => setTimeout(r, 300));
  return done("Обновляем машины, это займёт пару минут");
}

export async function patchCar(id: number, x: { hidden?: boolean; pinned?: boolean; price?: number | null; note?: string }): Promise<Res> {
  const me = await need("import");
  const [old] = await sql`select hidden, pinned, price_usd, note from import_cars where id = ${Number(id)}`;
  if (!old) return { error: "Машина не найдена" };
  const v: Record<string, unknown> = {};
  if (typeof x.hidden === "boolean") v.hidden = x.hidden;
  if (typeof x.pinned === "boolean") v.pinned = x.pinned;
  if (typeof x.note === "string") v.note = x.note.trim().slice(0, 1000) || null;
  if (x.price !== undefined) {
    if (me.role !== "owner") return { error: "Цену меняет только владелец" };
    if (x.price !== null && (typeof x.price !== "number" || !(x.price > 0) || x.price > 1_000_000)) return { error: "Цена: число до 1 000 000 $" };
    v.price_usd = x.price === null ? null : Math.round(x.price);
  }
  const diff = Object.fromEntries(Object.entries(v).filter(([k, y]) => y !== old[k]).map(([k, y]) => [k, k === "note" ? "изменена" : [old[k], y]]));
  if (!Object.keys(diff).length) return { ok: "Сохранено" };
  await sql`update import_cars set ${sql(v)} where id = ${Number(id)}`;
  await log(me.id, "car", `car:${Number(id)}`, diff);
  return done("hidden" in diff ? (v.hidden ? "Скрыта с сайта" : "Снова на сайте") : "pinned" in diff ? (v.pinned ? "Закреплена наверху каталога" : "Откреплена") : "price_usd" in diff ? "Цена сохранена" : "Сохранено");
}

export async function patchLead(id: number, x: { status?: string; who?: number | null; note?: string }): Promise<Res> {
  const me = await need("import");
  const [old] = await sql`select status, assigned_to, note from leads where id = ${Number(id)}`;
  if (!old) return { error: "Заявка не найдена" };
  const v = { status: old.status as string, assigned_to: old.assigned_to as number | null, note: old.note as string | null };
  if (x.status !== undefined) { if (!["new", "work", "won", "lost"].includes(x.status)) return { error: "Такого статуса нет" }; v.status = x.status; }
  if (x.who !== undefined) {
    v.assigned_to = x.who === null ? null : Number(x.who);
    if (v.assigned_to && !(await sql`select 1 from admin_users where id = ${v.assigned_to} and not blocked`).length) return { error: "Такого сотрудника нет" };
  }
  if (typeof x.note === "string") v.note = x.note.trim().slice(0, 3000) || null;
  if (x.status && v.status !== "new" && !v.assigned_to) v.assigned_to = me.id; // взял в работу — значит, его
  // в журнал — без текста заметки: в ней могут быть данные клиента
  const diff = { ...(v.status !== old.status ? { status: [old.status, v.status] } : {}), ...(v.assigned_to !== old.assigned_to ? { who: [old.assigned_to, v.assigned_to] } : {}), ...(v.note !== old.note ? { note: "изменена" } : {}) };
  if (!Object.keys(diff).length) return { ok: "Сохранено" };
  await sql`update leads set ${sql(v)}, updated_at = now() where id = ${Number(id)}`;
  await log(me.id, "lead", `lead:${Number(id)}`, diff);
  return done("status" in diff ? `Заявка: ${LEAD1[v.status].toLowerCase()}` : "Сохранено");
}

/** Общие настройки: куда писать команде и что делать с давними объявлениями площадок. */
export async function saveGeneral(x: { chat: string; old: string }): Promise<Res & { field?: string }> {
  const me = await need("owner"), [{ s }, site] = await Promise.all([load(), loadSite()]);
  const chat = String(x.chat ?? "").trim().slice(0, 40), old = x.old === "hide" ? "hide" as const : "last" as const;
  if (chat && !/^-?\d+$/.test(chat)) return { field: "chat", error: "Чат: только номер, например -1001234567890" };
  const diff = { ...(chat !== s.chat ? { chat: [s.chat, chat] } : {}), ...(old !== site.old ? { old: [OLD[site.old], OLD[old]] } : {}) };
  if (!Object.keys(diff).length) return { ok: "Ничего не изменилось" };
  if (chat !== s.chat) await save("import", { ...s, chat });
  if (old !== site.old) await saveSite({ ...site, old });
  await log(me.id, "site", null, diff);
  return done("Настройки сохранены");
}
/** Включить или выключить источник: машины канала или сайта пропадают из каталога, сбор продолжается. */
export async function switchSource(src: string, on: boolean): Promise<Res> {
  const me = await need("owner"), key = String(src).slice(0, 60), site = await loadSite();
  if (!/^[\w.-]{3,60}$/.test(key)) return { error: "Такого источника нет" };
  await saveSite({ ...site, off: on === true ? site.off.filter((s) => s !== key) : [...new Set([...site.off, key])] });
  await log(me.id, on ? "src_on" : "src_off", null, { src: key });
  return done(on ? "Машины снова на сайте" : "Машины этого источника убрали с сайта");
}

export type Hit = { href: string; title: string; sub: string; ph?: string };
export type Found = { local: Hit[]; cars: Hit[]; leads: Hit[]; ads: Hit[]; people: Hit[] };
/** Быстрый поиск по всей админке: машины, заявки, объявления и люди. */
export async function find(q: string): Promise<Found> {
  const me = await need(), on = (a: Area) => me.areas.includes(a), none = Promise.resolve([] as never[]);
  const w = String(q).toLowerCase().slice(0, 60).split(/\s+/).filter(Boolean).slice(0, 5).map((x) => `%${x.replace(/[%_\\]/g, "\\$&")}%`), tel = String(q).replace(/\D/g, "");
  if (!w.length) return { local: [], cars: [], leads: [], ads: [], people: [] };
  const all = (f: (v: string) => ReturnType<typeof sql>) => w.reduce((a, v) => sql`${a} and ${f(v)}`, sql`true`), like = (col: ReturnType<typeof sql>) => (tel.length > 3 ? sql`or regexp_replace(${col}, '\\D', '', 'g') like ${`%${tel}%`}` : sql``);
  const [here, cs, ls, as, us] = await Promise.all([
    on("local") ? look({ q: String(q).slice(0, 200), n: 6 }).then((r) => r.rows, () => [] as Place[]) : none,
    on("import") ? sql`select id, mk, md, y, km, f, photos[1] as ph, gone_at from import_cars where ${all((x) => sql`concat_ws(' ', id, mk, md, tr, y) ilike ${x}`)} order by gone_at is not null, not (concat_ws(' ', mk, md) ilike ${w[0]}), photos = '{}', pinned desc, listed_at desc limit 6` : none,
    on("import") ? sql`select id, name, car_title, status, created_at from leads where (${all((x) => sql`concat_ws(' ', name, car_title) ilike ${x}`)}) ${like(sql`phone`)} order by created_at desc limit 5` : none,
    on("local") ? sql`select a.id, a.mk, a.md, a.y, a.status, a.name, (select p.id from ad_photos p where p.ad_id = a.id order by p.pos limit 1) as ph from ads a where (${all((x) => sql`concat_ws(' ', a.id, a.mk, a.md, a.y, a.name) ilike ${x}`)}) ${like(sql`a.phone`)} order by a.created_at desc limit 5` : none,
    me.role === "owner" ? sql`select id, name, nick, email from users where ${all((x) => sql`concat_ws(' ', name, nick, email) ilike ${x}`)} order by last_seen_at desc limit 5` : none,
  ]);
  return {
    local: here.map((c) => ({ href: `/cars/${c.id}/`, title: c.t, sub: [c.p ? `${n(c.p)} $` : "без цены", c.from, c.state].filter(Boolean).join(", "), ph: c.ph ?? undefined })),
    cars: cs.map((c) => { const t = tidyName(c.mk, c.md); return { href: `/import/cars/${c.id}/`, title: `${iName(t)} ${c.y}`, sub: c.gone_at ? "уже продана" : `${n(c.km)} км, ${FUEL[c.f]}`, ph: c.ph ? PHOTO + c.ph : undefined }; }),
    leads: ls.map((l) => ({ href: `/leads/${l.id}/`, title: l.name, sub: `${l.car_title ?? "без машины"}, ${LEAD1[l.status].toLowerCase()}` })),
    ads: as.map((a) => ({ href: `/ads/${a.id}/`, title: `${a.mk} ${a.md} ${a.y}`, sub: `${a.name}, ${AD[a.status].toLowerCase()}`, ph: a.ph ? `/pub/ph/${a.ph}/s/` : undefined })),
    people: us.map((u) => ({ href: `/people/${u.id}/`, title: u.name || u.email, sub: [u.nick && `@${u.nick}`, u.name && u.email].filter(Boolean).join(", ") })) };
}

export async function deleteLead(id: number): Promise<Res> {
  const me = await need("owner");
  await sql`delete from leads where id = ${Number(id)}`;
  await log(me.id, "lead_del", `lead:${Number(id)}`);
  return { ok: "Заявка удалена" }; // страницу не обновляем: её уже нет, уводит кнопка
}

export async function addMember(mail: string): Promise<Res> {
  const me = await need("owner");
  const email = String(mail).trim().slice(0, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Проверьте почту" };
  const [u] = await sql`insert into admin_users (email) values (${email}) on conflict do nothing returning id`;
  if (!u) return { error: "Эта почта уже в списке" };
  await log(me.id, "member_add", `user:${u.id}`);
  return done("Готово. Пусть войдёт через dot ID с этой почтой");
}
export async function memberAct(id: number, act: "block" | "unblock" | "reset"): Promise<Res> {
  const me = await need("owner");
  const uid = Number(id);
  if (!["block", "unblock", "reset"].includes(act)) return { error: "Неизвестное действие" };
  const [u] = await sql`select role from admin_users where id = ${uid}`;
  if (!u || u.role === "owner") return { error: "Владельца изменить нельзя" };
  if (act === "reset") await sql`update admin_users set totp = null, totp_on = false, totp_last = 0, codes = '{}', fails = 0, wait_until = null where id = ${uid}`;
  else await sql`update admin_users set blocked = ${act === "block"} where id = ${uid}`;
  if (act !== "unblock") await sql`delete from admin_sessions where user_id = ${uid}`;
  await log(me.id, `member_${act}`, `user:${uid}`);
  return done(act === "block" ? "Доступ закрыт" : act === "unblock" ? "Доступ возвращён" : "Коды сброшены");
}

/** Объявление продавца: на сайт или обратно с причиной. next — следующее на проверке, чтобы идти по очереди. */
export async function decideAd(id: number, ok: boolean, reason = ""): Promise<Res & { next?: number }> {
  const me = await need("local"), why = String(reason).trim().slice(0, 300);
  if (!ok && !why) return { error: "Напишите причину: её увидит продавец" };
  if (!(await decide(Number(id), ok, why))) return { error: "Объявление уже изменилось. Обновите страницу" };
  await log(me.id, ok ? "ad_ok" : "ad_no", `ad:${Number(id)}`, ok ? {} : { reason: why });
  if (ok) after(() => runAlerts().catch((e) => console.error("alerts", (e as Error).message))); // кому подходит — узнают сразу
  const [x] = await sql`select id from ads where status = 'review' order by created_at limit 1`;
  return { ...done(ok ? "Опубликовано" : "Отклонено, продавец увидит причину"), next: x?.id };
}
/** Машина на сайте: продана (вернётся с новым постом), скрыта (не вернётся), отметки сняты или решение отменено (пусто). */
export async function markCar(id: number, state: "sold" | "ok" | "hidden" | ""): Promise<Res> {
  const me = await need("local"), car = Number(id);
  if (!Number.isSafeInteger(car) || !["sold", "ok", "hidden", ""].includes(state)) return { error: "Не получилось, обновите страницу" };
  if (state) await sql`insert into car_marks (car_id, state, by_id) values (${car}, ${state}, ${me.id}) on conflict (car_id) do update set state = excluded.state, by_id = excluded.by_id, at = now() where car_marks.state <> 'removed'`;
  else await sql`delete from car_marks where car_id = ${car} and state <> 'removed'`;
  await log(me.id, state === "sold" ? "car_sold" : state === "hidden" ? "car_hide" : state ? "car_ok" : "car_back", `car:${car}`);
  return done(state === "sold" || state === "hidden" ? "Убрали с сайта" : state ? "Отметки сняты" : "Вернули");
}
const LIMIT: Record<"y" | "km" | "p", [number, number, string]> = { y: [1950, new Date().getFullYear() + 1, "Год: от 1950 до следующего"], km: [0, 2_000_000, "Пробег: до 2 000 000 км"], p: [100, 3_000_000, "Цена: от 100 до 3 000 000 $"] };
/** Исправить машину, которую сборщик понял неверно. Сохраняем только отличия от объявления; совпало с ним — правки больше нет. */
export async function editCar(id: number, x: Fix | null): Promise<Res> {
  const me = await need("local"), car = Number(id), c = await raw(car);
  if (!c || isOwn(car)) return { error: "Машины уже нет в каталоге" };
  const was: Fix = { mk: c.mk, md: c.md, y: c.y, km: c.km, p: c.p, rg: c.rg, ct: c.ct, rs: c.rs ?? 0 }, now: Record<string, unknown> = {};
  for (const k of x ? Object.keys(was) as (keyof Fix)[] : []) {
    let v: unknown = x![k];
    if (v === undefined) continue;
    if (k === "y" || k === "km" || k === "p") { const [a, b, err] = LIMIT[k]; if (v !== null && (typeof v !== "number" || !(v >= a && v <= b))) return { error: err }; v = v === null ? null : Math.round(v as number); }
    else if (k === "rs") { if (![0, 1, 2].includes(v as number)) continue; }
    else { v = String(v ?? "").trim().slice(0, 60) || null; if (!v && (k === "mk" || k === "md")) return { error: "Марка и модель нужны" }; }
    if (v !== was[k]) now[k] = v;
  }
  const keys = Object.keys(now) as (keyof Fix)[], t = `car:${car}`;
  if (!keys.length) { await sql`delete from car_edits where car_id = ${car}`; await log(me.id, "car_unfix", t); return done("Показываем как в объявлении"); }
  const had = Object.fromEntries(keys.map((k) => [k, was[k]]));
  await sql`insert into car_edits (car_id, was, now, by_id) values (${car}, ${sql.json(had as never)}, ${sql.json(now as never)}, ${me.id}) on conflict (car_id) do update set was = excluded.was, now = excluded.now, by_id = excluded.by_id, at = now()`;
  await log(me.id, "car_fix", t, Object.fromEntries(keys.map((k) => [`c_${k}`, [was[k], now[k]]])));
  return done("Исправили. На сайте — в течение минуты");
}
/** Просьба убрать объявление: убираем навсегда, отказываем или возвращаем в очередь. */
export async function settleRemoval(id: number, to: "done" | "no" | "new"): Promise<Res> {
  const me = await need("local");
  if (!Number.isSafeInteger(Number(id)) || !["done", "no", "new"].includes(to)) return { error: "Не получилось, обновите страницу" };
  const [x] = await sql`update removals set status = ${to}, by_id = ${me.id}, closed_at = ${to === "new" ? null : sql`now()`} where id = ${Number(id)} returning car_id`;
  if (!x) return { error: "Не получилось, обновите страницу" };
  if (x.car_id && to === "done") await sql`insert into car_marks (car_id, state, by_id) values (${x.car_id}, 'removed', ${me.id}) on conflict (car_id) do update set state = 'removed', by_id = excluded.by_id, at = now()`;
  if (x.car_id && to === "new") await sql`delete from car_marks where car_id = ${x.car_id} and state = 'removed'`;
  await log(me.id, to === "done" ? "removal_ok" : to === "no" ? "removal_no" : "removal_back", x.car_id ? `car:${x.car_id}` : null);
  return done(to === "done" ? "Убрали" : to === "no" ? "Отказали" : "Вернули в очередь");
}
/** Удалить человека по его просьбе: аккаунт, объявления с фото, избранное и поиски. dot ID остаётся. */
export async function dropUser(id: number): Promise<Res> {
  const me = await need("owner"), r = await sql`delete from users where id = ${Number(id)}`;
  if (!r.count) return { error: "Аккаунта уже нет" };
  await log(me.id, "user_del", `seller:${Number(id)}`);
  return { ok: "Аккаунт и все его данные удалены" };
}
/** Какие разделы видит менеджер. */
export async function setAreas(id: number, areas: Area[]): Promise<Res> {
  const me = await need("owner"), v = (["local", "import"] as const).filter((a) => areas.includes(a));
  if (!v.length) return { error: "Оставьте хотя бы один раздел" };
  const r = await sql`update admin_users set areas = ${v} where id = ${Number(id)} and role <> 'owner'`;
  if (!r.count) return { error: "Владельца изменить нельзя" };
  await log(me.id, "member_areas", `user:${Number(id)}`);
  return done(v.length > 1 ? "Открыты оба раздела" : v[0] === "local" ? "Видит только площадку" : "Видит только «Из Китая»");
}
/** Закрыть продавцу подачу: его объявления пропадают с сайта. */
export async function blockUser(id: number, on: boolean): Promise<Res> {
  const me = await need("local");
  const r = await sql`update users set blocked = ${on === true} where id = ${Number(id)}`;
  if (!r.count) return { error: "Продавец уже удалил аккаунт" };
  await log(me.id, on ? "user_block" : "user_unblock", `seller:${Number(id)}`);
  return done(on ? "Заблокирован, его объявлений на сайте нет" : "Разблокирован");
}
