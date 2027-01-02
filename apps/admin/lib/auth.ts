// Вход в админку: 1) dot ID (почта из списка сотрудников), 2) код из приложения-аутентификатора.
// Сеанс — 12 часов, без действий — 2 часа. Вышел в dot ID — закрывается и здесь.
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { codeHash, newCodes, newSecret, seal, sha, token, totpStep, unseal } from "./crypto.ts";
import { log, sql } from "./db.ts";

export type Role = "owner" | "manager";
/** Разделы админки: наша площадка и машины из Китая. */
export type Area = "local" | "import";
export type Me = { id: number; email: string; role: Role; areas: Area[]; open: boolean; totp_on: boolean; name: string | null; photo: string | null };
const DOT = (process.env.DOT_ID_URL || process.env.NEXT_PUBLIC_DOT_ID || "https://dot-id.vercel.app").replace(/\/$/, "");
const OWNERS = () => (process.env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const PROD = process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIE;
const COOKIE = PROD ? "__Host-avto-adm" : "avto-adm";

export async function dot(body: object): Promise<Record<string, unknown> | null> {
  try {
    const r = await fetch(`${DOT}/api/connect`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000), cache: "no-store" });
    return r.status >= 500 ? null : await r.json();
  } catch { return null; }
}

/** Имя, ник и фото из ответа dot ID. Чего человек не указал — null; чужую ссылку вместо фото не берём. */
export const face = (w: Record<string, unknown>) => ({
  name: typeof w.name === "string" && w.name.trim() ? w.name.trim().slice(0, 60) : null,
  nick: typeof w.nick === "string" && /^[a-z][a-z0-9_]{2,19}$/.test(w.nick) ? w.nick : null,
  photo: typeof w.photo === "string" && w.photo.startsWith(`${DOT}/api/face/`) && /\/[\w-]{22}$/.test(w.photo) ? w.photo : null,
});

/** Код от dot ID → сеанс, который ещё ждёт второго шага. */
export async function signIn(code: string, verifier: string): Promise<"ok" | "code" | "verify" | "dot" | "denied"> {
  const who = await dot({ action: "redeem", app: "avto", code, verifier });
  if (!who) return "dot";
  if (typeof who.id !== "string" || typeof who.email !== "string") return "code";
  if (!who.verified) return "verify";
  const email = who.email.toLowerCase(), id = who.id;
  // Знакомого узнаём по id в dot; по почте — только при самом первом входе: почту в dot можно сменить, и её может занять другой.
  let [u] = await sql`update admin_users set email = ${email} where dot_id = ${id} and not exists (select 1 from admin_users x where x.email = ${email} and x.dot_id is distinct from ${id}) returning id, blocked`;
  if (!u) [u] = await sql`select id, blocked from admin_users where dot_id = ${id}`;
  if (!u && OWNERS().includes(email)) [u] = await sql`insert into admin_users (email, dot_id, role) values (${email}, ${id}, 'owner')
    on conflict (email) do update set dot_id = excluded.dot_id, role = 'owner' where admin_users.dot_id is null returning id, blocked`;
  if (!u) [u] = await sql`update admin_users set dot_id = ${id} where email = ${email} and dot_id is null returning id, blocked`;
  if (!u || u.blocked) { await log(null, "login_denied"); return "denied"; }
  const f = face(who);
  await sql`update admin_users set name = ${f.name}, photo = ${f.photo} where id = ${u.id}`;
  const tok = token();
  await sql`delete from admin_sessions where created_at < now() - interval '12 hours'`;
  await sql`insert into admin_sessions (token_hash, user_id, sess) values (${sha(tok)}, ${u.id}, ${typeof who.sess === "string" ? seal(who.sess) : null})`;
  (await cookies()).set(COOKIE, tok, { httpOnly: true, secure: PROD, sameSite: "strict", path: "/", maxAge: 12 * 3600 });
  return "ok";
}

