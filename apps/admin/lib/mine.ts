// Личное человека: избранное, просмотренное, поиски, настройки. Правила слияния — docs/api/account.md.
import { sql } from "./db.ts";

type Op = { k: string; id: string; v: unknown; t: number };
const LIMIT: Record<string, number> = { fav: 1000, search: 100 }, RECENT = 60, PAGE = 500;
const SETS: Record<string, unknown[]> = { cur: ["usd", "uzs"], theme: ["system", "light", "dark"] };
export function opOk(o: Op) {
  if (!o || typeof o.id !== "string" || !o.id || o.id.length > 64 || !Number.isFinite(o.t)) return false;
  if (o.k === "set") return o.v === null || (SETS[o.id] ?? []).includes(o.v);
  return ["fav", "recent", "search"].includes(o.k) && (o.v === null || (typeof o.v === "object" && typeof (o.v as { at?: unknown }).at === "number" && JSON.stringify(o.v).length <= 4096));
}

export async function sync(user: number, cursor: unknown, list: unknown): Promise<object | "bad" | "limit"> {
  if (!Array.isArray(list) || list.length > 200 || !list.every(opOk) || !(cursor === null || (typeof cursor === "string" && /^\d{1,15}$/.test(cursor)))) return "bad";
  const last = new Map<string, Op>(), max = Date.now() + 60_000;
  for (const o of list as Op[]) { const t = Math.min(Math.round(o.t), max), k = `${o.k}:${o.id}`; if (!(last.get(k)?.t! > t)) last.set(k, { k: o.k, id: o.id, v: o.v ?? null, t }); }
  const ops = [...last.values()];
  return sql.begin(async (q) => {
    await q`select 1 from users where id = ${user} for update`; // два устройства разом: по очереди
    if (ops.length) {
      await q`insert into user_items (user_id, kind, key, value, t) select ${user}, x.k, x.id, x.v, x.t from jsonb_to_recordset(${q.json(ops as never)}) as x(k text, id text, v jsonb, t bigint)
        on conflict (user_id, kind, key) do update set value = excluded.value, t = excluded.t, rev = nextval('user_items_rev'), updated_at = now() where user_items.t <= excluded.t`;
      const n = await q`select kind, count(*)::int as n from user_items where user_id = ${user} and value is not null group by kind`;
      if (ops.some((o) => o.v !== null) && n.some((r) => r.n > (LIMIT[r.kind] ?? Infinity))) throw "limit"; // откатывает всё присланное
      await q`delete from user_items where user_id = ${user} and kind = 'recent' and key in (select key from user_items where user_id = ${user} and kind = 'recent' and value is not null order by (value->>'at')::numeric desc offset ${RECENT})`;
    }
    const [{ top }] = await q`select coalesce(max(rev), 0) as top from user_items where user_id = ${user}`;
    // курсор больше нашего — база другая (переезд): отдаём снимок заново
    const reset = cursor !== null && Number(cursor) > top, from = cursor === null || reset ? null : Number(cursor);
    const rows = await q`select kind as k, key as id, value as v, t, rev from user_items where user_id = ${user} ${from === null ? q`and value is not null` : q`and rev > ${from}`} order by rev limit ${PAGE + 1}`;
    const page = rows.slice(0, PAGE);
    return { cursor: String(page.length ? page[page.length - 1].rev : from ?? top), changes: page.map(({ k, id, v, t }) => ({ k, id, v, t })), more: rows.length > PAGE, reset };
  }).catch((e) => { if (e === "limit") return "limit" as const; throw e; });
}
