import qr from "qrcode-generator";
import { redirect } from "next/navigation";
import { current, setup } from "../../lib/auth";
import { leave } from "../actions";
import { Brand } from "../brand";
import { Code } from "./form";

export const dynamic = "force-dynamic";
export default async function Page() {
  const me = await current();
  if (!me) redirect("/login/");
  if (me.open) redirect("/");
  const key = await setup(me);
  let svg = "";
  const uri = key && `otpauth://totp/${encodeURIComponent(`dot.avto:${me.email}`)}?secret=${key}&issuer=dot.avto`;
  if (uri) { const q = qr(0, "M"); q.addData(uri); q.make(); svg = q.createSvgTag({ scalable: true, margin: 0 }); }
  return (
    <main className="a-in"><Brand />
      <h1 className="h">{key ? "Подключите приложение с кодами" : "Код из приложения"}</h1>
      {key && <>
        <p className="sm" style={{ margin: 0 }}>Отсканируйте код в Google Authenticator, 1Password или другом таком приложении и введите шесть цифр, которые оно покажет.</p>
        <div className="qr" dangerouslySetInnerHTML={{ __html: svg }} />
        <details className="sm"><summary>Не получается отсканировать</summary><p>На телефоне <a className="link" href={uri!}>откройте приложение по ссылке</a> или введите ключ вручную:</p><p className="key">{key.match(/.{4}/g)!.join(" ")}</p></details></>}
      <Code first={!!key} />
      <form action={leave}><button className="sm dim">Выйти из {me.email}</button></form></main>);
}
