"use server";
// Все изменения админки. Каждое действие само проверяет вход и роль и пишет в журнал.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { need, signIn, signOut } from "../lib/auth";
import { log, sql, TEST } from "../lib/db";
import { parseMarkup } from "../lib/markup";
import { iName, tidyName } from "@/lib/import/names.ts";
import { PHOTO } from "../lib/catalog";
import { decide } from "../lib/ads";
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

export type SettingsIn = Omit<ImportSettings, "open">;
export async function saveSettings(x: SettingsIn): Promise<Res & { field?: string }> {
  const me = await need("owner");
  const { s: old } = await load();
  const num = (v: unknown) => (typeof v === "number" ? v : NaN), text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const v: ImportSettings = { open: old.open, delivery: num(x.delivery), days: [num(x.days?.[0]), num(x.days?.[1])], brv: num(x.brv), utilFree: num(x.utilFree), erevAsEv: x.erevAsEv === true, maxAge: num(x.maxAge),
    usdUzs: num(x.usdUzs), usdCny: num(x.usdCny), tg: text(x.tg, 60).replace(/^(https?:\/\/)?(t\.me\/)?@?/, ""), phone: text(x.phone, 24), chat: text(x.chat, 40) };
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
  if (v.chat && !/^-?\d+$/.test(v.chat)) return no("chat", "Чат: только номер, например -1001234567890");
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
  const me = await need();
  const [r] = await sql`select 1 from import_runs where finished_at is null and started_at > now() - ${TEST ? "6 minutes" : "30 minutes"}::interval`;
  if (r) return { error: "Обновление уже идёт" };
  await log(me.id, "sync");
  after(() => runSync().catch((e) => console.error("sync", e.message))); // в фоне после ответа; итог — в import_runs
  await new Promise((r) => setTimeout(r, 300));
  return done("Обновляем машины, это займёт пару минут");
}

