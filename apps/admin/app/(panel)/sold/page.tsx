import { Glyph } from "@/app/dots";
import { Photo } from "@/app/ui";
import { carName } from "@/lib/data";
import { need } from "../../../lib/auth";
import { SITE, feed } from "../../../lib/feed";
import { n, pl, since } from "../../../lib/labels";
import { NEED, reported } from "../../../lib/sold";
import { Live } from "../../ui";
import { Decide } from "./decide";

// О каких машинах покупатели сказали «уже продана». Двух отметок хватает, чтобы сайт предупредил других, а убирает машину команда.
export default async function Sold() {
  await need();
  const [xs, f] = await Promise.all([reported(), feed()]), list = xs.flatMap((x) => { const c = f.byId.get(x.id); return c ? [{ ...x, c }] : []; });
  return <><Live />
    <header className="a-hero"><h1 className="display">Уже проданы?</h1><p className="dim">Покупатели отметили эти машины. После {NEED} отметок сайт пишет «может быть продана» и опускает машину ниже. Позвоните продавцу и решите.</p></header>
    {list.length ? <section className="a-queue a-sold">{list.map(({ id, n: k, at, c }) => <div key={id}>
      <span className="ph"><Photo src={c.ph[0]} alt="" /></span>
      <a className="w" href={`${SITE}/car/?id=${id}`} target="_blank" rel="noopener"><b>{carName(c)} {c.y}</b><small>{n(k)} {pl(k, "отметка", "отметки", "отметок")}, {since(at)}{c.p ? `, ${n(c.p)} $` : ""}</small></a>
      <Decide id={id} /></div>)}</section>
      : <div className="a-nil"><Glyph name="check" s="xl" /><p className="title">Отметок нет</p></div>}</>;
}
