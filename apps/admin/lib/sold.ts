// «Уже продана»: отметки покупателей. Двое разных людей сказали — на сайте «может быть продана», убирает машину только команда.
import type { Marks } from "@/lib/marks";
import { sql } from "./db";

export const NEED = 2;
const live = sql`from car_reports r left join car_marks k on k.car_id = r.car_id where r.at > now() - interval '60 days' and (k.car_id is null or r.at > k.at)`;
export async function marks(): Promise<Marks> {
  const [gone, maybe] = await Promise.all([
    // убранные по просьбе владельца не возвращаются и с новым постом: срок у них бесконечный
    sql`select car_id::float8 as id, case when state = 'removed' then 9e15::float8 else extract(epoch from at)::float8 * 1000 end as at from car_marks where state = 'removed' or (state = 'sold' and at > now() - interval '180 days')`,
    sql`select r.car_id::float8 as id, extract(epoch from max(r.at))::float8 * 1000 as at ${live} group by r.car_id having count(*) >= ${NEED}`]);
  const row = (x: Record<string, number>): [number, number] => [x.id, Math.round(x.at)];
  return { gone: gone.map((x) => row(x as never)), maybe: maybe.map((x) => row(x as never)) };
}
/** Для команды: о каких машинах сказали «продана», чаще всего отмеченные первыми. */
export const reported = () => sql<{ id: number; n: number; at: Date }[]>`select r.car_id::float8 as id, count(*)::int as n, max(r.at) as at ${live} group by r.car_id order by count(*) desc, max(r.at) desc limit 200`;
export const asked = async () => (await sql`select count(*)::int as n from removals where status = 'new'`)[0].n as number;
export const waiting = async () => (await sql`select count(distinct r.car_id)::int as n ${live}`)[0].n as number;
