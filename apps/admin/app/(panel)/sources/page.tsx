import { need } from "../../../lib/auth";
import { feed } from "../../../lib/feed";
import { late, sources } from "../../../lib/garage";
import { n, pl, since } from "../../../lib/labels";
import { Live } from "../../ui";
import { Sources } from "./list";

/** Каналы и сайты: сколько машин каждый даёт, жив ли он, включён ли. */
export default async function Page() {
  await need("owner");
  const f = await feed(), list = sources(f), on = list.filter((x) => !x.off), quiet = on.filter((x) => x.n && !x.week);
  return <><Live />
    <header className="a-hero"><h1 className="display">{n(on.length)} {pl(on.length, "источник", "источника", "источников")}</h1></header>
    <p className="a-note dim">Выключенный источник пропадает из каталога, а собирать его не перестаём: включите, и машины вернутся сразу.{quiet.length > 0 && ` ${n(quiet.length)} ${pl(quiet.length, "канал", "канала", "каналов")} за неделю ничего нового не ${pl(quiet.length, "дал", "дали", "дали")}: они внизу списка.`}</p>
    {[["Telegram", f.updated, 7], ["Площадки", f.sites, 10]].map(([l, at, h]) => late(at as string, h as number) && <p key={l} className="a-warn">{l}: последнее обновление {at ? `${since(at as string)} назад` : "неизвестно когда"}. Сбор, похоже, остановился.</p>)}
    <Sources list={list} tg={f.updated} ext={f.sites} /></>;
}
