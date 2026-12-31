import Link from "next/link";
import { notFound } from "next/navigation";
import { need } from "../../../../lib/auth";
import { PHOTO, cars } from "../../../../lib/catalog";
import { FUEL, n, usd, when } from "../../../../lib/labels";
import { saveCar } from "../../../actions";
import { Form } from "../../../ui";

export default async function One({ params }: { params: Promise<{ id: string }> }) {
  const me = await need(), id = Number((await params).id);
  const c = Number.isInteger(id) && id > 0 && id < 2e9 ? (await cars({ id }))[0] : undefined;
  if (!c) notFound();
  const kv: [string, React.ReactNode][] = [["Закупка", usd(c.cost)], ["Заработок", c.p < c.cost ? <b key="e" style={{ color: "var(--acc)" }}>{usd(c.p - c.cost)}, цена ниже закупки</b> : usd(c.p - c.cost)], ["Машина в цене на сайте", usd(c.p)], ["Доставка", usd(c.k.delivery)], ["Пошлина", usd(c.k.duty)], ["НДС", usd(c.k.vat)], ["Утилизационный сбор", usd(c.k.util)], ["Таможенный сбор", usd(c.k.clearanceFee)], ["Под ключ", <b key="b">{usd(c.k.total)}</b>],
    ["Такие в Узбекистане", c.mkt_med ? `${usd(c.mkt_med)}, объявлений: ${c.mkt_n}` : "мало объявлений"]];
  const info: [string, React.ReactNode][] = [["Комплектация", c.tr], ["Регистрация", c.reg], ["Модельный год", c.my], ["Пробег", `${n(c.km)} км`], ["Двигатель", FUEL[c.f] + (c.cc ? `, ${(c.cc / 1000).toFixed(1)} л` : "")], ["Город", c.ct], ["Появилась у нас", when(c.first_seen)], ["Ушла у поставщика", c.gone_at && when(c.gone_at)]];
  return <>
    <div className="a-head"><div><Link href="/cars/" className="sm dim">Машины из Китая</Link><h1>{c.mk} {c.md} {c.y}</h1><span className="sm dim">Номер на сайте {c.id}</span></div>
      <a className="btn ghost sm" href={`https://export.xin.com/detail/${encodeURIComponent(c.src_id)}`} target="_blank" rel="noreferrer">Открыть у Uxin</a></div>
    <div className="a-two"><div className="a-main">
      <section className="panel a-kv">{kv.map(([k, v]) => <div key={k}><span className="k">{k}</span><span className="v tnum">{v}</span></div>)}</section>
      <section className="panel a-kv">{info.filter(([, v]) => v).map(([k, v]) => <div key={k}><span className="k">{k}</span><span className="v">{v}</span></div>)}</section>
      <div className="a-pics">{c.photos.map((p) => <img key={p} src={PHOTO + p} alt="" loading="lazy" referrerPolicy="no-referrer" />)}</div></div>
      <section className="panel"><Form action={saveCar.bind(null, c.id)}>
        <label className="a-ck"><input type="checkbox" name="hidden" defaultChecked={c.hidden} /><span>Скрыть с сайта</span></label>
        <label className="a-ck"><input type="checkbox" name="pinned" defaultChecked={c.pinned} /><span>Закрепить наверху каталога</span></label>
        {me.role === "owner" && <label className="f"><span>Своя цена машины, $</span><input className="inp tnum" name="price" inputMode="numeric" defaultValue={c.price_usd ?? ""} placeholder={String(c.p)} /><span className="hint">Без доставки и таможни. Пусто: считать по наценке.</span></label>}
        <label className="f"><span>Заметка для команды</span><textarea className="inp" name="note" rows={3} defaultValue={c.note ?? ""} /></label></Form></section></div></>;
}
