import qr from "qrcode-generator";
import { redirect } from "next/navigation";
import { current, setup } from "../../lib/auth";
import { leave } from "../actions";
import { Code } from "./form";

export const dynamic = "force-dynamic";
export default async function Page() {
  const me = await current();
  if (!me) redirect("/login/");
  if (me.open) redirect("/");
  const key = await setup(me);
  const uri = key ? `otpauth://totp/${encodeURIComponent(`dot.avto:${me.email}`)}?secret=${key}&issuer=dot.avto` : null;
  let cells: string[] | null = null;
  if (uri) { const q = qr(0, "M"); q.addData(uri); q.make(); cells = Array.from({ length: q.getModuleCount() }, (_, y) => Array.from({ length: q.getModuleCount() }, (_, x) => (q.isDark(y, x) ? "1" : "0")).join("")); }
  return <Code setup={key && uri && cells ? { key, uri, cells } : null} email={me.email} leave={<form action={leave}><button className="link">Выйти из {me.email}</button></form>} />;
}
