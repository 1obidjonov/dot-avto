"use server";
// Все изменения админки. Каждое действие само проверяет вход и роль и пишет в журнал.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { need, signIn, signOut } from "../lib/auth";
import { log, sql, TEST } from "../lib/db";
import { parseMarkup } from "../lib/markup";
import { type ImportSettings, load, save } from "../lib/settings";
import { runSync } from "../lib/sync";
import type { Res } from "./ui";

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string) => { const s = str(f, k).replace(/\s/g, "").replace(",", "."); return s === "" ? 0 : Number(s); };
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

export async function saveSettings(_: Res, f: FormData): Promise<Res> {
  const me = await need("owner");
  const { s: old } = await load();
  const v: ImportSettings = { ...old, delivery: num(f, "delivery"), days: [num(f, "d1"), num(f, "d2")], brv: num(f, "brv"), utilFree: num(f, "utilFree"), erevAsEv: f.get("erevAsEv") === "on",
    usdUzs: num(f, "usdUzs"), usdCny: num(f, "usdCny"), tg: str(f, "tg", 40).replace(/^(https?:\/\/)?(t\.me\/)?@?/, ""), phone: str(f, "phone", 24), chat: str(f, "chat", 40) };
  const bad = (x: number, a: number, b: number) => !Number.isFinite(x) || x < a || x > b;
  if (bad(v.delivery, 0, 50_000)) return { error: "Доставка: число от 0 до 50 000" };
  if (bad(v.days[0], 1, 365) || bad(v.days[1], v.days[0], 365)) return { error: "Срок: от меньшего к большему, до 365 дней" };
  if (bad(v.brv, 100_000, 5_000_000)) return { error: "БРВ: число от 100 000 до 5 000 000 сум" };
  if (bad(v.utilFree, 0, 500_000)) return { error: "Освобождение от утильсбора: цена от 0 до 500 000 $" };
  if (v.usdUzs && bad(v.usdUzs, 5000, 100_000)) return { error: "Курс доллара: от 5 000 до 100 000 сум" };
  if (v.usdCny && bad(v.usdCny, 3, 20)) return { error: "Курс юаня: от 3 до 20 за доллар" };
  if (v.tg && !/^\w{4,32}$/.test(v.tg)) return { error: "Telegram: только имя, например dotavto" };
  if (v.phone && !/^\+[\d\s()-]{9,}$/.test(v.phone)) return { error: "Телефон: с плюсом и кодом страны" };
  if (v.chat && !/^-?\d+$/.test(v.chat)) return { error: "Чат уведомлений: номер чата, например -1001234567890" };
  const keys = Object.keys(v) as (keyof ImportSettings)[], diff = keys.filter((k) => JSON.stringify(v[k]) !== JSON.stringify(old[k]));
  if (!diff.length) return { ok: "Ничего не изменилось" };
  await save("import", v);
  await log(me.id, "settings", null, Object.fromEntries(diff.map((k) => [k, [old[k], v[k]]])));
  return done();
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
  return done(s.open ? "Раздел закрыт" : "Раздел открыт");
}

export async function syncNow(): Promise<Res> {
  const me = await need();
  const [r] = await sql`select 1 from import_runs where finished_at is null and started_at > now() - ${TEST ? "6 minutes" : "30 minutes"}::interval`;
  if (r) return { error: "Обновление уже идёт" };
  await log(me.id, "sync");
  after(() => runSync().catch((e) => console.error("sync", e.message))); // в фоне после ответа; итог — в import_runs
  await new Promise((r) => setTimeout(r, 300));
  return done("Запущено, займёт пару минут");
}

export async function saveCar(id: number, _: Res, f: FormData): Promise<Res> {
  const me = await need();
  const [old] = await sql`select hidden, pinned, price_usd, note from import_cars where id = ${Number(id)}`;
  if (!old) return { error: "Машина не найдена" };
  const own = num(f, "price");
  if (!Number.isFinite(own) || own < 0 || own > 1_000_000) return { error: "Цена: число до 1 000 000 $" };
  // цену меняет только владелец
  const v = { hidden: f.get("hidden") === "on", pinned: f.get("pinned") === "on", price_usd: me.role === "owner" ? Math.round(own) || null : old.price_usd, note: str(f, "note", 1000) || null };
  await sql`update import_cars set ${sql(v)} where id = ${Number(id)}`;
  const diff = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== old[k]).map(([k, x]) => [k, k === "note" ? "изменена" : [old[k], x]]));
  if (!Object.keys(diff).length) return { ok: "Ничего не изменилось" };
  await log(me.id, "car", `car:${Number(id)}`, diff);
  return done();
}

export async function saveLead(id: number, _: Res, f: FormData): Promise<Res> {
  const me = await need();
  const [old] = await sql`select status, assigned_to, note from leads where id = ${Number(id)}`;
  if (!old) return { error: "Заявка не найдена" };
  const status = str(f, "status");
  if (!["new", "work", "won", "lost"].includes(status)) return { error: "Выберите статус" };
  let who: number | null = Number(str(f, "who")) || null;
  if (status !== "new" && !who) who = me.id; // взял в работу — значит, его
  if (who && !(await sql`select 1 from admin_users where id = ${who} and not blocked`).length) return { error: "Такого сотрудника нет" };
  const note = str(f, "note", 3000) || null;
  await sql`update leads set status = ${status}, assigned_to = ${who}, note = ${note}, updated_at = now() where id = ${Number(id)}`;
  // в журнал — без текста заметки: в ней могут быть данные клиента
  await log(me.id, "lead", `lead:${Number(id)}`, { ...(status !== old.status ? { status: [old.status, status] } : {}), ...(who !== old.assigned_to ? { who: [old.assigned_to, who] } : {}), ...(note !== old.note ? { note: "изменена" } : {}) });
  return done();
}
export async function deleteLead(id: number): Promise<Res> {
  const me = await need("owner");
  await sql`delete from leads where id = ${Number(id)}`;
  await log(me.id, "lead_del", `lead:${Number(id)}`);
  revalidatePath("/", "layout");
  redirect("/leads/");
}

export async function addMember(_: Res, f: FormData): Promise<Res> {
  const me = await need("owner");
  const email = str(f, "email", 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Проверьте почту" };
  const [u] = await sql`insert into admin_users (email) values (${email}) on conflict do nothing returning id`;
  if (!u) return { error: "Эта почта уже в списке" };
  await log(me.id, "member_add", `user:${u.id}`);
  return done("Добавлен. Пусть войдёт через dot ID с этой почтой");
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
  return done();
}
