import { need } from "../../../lib/auth";
import { n } from "../../../lib/labels";
import { load } from "../../../lib/settings";
import { saveSettings } from "../../actions";
import { Form } from "../../ui";

export default async function Settings() {
  await need("owner");
  const { s, fx } = await load();
  const f = (name: string, label: string, v: string | number, hint?: string, ph?: string) => <label className="f"><span>{label}</span><input className="inp" name={name} defaultValue={v || (name === "delivery" ? 0 : "")} placeholder={ph} />{hint && <span className="hint">{hint}</span>}</label>;
  return <>
    <div className="a-head"><h1>Настройки</h1></div>
    <Form action={saveSettings} className="a-main">
      <section className="panel a-f"><h2 className="h2">Доставка</h2>{f("delivery", "До Ташкента, $", s.delivery)}
        <div className="a-days">{f("d1", "Дней от", s.days[0])}{f("d2", "до", s.days[1])}<span className="hint">По этому сроку считаем возраст машины на таможне.</span></div></section>
      <section className="panel a-f"><h2 className="h2">Таможня</h2>{f("brv", "БРВ, сум", s.brv)}
        {f("utilFree", "Без утильсбора: электромобили и гибриды до, $", s.utilFree, "Пусто, пока отмена не вступила в силу. В декабре 2026 объявили предел 20 000 $.")}
        <label className="a-ck"><input type="checkbox" name="erevAsEv" defaultChecked={s.erevAsEv} /><span>Считать электро с генератором электромобилем<br /><span className="hint">Пошлина 0% вместо 15–30%. По тексту закона это гибрид, включайте, только если таможня подтвердила.</span></span></label></section>
      <section className="panel a-f"><h2 className="h2">Курс</h2>
        {f("usdUzs", "Сум за доллар", s.usdUzs, `Пусто: курс ЦБ${fx ? `, сейчас ${n(fx.usdUzs)}` : ""}.`)}{f("usdCny", "Юаней за доллар", s.usdCny, `Пусто: по ЦБ${fx ? `, сейчас ${fx.usdCny.toFixed(2).replace(".", ",")}` : ""}.`)}</section>
      <section className="panel a-f"><h2 className="h2">Связь</h2>
        {f("phone", "Телефон на сайте", s.phone, undefined, "+998 90 123 45 67")}{f("tg", "Telegram на сайте", s.tg, undefined, "dotavto")}
        {f("chat", "Чат для уведомлений о заявках", s.chat, "Номер группы в Telegram, куда добавлен бот. Имя и телефон клиента туда не отправляем.", "-1001234567890")}</section>
    </Form></>;
}
