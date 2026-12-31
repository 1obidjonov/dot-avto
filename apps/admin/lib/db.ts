import postgres from "postgres";

/** Neon дописывает к адресу channel_binding: пулер принимает его за параметр сервера и отказывает. */
export const dbUrl = (u = process.env.DATABASE_URL) => { if (!u) return "postgres://localhost/dotavto"; const x = new URL(u); x.searchParams.delete("channel_binding"); return x.href; };
/** Тестовая версия на Vercel — вне Узбекистана: имена и телефоны клиентов здесь не сохраняем. */
export const TEST = Boolean(process.env.VERCEL);

const g = globalThis as unknown as { sql?: postgres.Sql };
export const sql = (g.sql ??= postgres(dbUrl(), { max: 8, prepare: !TEST, idle_timeout: TEST ? 20 : undefined, onnotice: () => {}, types: { numeric: { to: 1700, from: [1700], serialize: String, parse: Number }, bigint: { to: 20, from: [20], serialize: String, parse: Number } } })) as postgres.Sql;

export async function log(user: number | null, action: string, target?: string | null, detail: object = {}) {
  await sql`insert into admin_log (user_id, action, target, detail) values (${user}, ${action}, ${target ?? null}, ${sql.json(detail as postgres.JSONValue)})`;
}
