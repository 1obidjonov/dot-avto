import postgres from "postgres";

const g = globalThis as unknown as { sql?: postgres.Sql };
export const sql = (g.sql ??= postgres(process.env.DATABASE_URL ?? "postgres://localhost/dotavto", { max: 8, onnotice: () => {}, types: { numeric: { to: 1700, from: [1700], serialize: String, parse: Number }, bigint: { to: 20, from: [20], serialize: String, parse: Number } } })) as postgres.Sql;

export async function log(user: number | null, action: string, target?: string | null, detail: object = {}) {
  await sql`insert into admin_log (user_id, action, target, detail) values (${user}, ${action}, ${target ?? null}, ${sql.json(detail as postgres.JSONValue)})`;
}
