import { Glyph } from "@/app/dots";
import { Photo } from "@/app/ui";
import { carName } from "@/lib/data";
import { need } from "../../../lib/auth";
import { sql } from "../../../lib/db";
import { SITE, feed } from "../../../lib/feed";
import { since } from "../../../lib/labels";
import { Live } from "../../ui";
import { Review } from "../review";
import { Settle } from "./settle";

const WHO: Record<string, string> = { seller: "Продавец", photo: "Автор фото или видео", channel: "Владелец канала", other: "Другое" };
/** Просьбы убрать объявление. На сайте обещаем ответить за три рабочих дня. */
export default async function Removals() {
  await need("local");
  const [xs, f] = await Promise.all([sql<{ id: number; car: number | null; who: string; note: string; contact: string; status: string; at: Date }[]>`
    select id::int, car_id::float8 as car, who, note, contact, status, at from removals where status = 'new' or closed_at > now() - interval '30 days' order by (status = 'new') desc, at limit 200`, feed()]);
  return <><Live />
    <header className="a-hero"><h1 className="display">Просьбы убрать</h1></header>
    <Review at="asks" />
    <p className="a-note dim">Продавцы и авторы фото просят убрать объявление. На сайте обещаем ответить за три рабочих дня. Убранная машина не вернётся, даже если канал выложит её снова.</p>
    {xs.length ? <section className="a-queue a-sold">{xs.map((x) => { const c = x.car ? f.byId.get(x.car) : null, name = c ? `${carName(c)} ${c.y ?? ""}` : x.car ? `Машина № ${x.car}` : "Без машины"; return <div key={x.id}>
      <span className="ph">{c ? <Photo src={c.ph[0]} alt="" /> : <Glyph name="doc" s="md" />}</span>
      <span className="w"><b>{x.car ? <a href={`${SITE}/car/?id=${x.car}`} target="_blank" rel="noopener">{name}</a> : name}</b><small>{WHO[x.who]}, {since(x.at)}{x.contact && `, ответить: ${x.contact}`}</small>{x.note && <small>{x.note}</small>}</span>
      {x.status === "new" ? <Settle id={x.id} car={!!x.car} /> : <span className="s">{x.status === "done" ? "Убрали" : "Отказ"}</span>}</div>; })}</section>
      : <div className="a-nil"><Glyph name="check" s="xl" /><p className="title">Просьб нет</p></div>}</>;
}
