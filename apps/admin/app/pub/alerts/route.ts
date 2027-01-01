import { after } from "next/server";
import { ping, runAlerts } from "../../../lib/alerts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
/** Сборщик зовёт после обновления ленты. Ключ не нужен: лишний вызов ничего не отправит дважды, и чаще раза в две минуты подбор не идёт. */
export async function POST() {
  after(async () => { try { console.log("alerts", JSON.stringify({ ...(await runAlerts()), bot: await ping() })); } catch (e) { console.error("alerts", (e as Error).message); } });
  return Response.json({ ok: true }, { status: 202 });
}
