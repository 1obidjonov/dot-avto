// Посетители сайта: вход через dot ID и запросы после входа. Контракт: docs/api/account.md.
import { after } from "next/server";
import { dot, face } from "./auth";
import { seal, sha, token, unseal } from "./crypto.ts";
import { sql } from "./db.ts";
import { allow, cors, ipOf, siteOk } from "./pub.ts";

type Card = { id: number | string; email: string; name: string | null; nick: string | null; photo: string | null };
export type User = Card & { id: number; blocked: boolean; tok: string; sess: string | null };
/** Человек, каким его видит он сам на сайте. Имя, ник и фото он ведёт в dot ID. */
export const card = (u: Card) => ({ id: String(u.id), email: u.email, name: u.name, nick: u.nick, photo: u.photo });
export class Fail extends Error { constructor(public status: number, public code: string, public more: object = {}) { super(code); } }

/** Код от dot ID → сеанс сайта. Человека узнаём только по id в dot: почту можно сменить, и её может занять другой. */
export async function enter(code: unknown, verifier: unknown) {
  const who = await dot({ action: "redeem", app: "avto", code: String(code ?? "").slice(0, 200), verifier: String(verifier ?? "").slice(0, 200) });
  if (!who) throw new Fail(502, "dot");
  if (typeof who.id !== "string" || typeof who.email !== "string") throw new Fail(400, "code");
  if (!who.verified) throw new Fail(403, "verify");
  const f = face(who), [u] = await sql`insert into users (dot_id, email, name, nick, photo) values (${who.id}, ${who.email.toLowerCase()}, ${f.name}, ${f.nick}, ${f.photo})
    on conflict (dot_id) do update set email = excluded.email, name = excluded.name, nick = excluded.nick, photo = excluded.photo, last_seen_at = now() returning id, email, name, nick, photo, (xmax = 0) as created`;
  const tok = token();
  await sql`delete from user_sessions where expires_at < now()`;
  await sql`insert into user_sessions (token_hash, user_id, expires_at, sess) values (${sha(tok)}, ${u.id}, now() + interval '180 days', ${typeof who.sess === "string" ? seal(who.sess) : null})`;
  return { token: tok, user: card(u as never), created: u.created as boolean };
}

/** Спросить dot ID: вход ещё открыт? Заодно обновляем почту, имя, ник и фото. null — человек вышел; dot не ответил — оставляем, что есть. */
export async function fresh<T extends Card & { tok: string; sess: string | null }>(u: T): Promise<T | null> {
  const w = u.sess ? await dot({ action: "alive", sess: unseal(u.sess) }) : null;
  if (w?.alive === false) { await sql`delete from user_sessions where token_hash = ${sha(u.tok)}`; return null; }
  if (!w?.alive) return u;
  const f = { ...face(w), email: typeof w.email === "string" ? w.email.toLowerCase() : u.email };
  await sql`update users set ${sql(f)} where id = ${u.id}`;
  return { ...u, ...f };
}

async function userOf(req: Request): Promise<User> {
  const tok = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  const [s] = tok ? await sql`select s.sess, s.checked_at < now() - interval '1 minute' as stale, u.id, u.email, u.blocked, u.name, u.nick, u.photo from user_sessions s join users u on u.id = s.user_id where s.token_hash = ${sha(tok)} and s.expires_at > now()` : [];
  if (!s) throw new Fail(401, "auth");
  const u = { id: s.id, email: s.email, blocked: s.blocked, name: s.name, nick: s.nick, photo: s.photo, tok, sess: s.sess } as User;
  // продлеваем и спрашиваем dot ID, не вышел ли человек там, — после ответа, чтобы не задерживать страницу
  if (s.stale) after(async () => {
    await sql`update user_sessions set checked_at = now(), last_seen_at = now(), expires_at = now() + interval '180 days' where token_hash = ${sha(tok)}`;
    await sql`update users set last_seen_at = now() where id = ${s.id}`;
    await fresh(u);
  });
  return u;
}

export async function leave(u: User) {
  const [s] = await sql`delete from user_sessions where token_hash = ${sha(u.tok)} returning sess`;
  if (s?.sess) after(() => dot({ action: "leave", sess: unseal(s.sess) }));
}

export const OPTIONS = (req: Request) => new Response(null, { status: 204, headers: cors(req) });
const send = (req: Request, status: number, body: object) => Response.json(body, { status, headers: cors(req, { "cache-control": "no-store" }) });
async function run(req: Request, f: () => Promise<object>) {
  try {
    if (!siteOk(req)) throw new Fail(403, "origin");
    return send(req, 200, await f());
  } catch (e) {
    if (e instanceof Fail) return send(req, e.status, { error: e.code, ...e.more });
    console.error("v1", new URL(req.url).pathname, (e as Error).message); // без тела запроса: там телефон и токен
    return send(req, 500, { error: "server" });
  }
}
/** Запрос без входа. */
export const open = (f: (req: Request) => Promise<object>) => (req: Request) => run(req, () => { if (!allow(`open:${ipOf(req)}`, 30, 600_000)) throw new Fail(429, "slow"); return f(req); });
/** Запрос человека, который вошёл. */
export const mine = <P = unknown>(f: (u: User, req: Request, params: P) => Promise<object>, max = 60) => (req: Request, ctx: { params: Promise<P> }) => run(req, async () => {
  const u = await userOf(req);
  if (!allow(`${req.method}${new URL(req.url).pathname.replace(/\d+/g, "")}:${u.id}`, max, 60_000)) throw new Fail(429, "slow");
  return f(u, req, await ctx.params);
});
export async function json(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > 262_144) throw new Fail(400, "bad");
  try { const b = JSON.parse(raw || "{}"); if (b && typeof b === "object" && !Array.isArray(b)) return b; } catch { /* ниже */ }
  throw new Fail(400, "bad");
}
