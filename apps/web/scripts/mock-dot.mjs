// Заглушка входа dot ID для разработки: /dot/connect спрашивает почту и сразу возвращает код, /dot/api/connect отдаёт его серверу.
// Вход, синхронизация и объявления — настоящие, их держит apps/admin (docs/api/account.md).
//
//   node scripts/mock-dot.mjs                     (порт 8787, PORT= чтобы сменить)
//   сайт и админка: NEXT_PUBLIC_DOT_ID=http://localhost:8787/dot, сайт: NEXT_PUBLIC_IMPORT_API=http://localhost:4400
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const PORT = Number(process.env.PORT || 8787);
const sha = (s) => createHash("sha256").update(String(s)).digest("base64url");
const people = new Map();   // почта → { name, nick, photo }; меняются на /dot/
const FACE = readFileSync(new URL("../public/brand/avto-dark.webp", import.meta.url));
const face = (email) => ({ ...people.get(email) });
const codes = new Map();    // sha(code) → { email, challenge, exp }

const send = (res, status, body, type = "application/json") => {
  res.writeHead(status, { "content-type": type, "access-control-allow-origin": "*",
    "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
};
const body = (req) => new Promise((ok) => {
  let s = ""; req.on("data", (c) => { s += c; }); req.on("end", () => { try { ok(JSON.parse(s || "{}")); } catch { ok(null); } });
});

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

  // страница аккаунта: имя, ник и фото
  if (p === "/dot/") {
    const q = url.searchParams, email = (q.get("email") ?? "test@example.uz").toLowerCase();
    if (q.has("name")) people.set(email, { name: q.get("name") || undefined, nick: q.get("nick") || undefined, photo: q.get("photo") ? `http://localhost:${PORT}/dot/api/face/${sha(email).slice(0, 22)}` : undefined });
    const me = face(email);
    return send(res, 200, page("dot ID", `<p><b>dot ID · заглушка</b></p><form>${["email", "name", "nick", "photo"].map((k) => `<p>${k} <input name="${k}" value="${k === "email" ? email : me[k] ?? ""}"></p>`).join("")}<button>Сохранить</button></form>`), "text/html; charset=utf-8");
  }
  if (p.startsWith("/dot/api/face/")) return send(res, 200, FACE, "image/webp");

  // то, что спрашивает у dot ID сервер продукта (админка)
  if (p === "/dot/api/connect" && req.method === "POST") {
    const b = await body(req);
    if (!b) return send(res, 400, { error: "bad" });
    if (b.action !== "redeem") {
      const email = Buffer.from(String(b.sess ?? "").replace(/^mock\./, ""), "base64url").toString();
      return send(res, 200, { alive: true, id: "dot-" + sha(email).slice(0, 10), email: email || undefined, ...face(email) });
    }
    const c = codes.get(sha(b.code ?? ""));
    codes.delete(sha(b.code ?? ""));
    if (!c || c.exp < Date.now() || c.challenge !== sha(b.verifier ?? "")) return send(res, 400, { error: "code" });
    return send(res, 200, { id: "dot-" + sha(c.email).slice(0, 10), email: c.email, verified: true, sess: "mock." + Buffer.from(c.email).toString("base64url"), ...face(c.email) });
  }
  send(res, 404, { error: "bad" });
}).listen(PORT, () => console.log(`dot ID (заглушка): http://localhost:${PORT}`));
