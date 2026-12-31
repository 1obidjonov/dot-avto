import { need } from "../../lib/auth";
import { sql, TEST } from "../../lib/db";
import { ROLE } from "../../lib/labels";
import { leave } from "../actions";
import { Brand } from "../brand";
import { Nav } from "../ui";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // «Обновить машины» работает в фоне после ответа
export default async function Panel({ children }: { children: React.ReactNode }) {
  const me = await need();
  const [{ n }] = await sql`select count(*)::int as n from leads where status = 'new'`;
  const items = [{ href: "/", label: "Обзор" }, { href: "/leads/", label: "Заявки", n }, { href: "/cars/", label: "Машины из Китая" },
    ...(me.role === "owner" ? [{ href: "/price/", label: "Наценка" }, { href: "/settings/", label: "Настройки" }, { href: "/team/", label: "Команда" }, { href: "/log/", label: "Журнал" }] : [])];
  return (
    <div className="adm"><header className="a-top"><Brand />
      <form action={leave} className="a-row"><span className="sm dim">{ROLE[me.role]}</span><button className="btn ghost sm">Выйти</button></form></header>
      <Nav items={items} /><main className="a-main">{TEST && <p className="sm dim">Тестовая версия. Имена и телефоны клиентов здесь не сохраняются.</p>}{children}</main></div>);
}