export async function patchCar(id: number, x: { hidden?: boolean; pinned?: boolean; price?: number | null; note?: string }): Promise<Res> {
  const me = await need();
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
  const me = await need();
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

export type Hit = { href: string; title: string; sub: string; ph?: string };
/** Быстрый поиск по машинам, заявкам и объявлениям. */
export async function find(q: string): Promise<{ cars: Hit[]; leads: Hit[]; ads: Hit[] }> {
  await need();
  const w = String(q).toLowerCase().slice(0, 60).split(/\s+/).filter(Boolean).slice(0, 5).map((x) => `%${x.replace(/[%_\\]/g, "\\$&")}%`), tel = String(q).replace(/\D/g, "");
  if (!w.length) return { cars: [], leads: [], ads: [] };
  const [cs, ls, as] = await Promise.all([
    sql`select id, mk, md, y, km, f, photos[1] as ph, gone_at from import_cars where ${w.reduce((a, x) => sql`${a} and concat_ws(' ', id, mk, md, tr, y) ilike ${x}`, sql`true`)} order by gone_at is not null, not (concat_ws(' ', mk, md) ilike ${w[0]}), photos = '{}', pinned desc, listed_at desc limit 7`,
    sql`select id, name, car_title, status, created_at from leads where (${w.reduce((a, x) => sql`${a} and concat_ws(' ', name, car_title) ilike ${x}`, sql`true`)}) ${tel.length > 3 ? sql`or regexp_replace(phone, '\\D', '', 'g') like ${`%${tel}%`}` : sql``} order by created_at desc limit 5`,
    sql`select a.id, a.mk, a.md, a.y, a.status, a.name, (select p.id from ad_photos p where p.ad_id = a.id order by p.pos limit 1) as ph from ads a where (${w.reduce((a, x) => sql`${a} and concat_ws(' ', a.id, a.mk, a.md, a.y, a.name) ilike ${x}`, sql`true`)}) ${tel.length > 3 ? sql`or a.phone like ${`%${tel}%`}` : sql``} order by a.created_at desc limit 5`,
  ]);
  return { cars: cs.map((c) => { const t = tidyName(c.mk, c.md); return { href: `/cars/${c.id}/`, title: `${iName(t)} ${c.y}`, sub: c.gone_at ? "уже продана" : `${n(c.km)} км, ${FUEL[c.f]}`, ph: c.ph ? PHOTO + c.ph : undefined }; }),
    leads: ls.map((l) => ({ href: `/leads/${l.id}/`, title: l.name, sub: `${l.car_title ?? "без машины"}, ${LEAD1[l.status].toLowerCase()}` })),
    ads: as.map((a) => ({ href: `/ads/${a.id}/`, title: `${a.mk} ${a.md} ${a.y}`, sub: `${a.name}, ${AD[a.status].toLowerCase()}`, ph: a.ph ? `/pub/ph/${a.ph}/s/` : undefined })) };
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
  const me = await need(), why = String(reason).trim().slice(0, 300);
  if (!ok && !why) return { error: "Напишите причину: её увидит продавец" };
  if (!(await decide(Number(id), ok, why))) return { error: "Объявление уже изменилось. Обновите страницу" };
  await log(me.id, ok ? "ad_ok" : "ad_no", `ad:${Number(id)}`, ok ? {} : { reason: why });
  if (ok) after(() => runAlerts().catch((e) => console.error("alerts", (e as Error).message))); // кому подходит — узнают сразу
  const [x] = await sql`select id from ads where status = 'review' order by created_at limit 1`;
  return { ...done(ok ? "Опубликовано" : "Отклонено, продавец увидит причину"), next: x?.id };
}
/** «Уже продана»: убрать машину с сайта, снять отметки или отменить решение (пусто). */
export async function markSold(id: number, state: "sold" | "ok" | ""): Promise<Res> {
  const me = await need(), car = Number(id);
  if (!Number.isSafeInteger(car) || !["sold", "ok", ""].includes(state)) return { error: "Не получилось, обновите страницу" };
  if (state) await sql`insert into car_marks (car_id, state, by_id) values (${car}, ${state}, ${me.id}) on conflict (car_id) do update set state = excluded.state, by_id = excluded.by_id, at = now() where car_marks.state <> 'removed'`;
  else await sql`delete from car_marks where car_id = ${car} and state <> 'removed'`;
  await log(me.id, state === "sold" ? "car_sold" : state ? "car_ok" : "car_back", `car:${car}`);
  return done(state === "sold" ? "Убрали с сайта" : state ? "Отметки сняты" : "Вернули");
}
/** Просьба убрать объявление: убираем навсегда, отказываем или возвращаем в очередь. */
export async function settleRemoval(id: number, to: "done" | "no" | "new"): Promise<Res> {
  const me = await need();
  if (!Number.isSafeInteger(Number(id)) || !["done", "no", "new"].includes(to)) return { error: "Не получилось, обновите страницу" };
  const [x] = await sql`update removals set status = ${to}, by_id = ${me.id}, closed_at = ${to === "new" ? null : sql`now()`} where id = ${Number(id)} returning car_id`;
  if (!x) return { error: "Не получилось, обновите страницу" };
  if (x.car_id && to === "done") await sql`insert into car_marks (car_id, state, by_id) values (${x.car_id}, 'removed', ${me.id}) on conflict (car_id) do update set state = 'removed', by_id = excluded.by_id, at = now()`;
  if (x.car_id && to === "new") await sql`delete from car_marks where car_id = ${x.car_id} and state = 'removed'`;
  await log(me.id, to === "done" ? "removal_ok" : to === "no" ? "removal_no" : "removal_back", x.car_id ? `car:${x.car_id}` : null);
  return done(to === "done" ? "Убрали" : to === "no" ? "Отказали" : "Вернули в очередь");
}
/** Закрыть продавцу подачу: его объявления пропадают с сайта. */
export async function blockUser(id: number, on: boolean): Promise<Res> {
  const me = await need();
  const r = await sql`update users set blocked = ${on === true} where id = ${Number(id)}`;
  if (!r.count) return { error: "Продавец уже удалил аккаунт" };
  await log(me.id, on ? "user_block" : "user_unblock", `seller:${Number(id)}`);
  return done(on ? "Заблокирован, его объявлений на сайте нет" : "Разблокирован");
}
