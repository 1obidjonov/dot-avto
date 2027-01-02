import Link from "next/link";
import { Wait } from "../../../ui";
import { notFound } from "next/navigation";
import { Glyph } from "@/app/dots";
import { iName } from "@/lib/import/names.ts";
import { need } from "../../../../lib/auth";
import { PHOTO, cars } from "../../../../lib/catalog";
import { sql } from "../../../../lib/db";
import { FUEL, LEAD1, n, nameOf, usd, when } from "../../../../lib/labels";
import { siteUrl } from "../../../../lib/pub";
import { load } from "../../../../lib/settings";
import { Desk } from "./desk";

export default async function Lead({ params }: { params: Promise<{ id: string }> }) {
  const me = await need("import"), id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2e9) notFound();
  const [[l], team, hist, { s }] = await Promise.all([sql`select * from leads where id = ${id}`, sql`select id, name, email from admin_users where not blocked order by id`,
    sql`select a.id, a.action, a.detail, a.at, coalesce(u.name, u.email) as by from admin_log a left join admin_users u on u.id = a.user_id where target = ${`lead:${id}`} order by at desc limit 50`, load()]);
  if (!l) notFound();
  const c = l.car_id ? (await cars({ id: l.car_id }))[0] : undefined, link = c && siteUrl(`/import/car/?id=${c.id}`, s.open), diff = c && l.price_usd ? c.k.total - l.price_usd : 0;
  const mail = (x: unknown) => nameOf(team.find((u) => u.id === x)) || "никто";
  const text = (h: { action: string; detail: Record<string, unknown> }) => { const d = h.detail as { status?: [string, string]; who?: [number, number]; note?: string }; return h.action === "lead_new" ? "Клиент оставил заявку" : [d.status && `${LEAD1[d.status[0]]} → ${LEAD1[d.status[1]]}`, d.who && `Ответственный: ${mail(d.who[1])}`, d.note && "Изменена заметка"].filter(Boolean).join(", ") || "Изменена"; };
  // в сообщение клиенту — только открытая ссылка: ключ закрытого просмотра наружу не отдаём
  const hello = l.lang === "uz" ? `Assalomu alaykum, ${l.name}! dot.avto. ${l.car_title ?? "Maşina"} böyiça ariza qoldirgan edingiz.` : `Здравствуйте, ${l.name}! Это dot.avto. Вы оставляли заявку${l.car_title ? ` на ${l.car_title}` : ""}.`;
  return <>
    <Link href="/leads/" className="a-back"><Wait /><Glyph name="left" s="xs" />Заявки</Link>
    <div className="a-split"><div className="a-col">
      <Desk l={{ id, name: l.name, phone: l.phone, contact: l.contact, status: l.status, who: l.assigned_to, note: l.note ?? "", hello: s.open && c ? `${hello} ${siteUrl(`/import/car/?id=${c.id}`, true)}` : hello }} team={team.map((u) => ({ id: u.id, name: nameOf(u as never) }))} owner={me.role === "owner"}>
        {l.message && <blockquote>{l.message}</blockquote>}</Desk>
      <section><h2 className="h2">Что было</h2><ol className="a-line">{(hist.some((h) => h.action === "lead_new") ? hist : [...hist, { id: 0, action: "lead_new", detail: {}, at: l.created_at, by: null }]).map((h) => <li key={h.id}><span>{text(h as never)}</span><small>{[h.by, when(h.at)].filter(Boolean).join(", ")}</small></li>)}</ol></section></div>
      <aside className="a-aside">{c ? <section className="a-car"><Link href={`/import/cars/${c.id}/`} className="ph">{c.photos[0] && <img src={PHOTO + c.photos[0]} alt="" className="ok" referrerPolicy="no-referrer" />}</Link>
        <div><h2 className="h2">{iName(c)} {c.y}</h2><p className="sm dim">{n(c.km)} км, {FUEL[c.f]}, номер {c.id}</p></div>
        {(c.gone_at || c.hidden || c.ban) && <p className="a-warn">{c.gone_at ? "У поставщика её больше нет." : c.ban ? "Ввозить нельзя, с сайта скрыта." : "Скрыта с сайта."}</p>}
        <dl className="a-kv"><div><dt>Под ключ сейчас</dt><dd>{usd(c.k.total)}</dd></div>{l.price_usd && diff !== 0 && <div><dt>Клиент видел</dt><dd>{usd(l.price_usd)}</dd></div>}<div><dt>Закупка</dt><dd>{usd(c.cost)}</dd></div><div><dt>Заработок</dt><dd className={c.p < c.cost ? "acc" : ""}>{usd(c.p - c.cost)}</dd></div></dl>
        <div className="a-row"><Link className="btn sm soft" href={`/import/cars/${c.id}/`}>Открыть машину</Link><a className="btn sm ghost" href={link} target="_blank" rel="noopener">Как на сайте</a></div></section>
        : <section className="a-car"><h2 className="h2">{l.car_title ?? "Без машины"}</h2>{l.price_usd && <p className="dim">Клиент видел цену {usd(l.price_usd)}</p>}</section>}
      </aside></div></>;
}
