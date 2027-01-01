// Системные элементы в интерфейсе запрещены (CLAUDE.md, «Бренд»): списки, окна и подсказки — только свои. Запускается перед сборкой сайта и админки.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const apps = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const BAD = [[/<(select|datalist|details|dialog)[\s>]/, "системный список или окно: возьмите Pick или Sheet"], [/(^|[^.\w])(window\.)?(confirm|alert|prompt)\(/, "системное окно: возьмите Sheet или toast"],
  [/type="(date|time|month|week|datetime-local|color)"/, "системный выбор: нужен свой"], [/<(?:[a-z][a-z0-9]*|Link)\b(?:[^<>{}]|\{[^{}]*\})*\stitle=/, "системная подсказка: пишите data-tip"]];
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
const found = ["web/app", "web/lib", "admin/app"].flatMap((d) => walk(join(apps, d))).flatMap((f) => readFileSync(f, "utf8").split("\n").flatMap((l, i) => BAD.filter(([re]) => re.test(l)).map(([, why]) => `${f.slice(apps.length + 1)}:${i + 1} ${why}`)));
if (found.length) { console.error(found.join("\n")); process.exit(1); }
