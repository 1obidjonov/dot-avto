// Для тестов: «@/…» — файлы сайта, как в tsconfig; расширение .ts можно не писать.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const web = new URL("../../web/", import.meta.url);
registerHooks({ resolve(s, ctx, next) {
  if (!s.startsWith("@/") && !s.startsWith(".") || ctx.parentURL?.includes("/node_modules/")) return next(s, ctx);
  const u = s.startsWith("@/") ? new URL(s.slice(2), web) : new URL(s, ctx.parentURL);
  const hit = ["", ".ts", ".tsx"].map((e) => new URL(u.href + e)).find((x) => existsSync(fileURLToPath(x)));
  return next(hit ? hit.href : s, ctx);
} });
