import { Glyph } from "@/app/dots";
import { need } from "../../../lib/auth";
import { stats } from "../../../lib/check";
import { day, n, pl } from "../../../lib/labels";
import { Live } from "../../ui";

const KIND: Record<string, string> = { post: "Переслали пост", text: "Написали текстом", photo: "Скриншот", link: "Ссылка", video: "Видео" };
const FAIL: Record<string, string> = { buy: "Не продажа", model: "Не узнали модель", link: "Ссылка на другой сайт", gone: "Пост удалён или машина продана", blank: "На картинке нет объявления", video: "Видео без текста", slow: "Больше 60 за сутки" };
const GOAL = 300; // ориентир на две недели: 300 проверок, каждый пятый вернулся в другой день

/** Пользуются ли проверкой объявлений в боте dot. Ни текстов, ни людей здесь нет, только счёт. */
export default async function Checks() {
  await need("local");
  const s = await stats(), back = s.people ? Math.round((s.back / s.people) * 100) : 0;
  const kv = (t: string, xs: { k: string; n: number }[], names?: Record<string, string>) => xs.length > 0 && <section className="a-box"><h2 className="h2">{t}</h2><dl className="a-kv">{xs.map((x) => <div key={x.k}><dt>{names?.[x.k] ?? x.k}</dt><dd>{n(x.n)}</dd></div>)}</dl></section>;
  return <><Live />
    <header className="a-hero"><h1 className="display">Проверки</h1></header>
    <p className="a-note dim">Человек пересылает боту dot объявление и узнаёт, нормальная ли цена. Ориентир на две недели: {GOAL} проверок и каждый пятый вернулся.</p>
    {s.n ? <>
      <section className="a-box"><dl className="a-kv two">
        <div><dt>Всего проверок</dt><dd>{n(s.n)} <small>из {GOAL}</small></dd></div>
        <div><dt>С ответом о машине</dt><dd>{n(s.ok)} <small>{Math.round((s.ok / s.n) * 100)}%</small></dd></div>
        <div><dt>Людей</dt><dd>{n(s.people)}</dd></div>
        <div><dt>Вернулись в другой день</dt><dd>{n(s.back)} <small>{back}%, нужно 20%</small></dd></div>
      </dl></section>
      <div className="a-checks">{kv("Что присылают", s.kinds, KIND)}
      {kv("Где не смогли ответить", s.fails, FAIL)}
      {kv("О каких машинах спрашивают", s.models)}
      <section className="a-box"><h2 className="h2">По дням</h2><dl className="a-kv">{[...s.days].reverse().map((d) => <div key={d.d}><dt>{day(`${d.d}T12:00:00+05:00`)}</dt><dd>{n(d.n)} <small>{n(d.people)} {pl(d.people, "человек", "человека", "человек")}</small></dd></div>)}</dl></section></div>
    </> : <div className="a-nil"><Glyph name="search" s="xl" /><p className="title">Проверок пока не было</p></div>}</>;
}