export const current = cache(async (): Promise<Me | null> => {
  const tok = (await cookies()).get(COOKIE)?.value;
  if (!tok) return null;
  const h = sha(tok);
  const [s] = await sql`select s.sess, s.open, s.checked_at < now() - interval '1 minute' as stale, u.id, u.email, u.role, u.areas, u.totp_on, u.name, u.photo
    from admin_sessions s join admin_users u on u.id = s.user_id
    where s.token_hash = ${h} and not u.blocked and s.created_at > now() - interval '12 hours' and s.last_seen_at > now() - interval '2 hours'`;
  if (!s) return null;
  if (s.stale) {
    const w = s.sess ? await dot({ action: "alive", sess: unseal(s.sess) }) : null;
    if (w?.alive === false) { await sql`delete from admin_sessions where token_hash = ${h}`; return null; }
    if (w?.alive) { const { name, photo } = face(w); Object.assign(s, { name, photo }); await sql`update admin_users set name = ${name}, photo = ${photo} where id = ${s.id}`; }
    await sql`update admin_sessions set checked_at = now(), last_seen_at = now() where token_hash = ${h}`;
    await sql`update admin_users set last_seen_at = now() where id = ${s.id}`;
  }
  return { id: s.id, email: s.email, role: s.role, areas: s.role === "owner" ? ["local", "import"] : s.areas, open: s.open, totp_on: s.totp_on, name: s.name, photo: s.photo };
});

/** Стоит в начале каждой страницы и каждого действия админки: вход, а если названо — владелец или доступ к разделу. */
export async function need(what?: "owner" | Area): Promise<Me> {
  const me = await current();
  if (!me) redirect("/login/");
  if (!me.open) redirect("/code/");
  if (what === "owner" ? me.role !== "owner" : what && !me.areas.includes(what)) redirect("/");
  return me;
}

export async function signOut() {
  const c = await cookies(), tok = c.get(COOKIE)?.value;
  if (tok) {
    const [s] = await sql`delete from admin_sessions where token_hash = ${sha(tok)} returning sess`;
    if (s?.sess) await dot({ action: "leave", sess: unseal(s.sess) });
  }
  c.delete(COOKIE);
}

/** Секрет для подключения приложения. Пока не подтверждён кодом — один и тот же при обновлении страницы. */
export async function setup(me: Me) {
  const [u] = await sql`select totp, totp_on from admin_users where id = ${me.id}`;
  if (u.totp_on) return null;
  if (u.totp) return unseal(u.totp);
  const s = newSecret();
  await sql`update admin_users set totp = ${seal(s)} where id = ${me.id}`;
  return s;
}

/** Второй шаг: код из приложения или резервный. Пять ошибок подряд — пауза 15 минут. При первом подключении возвращает резервные коды. */
export async function secondStep(me: Me, code: string): Promise<{ error?: "wait" | "code"; codes?: string[] }> {
  // Попытку засчитываем до проверки, одним запросом: параллельные запросы не обойдут предел.
  const [u] = await sql`update admin_users set fails = case when wait_until < now() then 1 else fails + 1 end,
      wait_until = case when wait_until < now() then null when fails + 1 >= 5 then now() + interval '15 minutes' else wait_until end
    where id = ${me.id} and (wait_until is null or wait_until < now()) returning totp, totp_on, totp_last, codes`;
  if (!u) return { error: "wait" };
  const step = u.totp ? totpStep(unseal(u.totp), code, u.totp_last) : null;
  let codes: string[] | undefined;
  if (step != null) {
    if (!u.totp_on) codes = newCodes();
    const r = await sql`update admin_users set totp_last = ${step}, totp_on = true, codes = ${codes ? codes.map(codeHash) : u.codes} where id = ${me.id} and totp_last < ${step}`;
    if (!r.count) return { error: "code" };
  } else {
    const h = codeHash(code);
    const r = u.totp_on ? await sql`update admin_users set codes = array_remove(codes, ${h}) where id = ${me.id} and ${h} = any(codes)` : { count: 0 };
    if (!r.count) { await log(me.id, "code_fail"); return { error: "code" }; }
  }
  await sql`update admin_users set fails = 0, wait_until = null, last_seen_at = now() where id = ${me.id}`;
  const c = await cookies(), old = c.get(COOKIE)!.value, tok = token(); // новый токен: перехваченный до второго шага бесполезен
  await sql`update admin_sessions set token_hash = ${sha(tok)}, open = true where token_hash = ${sha(old)}`;
  c.set(COOKIE, tok, { httpOnly: true, secure: PROD, sameSite: "strict", path: "/", maxAge: 12 * 3600 });
  await log(me.id, codes ? "2fa_on" : "login");
  return { codes };
}
