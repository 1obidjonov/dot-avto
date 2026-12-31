// Шифрование секретов в базе и коды приложения-аутентификатора (TOTP, RFC 6238).
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sha = (s: string) => createHash("sha256").update(s).digest("base64url");
export const token = () => randomBytes(32).toString("base64url");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function key() {
  const k = process.env.ADMIN_KEY ?? "";
  if (k.length < 32) throw new Error("ADMIN_KEY не задан или короче 32 символов");
  return createHash("sha256").update("dotavto-admin:" + k).digest();
}
export function seal(s: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), d = Buffer.concat([c.update(s, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), d].map((b) => b.toString("base64url")).join(".");
}
export function unseal(s: string) {
  const [iv, tag, d] = s.split(".").map((x) => Buffer.from(x, "base64url")), c = createDecipheriv("aes-256-gcm", key(), iv);
  c.setAuthTag(tag);
  return Buffer.concat([c.update(d), c.final()]).toString("utf8");
}

const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newSecret() {
  let bits = "";
  for (const b of randomBytes(20)) bits += b.toString(2).padStart(8, "0");
  return bits.match(/.{5}/g)!.map((x) => A[parseInt(x, 2)]).join("");
}
export function hotp(secret: string, n: number) {
  const bits = [...secret].map((c) => A.indexOf(c).toString(2).padStart(5, "0")).join("");
  const m = Buffer.alloc(8);
  m.writeBigUInt64BE(BigInt(n));
  const h = createHmac("sha1", Buffer.from(bits.match(/.{8}/g)!.map((x) => parseInt(x, 2)))).update(m).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}
/** Шаг, которому подошёл код (±30 секунд), или null. Шаг не старше уже принятого не подходит. */
export function totpStep(secret: string, code: string, last: number, now = Date.now()) {
  const c = code.replace(/\s/g, ""), s = Math.floor(now / 30_000);
  if (!/^\d{6}$/.test(c)) return null;
  return [s, s - 1, s + 1].find((n) => n > last && same(hotp(secret, n), c)) ?? null;
}
export const newCodes = () => Array.from({ length: 8 }, () => randomBytes(5).toString("hex").replace(/(.{5})/, "$1-"));
export const codeHash = (c: string) => sha("code:" + c.replace(/[\s-]/g, "").toLowerCase());
