// Заглушка API аккаунта dot.avto и входа dot ID — для разработки, пока нет сервера в Узбекистане.
// Делает то же, что описано в docs/api/account.md, но в памяти (перезапуск — всё с нуля) и без настоящего dot:
// /dot/connect спрашивает почту и сразу возвращает код. Служит и образцом правил синхронизации для сервера.
//
//   node scripts/mock-api.mjs                     (порт 8787, PORT= чтобы сменить)
//   NEXT_PUBLIC_API=http://localhost:8787 NEXT_PUBLIC_DOT_ID=http://localhost:8787/dot pnpm dev
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";

const PORT = Number(process.env.PORT || 8787);
const sha = (s) => createHash("sha256").update(String(s)).digest("base64url");
const LIMIT = { fav: 1000, recent: 60, search: 100 };
const SETS = { cur: ["usd", "uzs"], theme: ["system", "light", "dark"] };
const PAGE = 500;

const codes = new Map();    // sha(code) → { email, challenge, exp }
const users = new Map();    // dot_id → { id, email }
const sessions = new Map(); // sha(token) → user id
const items = new Map();    // user id → Map("k:id" → { k, id, v, t, rev })
let rev = 0, uid = 0;

const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "content-type": type, "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
};
const body = (req) => new Promise((ok) => {
  let s = ""; req.on("data", (c) => { s += c; }); req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { ok(null); } });
});
const who = (req) => sessions.get(sha((req.headers.authorization || "").replace(/^Bearer /, ""))) ?? null;

function valid(o) {
  if (!o || typeof o.id !== "string" || !o.id || o.id.length > 64 || !Number.isFinite(o.t)) return false;
  if (o.k === "set") return o.v === null || (SETS[o.id] ?? []).includes(o.v);
  if (!(o.k in LIMIT)) return false;
  return o.v === null || (typeof o.v === "object" && typeof o.v.at === "number" && JSON.stringify(o.v).length <= 4096);
}

function syncOps(u, cursor, ops) {
  const m = items.get(u) ?? new Map();
  items.set(u, m);
  if (!Array.isArray(ops) || ops.length > 200 || !ops.every(valid)) return [400, { error: "bad" }];
  const now = Date.now();
  for (const o of ops) {
    const t = Math.min(o.t, now + 60_000);
    const key = `${o.k}:${o.id}`;
    const ex = m.get(key);
    if (ex && ex.t > t) continue;          // последний побеждает
    if (!ex?.v && o.v && o.k !== "recent" && o.k !== "set" && [...m.values()].filter((x) => x.k === o.k && x.v).length >= LIMIT[o.k]) return [400, { error: "limit" }];
    m.set(key, { k: o.k, id: o.id, v: o.v ?? null, t, rev: ++rev });
  }
  // Просмотренное: держим 60 последних, лишнее удаляем без надгробий — устройства режут так же.
  [...m.values()].filter((x) => x.k === "recent" && x.v).sort((a, b) => b.v.at - a.v.at).slice(LIMIT.recent).forEach((x) => m.delete(`recent:${x.id}`));
  const from = cursor === null ? null : Number(cursor);
  const rows = [...m.values()].filter((x) => (from === null ? x.v !== null : x.rev > from)).sort((a, b) => a.rev - b.rev);
  const page = rows.slice(0, PAGE);
  return [200, {
    cursor: String(page.length ? page[page.length - 1].rev : from ?? rev),
    changes: page.map(({ k, id, v, t }) => ({ k, id, v, t })),
    more: rows.length > PAGE,
    reset: false,
  }];
}

const page = (title, html) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${title}</title><body style="font:16px system-ui;max-width:420px;margin:48px auto;padding:0 16px">${html}`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  if (req.method === "OPTIONS") return send(res, 204, "", "text/plain");

  // ——— dot ID (заглушка) ———
  if (p === "/dot/connect") {
    const q = url.searchParams;
    if (q.get("app") !== "avto" || !/^http:\/\/localhost:\d+\/login\/$/.test(q.get("return") ?? "") || !/^[\w-]{43}$/.test(q.get("challenge") ?? ""))
      return send(res, 400, page("dot ID", "<p>Ссылка неверная.</p>"), "text/html; charset=utf-8");
    const hidden = ["return", "state", "challenge"].map((k) => `<input type="hidden" name="${k}" value="${(q.get(k) ?? "").replace(/"/g, "")}">`).join("");
    return send(res, 200, page("dot ID", `<p><b>dot ID · заглушка</b></p><p>Войти в dot.avto через dot</p>
      <form action="/dot/grant">${hidden}<input name="email" type="email" value="test@example.uz" required style="width:100%;font:inherit;padding:8px">
      <p><button style="font:inherit;padding:8px 16px">Продолжить</button></p></form>`), "text/html; charset=utf-8");
  }
  if (p === "/dot/grant") {
    const q = url.searchParams;
    const code = randomBytes(24).toString("base64url");
    codes.set(sha(code), { email: (q.get("email") ?? "").toLowerCase(), challenge: q.get("challenge"), exp: Date.now() + 120_000 });
    const back = new URL(q.get("return"));
    back.searchParams.set("code", code);
    back.searchParams.set("state", q.get("state") ?? "");
    res.writeHead(302, { location: back.toString() });
    return res.end();
  }

  // ——— API dot.avto ———
  const b = req.method === "POST" ? await body(req) : {};
  if (b === null) return send(res, 400, { error: "bad" });
  if (p === "/v1/auth/dot" && req.method === "POST") {
    const c = codes.get(sha(b.code ?? ""));
    codes.delete(sha(b.code ?? ""));
    if (!c || c.exp < Date.now() || c.challenge !== sha(b.verifier ?? "")) return send(res, 400, { error: "code" });
    const dotId = "dot-" + sha(c.email).slice(0, 10);
    const created = !users.has(dotId);
    if (created) users.set(dotId, { id: String(++uid), email: c.email });
    const user = users.get(dotId);
    const token = randomBytes(32).toString("base64url");
    sessions.set(sha(token), user.id);
    return send(res, 200, { token, user, created });
  }
  // то, что спрашивает у dot ID сервер продукта (админка)
  if (p === "/dot/api/connect" && req.method === "POST") {
    if (b.action !== "redeem") return send(res, 200, { alive: true });
    const c = codes.get(sha(b.code ?? ""));
    codes.delete(sha(b.code ?? ""));
    if (!c || c.exp < Date.now() || c.challenge !== sha(b.verifier ?? "")) return send(res, 400, { error: "code" });
    return send(res, 200, { id: "dot-" + sha(c.email).slice(0, 10), email: c.email, verified: true, sess: "mock" });
  }
  const u = who(req);
  if (p === "/v1/auth/logout" && req.method === "POST") { sessions.delete(sha((req.headers.authorization || "").replace(/^Bearer /, ""))); return send(res, 200, {}); }
  if (!u) return send(res, 401, { error: "auth" });
  if (p === "/v1/sync" && req.method === "POST") return send(res, ...syncOps(u, b.cursor ?? null, b.ops ?? []));
  if (p === "/v1/me" && req.method === "DELETE") {
    items.delete(u);
    for (const [h, id] of sessions) if (id === u) sessions.delete(h);
    for (const [d, x] of users) if (x.id === u) users.delete(d);
    return send(res, 200, {});
  }
  send(res, 404, { error: "bad" });
}).listen(PORT, () => console.log(`dot.avto mock API: http://localhost:${PORT}`));
