import Link from "next/link";
import { need } from "../../lib/auth";
import { PHOTO, cars, onSale } from "../../lib/catalog";
import { sql } from "../../lib/db";
import { CONTACT, LEAD1, LOW, day, n, pl, since, waits, usd, when } from "../../lib/labels";
import { load } from "../../lib/settings";
import { iName } from "@/lib/import/names.ts";
import { Glyph } from "@/app/dots";
import { Live, Wait } from "../ui";
import { OpenToggle, SyncButton } from "./home";
import { type Dot, Stock } from "./stock";

export default async function Home() {
  const me = await need();
  const [{ s, markup, rates, usdCny, ready }, all, [run], leads, [c], [team], [ads]] = await Promise.all([
    load(), cars({ live: true }), sql`select * from import_runs order by id desc limit 1`,
    sql`select l.id, l.car_title, l.name, l.status, l.contact, l.price_usd, l.created_at, i.photos[1] as ph from leads l left join import_cars i on i.id = l.car_id where l.status in ('new', 'work') order by (l.status = 'new') desc, l.created_at desc limit 5`,
    sql`select count(*) filter (where status = 'new')::int as fresh, count(*) filter (where status = 'work')::int as work, count(*) filter (where status = 'won' and updated_at > now() - interval '30 days')::int as won, min(created_at) filter (where status = 'new') as oldest from leads`,
    sql`select count(*) filter (where role <> 'owner' and not blocked)::int as n from admin_users`,
    sql`select count(*)::int as n, min(updated_at) as oldest from ads where status = 'review'`,
  ]);
  const show = all.filter(onSale), week = Date.now() - 7 * 864e5, first = Math.min(...show.map((x) => +x.first_seen));
  const dots: Dot[] = show.map((x) => ({ id: x.id, t: `${iName(x)} ${x.y}`, p: x.k.total, e: x.p - x.cost, d: x.diff, ph: x.photos[0], f: x.f, low: x.diff != null && x.diff <= LOW, pin: x.pinned, fresh: +x.first_seen > week && +x.first_seen > first + 6 * 36e5 }));
  const d = run?.detail ?? {}, going = !!run && !run.finished_at && Date.now() - +run.started_at < 30 * 6e4, owner = me.role === "owner";
  const steps: [boolean, string, string, string, boolean?][] = [
    [ready && show.length > 0, "Машины загружены", show.length ? `${n(show.length)} на витрине` : "Нажмите «Обновить машины»", "/cars/"],
    [!!markup, "Наценка", markup ? `${String(markup.default).replace(".", ",")}%${markup.rules.length ? ` и ${markup.rules.length} ${pl(markup.rules.length, "правило", "правила", "правил")}` : ""}` : "Без неё раздел не открыть", "/price/"],
    [!!(s.phone || s.tg), "Телефон или Telegram", s.phone || s.tg ? [s.phone, s.tg && `@${s.tg}`].filter(Boolean).join(", ") : "Клиент сможет только оставить заявку", "/settings/#contacts", true],
    [!!s.chat, "Уведомления о заявках", s.chat ? "Приходят в чат Telegram" : "Пока узнаете только здесь", "/settings/#contacts", true],
    [team.n > 0, "Менеджер", team.n ? `${team.n} в команде` : "Заявки разбираете вы сами", "/team/", true],
  ];
  const h = c.fresh ? `${n(c.fresh)} ${pl(c.fresh, "заявка ждёт", "заявки ждут", "заявок ждут")} ответа` : c.work ? "Все заявки разобраны" : "Новых заявок нет";
  return <>
    <Live fast={going} />
    <header className="a-hero"><div><p className="dim">{day(new Date()).replace(/^./, (x) => x.toUpperCase())}</p><h1 className="display">{h}</h1></div>
      {c.fresh > 0 ? <Link className="btn" href="/leads/">Ответить<span className="wait">ждёт {since(c.oldest)}</span></Link> : c.work > 0 ? <Link className="btn soft" href="/leads/">В работе {n(c.work)}</Link> : null}</header>

    {ads.n > 0 && <section className="a-queue"><Link href="/ads/"><Wait /><span className="ph"><Glyph name="doc" s="md" /></span><span className="w"><b>{n(ads.n)} {pl(ads.n, "объявление", "объявления", "объявлений")} на проверке</b><small>Продавцы подали на сайте</small></span><span className="s new">{waits(ads.oldest)}</span></Link></section>}
    {leads.length > 0 && <section className="a-queue">{leads.map((l) => <Link key={l.id} href={`/leads/${l.id}/`}><Wait />
      <span className="ph">{l.ph ? <img src={PHOTO + l.ph} alt="" referrerPolicy="no-referrer" className="ok" /> : <Glyph name="car" s="md" />}</span>
      <span className="w"><b>{l.name}</b><small>{l.car_title ?? "Без машины"}</small></span>
      <span className="m">{CONTACT[l.contact]}</span><span className="m tnum">{l.price_usd ? usd(l.price_usd) : ""}</span>
      <span className={`s ${l.status === "new" ? "new" : ""}`}>{l.status === "new" ? `ждёт ${since(l.created_at)}` : LEAD1[l.status]}</span></Link>)}</section>}

    {dots.length > 0 && <Stock dots={dots} photo={PHOTO} />}

    <div className="a-two">
      <section className="a-open">
        <div className="hd"><h2 className="h">{s.open ? "Раздел «Из Китая» открыт" : "Перед открытием"}</h2><p>{s.open ? "Посетители видят машины и цены." : "Посетители пока видят «скоро». Обязательны первые два пункта."}</p></div>
        <ol>{steps.map(([ok, t, sub, href, soft]) => <li key={t} className={ok ? "ok" : soft ? "soft" : "todo"}>{owner ? <Link href={href}><i>{ok && <Glyph name="check" s="xs" />}</i><span>{t}<small>{sub}</small></span><Glyph name="right" s="xs" /></Link> : <span className="ln"><i>{ok && <Glyph name="check" s="xs" />}</i><span>{t}<small>{sub}</small></span></span>}</li>)}</ol>
        {owner && <OpenToggle open={s.open} can={!!markup && ready} />}
      </section>
      <section className="a-sync">
        <div className="hd"><h2 className="h">Поставщик</h2><p>{going ? "Идёт обновление, страница обновится сама." : !run ? "Машины ещё не загружали." : run.ok ? `Обновлено ${since(run.finished_at) === "только что" ? "только что" : `${since(run.finished_at)} назад`}.` : `Обновление ${when(run.finished_at ?? run.started_at)} не удалось.`}</p></div>
        {(d.error || d.warn) && !going && <p className="a-warn">{d.error ?? d.warn}</p>}
        <dl className="a-kv">
          {run?.ok && <><div><dt>Пришло</dt><dd>{n(d.added ?? 0)}</dd></div><div><dt>Продано у поставщика</dt><dd>{n(d.gone ?? 0)}</dd></div></>}
          {ready && <><div><dt>Доллар</dt><dd>{n(rates.usdUzs)} сум</dd></div><div><dt>Юань</dt><dd>{usdCny.toFixed(2).replace(".", ",")} за доллар</dd></div></>}
          <div><dt>Доставка</dt><dd>{usd(s.delivery)}, {s.days[0]}–{s.days[1]} дней</dd></div>
          {c.won > 0 && <div><dt>Продано за 30 дней</dt><dd>{n(c.won)}</dd></div>}</dl>
        <SyncButton going={going} />
      </section>
    </div></>;
}
