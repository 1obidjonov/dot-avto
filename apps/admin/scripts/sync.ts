// npm run sync — загрузить машины Uxin и курсы. Таймер на сервере запускает раз в 6 часов.
import { sql } from "../lib/db.ts";
import { runSync } from "../lib/sync.ts";

const r = await runSync(console.log).catch((e) => { console.error(e.message); process.exitCode = 1; return undefined; });
if (r === null) console.log("загрузка уже идёт");
else if (r) console.log(JSON.stringify(r));
await sql.end();
