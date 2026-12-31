import Link from "next/link";
import { need } from "../../lib/auth";
import { cars } from "../../lib/catalog";
import { sql } from "../../lib/db";
import { LEAD, n, usd, when } from "../../lib/labels";
import { load } from "../../lib/settings";
import { syncNow, toggleOpen } from "../actions";
import { Form } from "../ui";

export default async function Home() {
  const me = await need();
  const [{ s, markup, rates, usdCny, fx, ready }, all, [run], leads, [c]] = await Promise.all([
    load(), cars({ live: true }), sql`select * from import_runs order by id desc limit 1`,
    sql`select id, car_title, name, status, created_at from leads order by created_at desc limit 6`,
    sql`select count(*) filter (where status = 'new')::int as fresh, count(*) filter (where status = 'work')::int as work, count(*) filter (where status = 'won' and updated_at > now() - interval '30 days')::int as won from leads`,
  ]);
  const show = all.filter((x) => !x.old && x.photos.length), low = show.filter((x) => x.diff != null && x.diff <= -0.05 && x.diff > -0.45);
  const d = run?.detail ?? {};
  const todo = [!ready && "Нет курса и машин: нажмите «Обновить машины».", !markup && "Не задана наценка: без неё раздел не открыть.", !s.tg && !s.phone && "Не указаны телефон и Telegram: на странице машины будет только форма заявки.", !s.chat && "Не указан чат уведомлений: о новых заявках узнаете только здесь."].filter(Boolean) as string[];
  return <>
    <div className="a-head"><h1>Обзор</h1></div>
    <div className="a-stats">
      <Link href="/leads/" className="panel a-stat"><b>{n(c.fresh)}</b><span>новых заявок</span></Link>
      <Link href="/leads/?s=work" className="panel a-stat"><b>{n(c.work)}</b><span>в работе</span></Link>
      <Link href="/cars/" className="panel a-stat"><b>{n(show.length)}</b><span>машин для сайта</span></Link>
      <Link href="/cars/?low=1" className="panel a-stat"><b>{n(low.length)}</b><span>дешевле нашего рынка</span></Link>
    </div>
    <div className="a-two">
      <section className="panel"><h2 className="h2" style={{ marginBottom: 8 }}>Последние заявки</h2>
        {leads.length ? <div className="a-kv">{leads.map((l) => <div key={l.id}><Link className="link" href={`/leads/${l.id}/`}>{l.name} · {l.car_title ?? "без машины"}</Link><span className="v dim sm">{LEAD[l.status]}, {when(l.created_at)}</span></div>)}</div>
          : <p className="dim">Заявок пока нет.</p>}</section>
      <div className="a-main">
        <section className="panel a-f"><h2 className="h2">Раздел «Из Китая»</h2><p className="sm" style={{ margin: 0 }}>{s.open ? "Открыт: посетители видят машины и цены." : "Закрыт: посетители видят «скоро»."}</p>
          {todo.length > 0 && <ul className="sm" style={{ margin: 0, paddingLeft: 18 }}>{todo.map((x) => <li key={x}>{x}</li>)}</ul>}
          {me.role === "owner" && <Form action={toggleOpen} label={s.open ? "Закрыть раздел" : "Открыть раздел"} cls={s.open ? "ghost" : ""} ask={s.open ? "Скрыть машины с сайта?" : "Показать машины и цены всем посетителям?"} />}</section>
        <section className="panel a-f"><h2 className="h2">Обновление</h2><div className="a-kv">
          <div><span className="k">Последнее</span><span className="v">{run ? (run.finished_at ? `${when(run.finished_at)}${run.ok ? "" : ", ошибка"}` : "идёт сейчас") : "ещё не было"}</span></div>
          {run?.ok && <div><span className="k">Новых и ушедших</span><span className="v">{n(d.added)} и {n(d.gone)}</span></div>}
          {(d.error || d.warn) && <div><span className="k">Причина</span><span className="v">{d.error ?? d.warn}</span></div>}
          {ready && <div><span className="k">Курс</span><span className="v">1 $ = {n(rates.usdUzs)} сум = {usdCny.toFixed(2).replace(".", ",")} ¥{fx && <><br /><span className="sm dim">{s.usdUzs || s.usdCny ? "свой" : `ЦБ, ${when(fx.at)}`}</span></>}</span></div>}
          {me.role === "owner" && markup && <div><span className="k">Наценка</span><span className="v">{markup.default}%{markup.rules.length ? ` и правил: ${markup.rules.length}` : ""}</span></div>}
          <div><span className="k">Доставка</span><span className="v">{usd(s.delivery)}</span></div></div>
          <Form action={syncNow} label="Обновить машины" cls="ghost" /></section>
      </div></div></>;
}
