// npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { carPrice, parseMarkup, ruleFor } from "../lib/markup.ts";
import { bodyOf, canonicalModel, cleanTrim, iName, modelByZh, shortTrim, tidyName } from "../../web/lib/import/names.ts";
import { evRange } from "../../web/lib/import/ev-range.ts";
import { type Rates, banOf, canImport, turnkey } from "../../web/lib/import/types.ts";

import { clearanceBrv } from "../../web/lib/import/customs.ts";
import { extId, extUrl, isExt } from "../../web/lib/ext.ts";
import { parse, parsePhotos, parseRound, postOk } from "../lib/contact.ts";
import { kind } from "../lib/ads.ts";
import { opOk } from "../lib/mine.ts";
import { check, recheck, tidy } from "../../web/lib/ad.ts";
import { answer, history } from "../lib/answer.ts";
import { type Car, marketIndex } from "../../web/lib/data.ts";
import { worth } from "../../web/lib/worth.ts";
import { hotp, newSecret, seal, totpStep, unseal } from "../lib/crypto.ts";

const R: Rates = { usdUzs: 11838.92, brvUzs: 440_000, delivery: 2100, days: [30, 45] };
const now = new Date("2026-10-26");

test("контрольный расчёт: Chevrolet Cruze 2022, 1.0; таможенный сбор 1 БРВ до 10 000 $", () => {
  const k = turnkey({ f: "petrol", y: 2022, cc: 1000, p: 3500 }, R, now);
  assert.deepEqual([k.duty, k.vat, k.util, k.clearanceFee, k.total], [5240, 1301, 3345, 37, 15523]);
});
test("электромобиль без пошлины, итог равен сумме строк", () => {
  const k = turnkey({ f: "ev", y: 2025, reg: "2025-03-01", p: 15000 }, R, now);
  assert.equal(k.duty, 0);
  assert.equal(k.utilBrv, 120);
  assert.equal(k.total, k.car + k.delivery + k.duty + k.vat + k.util + k.clearanceFee);
});
test("ставки по ПП-3818: гибриды, большие моторы, дизель", () => {
  const d = (f: "petrol" | "diesel" | "phev" | "erev", cc: number, reg: string, r = R) => { const k = turnkey({ f, cc, y: 0, reg, p: 17900 }, r, now); return [k.dutyRow?.pct, k.dutyRow?.usdPerCc, k.duty]; };
  assert.deepEqual(d("phev", 1500, "2026-06-01"), [15, 0, 3000]);
  assert.deepEqual(d("phev", 1500, "2024-10-01"), [30, 0, 6000]);
  assert.deepEqual(d("erev", 1500, "2021-06-01"), [30, 0, 6000]);
  assert.deepEqual(d("erev", 1500, "2021-06-01", { ...R, erevAsEv: true }), [undefined, undefined, 0]);
  assert.deepEqual(d("petrol", 3500, "2026-06-01"), [15, 1.25, 7375]);
  assert.deepEqual(d("petrol", 2000, "2026-06-01"), [15, 1, 5000]);
  assert.deepEqual(d("diesel", 2000, "2026-06-01"), [15, 0.8, 4600]);
  assert.deepEqual(d("diesel", 3000, "2024-10-01"), [30, 3, 15000]);
});
test("таможенный сбор растёт со стоимостью", () => {
  assert.deepEqual([9_999, 10_000, 25_000, 40_000, 99_999, 2_000_000].map(clearanceBrv), [1, 1.5, 2.5, 4, 7, 25]);
});
test("старше 7 лет предлагаем только электромобили", () => {
  assert.equal(canImport({ f: "petrol", y: 2018 }, R, now), false);
  assert.equal(canImport({ f: "phev", y: 2018 }, R, now), false);
  assert.equal(canImport({ f: "ev", y: 2016 }, R, now), true);
});
test("возраст — по дате регистрации, а более ранний модельный год его увеличивает", () => {
  const ev = { f: "ev" as const, y: 2023, p: 15000, reg: "2023-12-20" };
  assert.equal(turnkey(ev, R, now).utilBrv, 120);
  assert.equal(turnkey({ ...ev, my: 2022 }, R, now).utilBrv, 210);
  assert.equal(canImport({ f: "petrol", y: 2020, reg: "2020-06-01" }, R, now), true);
  assert.equal(canImport({ f: "petrol", y: 2020, reg: "2020-06-01", my: 2019 }, R, now), false);
});
test("наценка: процент, правила, ошибки", () => {
  assert.equal(carPrice(10_000, { brand: "BYD", fuel: "ev" }, parseMarkup("15")), 11_500);
  const m = parseMarkup('{"default":15,"rules":[{"fuel":"ev","pct":10},{"brand":"BYD","pct":5}]}');
  assert.equal(carPrice(10_000, { brand: "BYD", fuel: "ev" }, m), 10_500);
  assert.equal(carPrice(10_000, { brand: "NIO", fuel: "ev" }, m), 11_000);
  assert.equal(carPrice(10_000, { brand: "NIO", fuel: "petrol" }, m), 11_500);
  assert.throws(() => parseMarkup(""));
  assert.throws(() => parseMarkup("-3"));
});
test("названия и запас хода", () => {
  assert.equal(canonicalModel("Song PLUS"), "Song Plus");
  assert.equal(cleanTrim("Model 310 Comfort", "BYD", "Dolphin"), "310 Comfort");
  assert.equal(evRange({ brand: "BYD", model: "Seal", trim: "700 Premium", powertrain: "ev" })?.km, 700);
});
test("утильсбор: освобождение электро и гибридов до заданной цены", () => {
  const ev = { f: "ev", y: 2025, reg: "2025-03-01", p: 15000 } as const;
  assert.equal(turnkey(ev, { ...R, utilFree: 20000 }, now).util, 0);
  assert.notEqual(turnkey({ ...ev, p: 20001 }, { ...R, utilFree: 20000 }, now).util, 0);
  assert.notEqual(turnkey({ f: "petrol", y: 2025, cc: 1500, p: 9000 }, { ...R, utilFree: 20000 }, now).util, 0);
});
test("коды приложения: образец из RFC 6238, повтор не проходит, секрет шифруется", () => {
  process.env.ADMIN_KEY = "x".repeat(40);
  const k = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // «12345678901234567890»
  assert.equal(hotp(k, 1), "287082");
  assert.equal(totpStep(k, "287 082", 0, 59_000), 1);
  assert.equal(totpStep(k, "287082", 1, 59_000), null);
  assert.equal(totpStep(k, "287082", 0, 300_000), null);
  assert.equal(unseal(seal(k)), k);
  assert.match(newSecret(), /^[A-Z2-7]{32}$/);
});
test("что скрываем: возраст, Евро-4, не легковые", () => {
  assert.equal(banOf({ f: "petrol", y: 2018 }, R, now), "age");
  assert.equal(banOf({ f: "petrol", y: 2018 }, { ...R, maxAge: 10 }, now), null);
  assert.equal(banOf({ f: "petrol", y: 2010 }, { ...R, maxAge: 30 }, now), "euro");
  assert.equal(banOf({ f: "ev", y: 2010 }, R, now), null);
  assert.equal(banOf({ f: "petrol", y: 2025, mk: "Great Wall", md: "Wingle 7" }, R, now), "cargo");
});
test("названия: без повторов и чужих имён, кузов по модели", () => {
  assert.deepEqual(tidyName("Avita", "11"), { mk: "Avatr", md: "11" });
  assert.equal(iName({ mk: "MINI", md: "MINI" }), "MINI");
  assert.equal(modelByZh("海狮07", "BYD", "Seal 07 DM-i"), "Sealion 07 DM-i");
  assert.equal(modelByZh("海豹07", "BYD", "Seal 07 DM-i"), "Seal 07 DM-i");
  assert.equal(modelByZh("科沃兹", "Chevrolet", "Cruze"), "Cavalier");
  assert.equal(bodyOf("BYD", "Dolphin", "sedan"), "hatch");
  assert.equal(shortTrim("Off-Road Beijing Off-Road BAIC Off-Road BJ40 2023 Model Champion")?.includes("BJ40"), false);
});
test("для машины работает самое точное правило", () => {
  const m = parseMarkup('{"default":15,"rules":[{"brand":"BYD","pct":5},{"fuel":"ev","pct":10}]}');
  assert.equal(ruleFor(1, { brand: "BYD", fuel: "ev" }, m)?.pct, 5);
  assert.equal(ruleFor(1, { brand: "NIO", fuel: "petrol" }, m), undefined);
});
test("контакты продавца из поста Telegram", () => {
  const post = (t: string) => `<div class="tgme_widget_message_text js-message_text" dir="auto">${t}</div>`;
  assert.deepEqual(parse(post("#Gentra сотилади<br/>9,000$<br/>☎️ Тел: +998 90 000-00-01 Азиз<br/>🔔 Каналга обуна: @kanal_admin"), "kanal"),
    { state: "ok", phones: [{ n: "+998900000001", note: "Азиз" }], tg: undefined });
  assert.deepEqual(parse(post("(90)000-00-01 (91)000-00-02"), "kanal")?.phones.map((x) => x.n), ["+998900000001", "+998910000002"]);
  assert.equal(parse(post("нархи 30,700$<br/>📧 @some_seller"), "kanal")?.tg, "some_seller");
  assert.equal(parse(post("@one_user<br/>@two_user"), "kanal")?.state, "none"); // подпись канала
  assert.equal(parse(post("Тел: +998900000001<br/>СОТИЛДИ ✅"), "kanal")?.state, "sold");
  assert.equal(parse(post("6,300$ баракасига утиб берамиз<br/>+998900000001"), "kanal")?.state, "ok");
  assert.equal(parse('<div class="tgme_widget_message_error" dir="auto">Post not found</div>', "kanal")?.state, "gone");
  assert.equal(parse("<html></html>", "kanal"), null);
  assert.ok(postOk("mashina_bozor/123") && !postOk("evil.com/1") && !postOk("a/../b/1") && !postOk("kanal/1?x"));
});
test("свежие фото: снимки поста по порядку, обложка видео — только если снимков нет", () => {
  const a = (k: string, u: string) => `<a class="tgme_widget_message_${k} x" style="width:1px;background-image:url('${u}')"></a>`;
  assert.deepEqual(parsePhotos(a("video_thumb", "v.jpg") + a("photo_wrap", "1.jpg") + a("photo_wrap", "2.jpg") + a("photo_wrap", "1.jpg")), ["1.jpg", "2.jpg"]);
  assert.deepEqual(parsePhotos(a("video_thumb", "v.jpg")), ["v.jpg"]);
  assert.deepEqual(parsePhotos("<div>Post not found</div>"), []);
});
test("круглое видео: файл и обложка", () => {
  const html = `<i class="tgme_widget_message_roundvideo_thumb" style="background-image:url('t.jpg')"></i><video class="tgme_widget_message_roundvideo js-x" src="https://cdn4.telesco.pe/file/a.mp4?token=x&amp;y=1" width="1">`;
  assert.deepEqual(parseRound(html), { src: "https://cdn4.telesco.pe/file/a.mp4?token=x&y=1", th: "t.jpg" });
  assert.equal(parseRound('<video class="tgme_widget_message_video" src="https://x/a.mp4">'), null);
});
test("площадки: ссылка на объявление и номер машины у нас переводятся туда и обратно", () => {
  const id = extId("смотри https://www.olx.uz/d/obyavlenie/damaz-2020-sotiladi-ID3XL5b.html?reason=x")!;
  assert.equal(id, 158_571_349);
  assert.equal(extUrl(id), "https://www.olx.uz/d/obyavlenie/ID3XL5b.html");
  assert.equal(extId(extUrl(id)!), id);
  assert.equal(extId("https://a-bozor.uz/ru/auto/chevrolet-cobalt-2757995"), 802_757_995);
  assert.equal(extId("https://a-bozor.uz/auto/x-2757995"), 802_757_995);
  assert.equal(extId("https://avtoelon.uz/a/show/7828769"), null);
  assert.ok(isExt(id) && !isExt(14_000) && !isExt(1_000_000_001));
});

const AD = { mk: "Chevrolet", md: "Gentra", y: 2020, km: 85000, price: 11800, cur: "usd", f: "gas_petrol", tr: "automatic", e: 1.5, rg: "Ташкент", name: "Али", phone: "+998 90 123 45 67", ph: ["a".repeat(22)] };
test("объявление: чужие поля и значения отбрасываем, телефон и Telegram приводим к виду", () => {
  const a = tidy({ ...AD, tg: "https://t.me/avto_uz", status: "live", cl: "<b>", pos: 9, tx: "раз\n\n\n\nдва\u202e" });
  assert.deepEqual([a.phone, a.tg, a.cl, a.pos, a.tx, "status" in a], ["+998901234567", "avto_uz", "", null, "раз\n\nдва", false]);
  assert.deepEqual(check(a), []);
});
test("объявление: чего не хватает и где ошибка в цене", () => {
  assert.deepEqual(check(tidy({})).map(([k]) => k), ["car", "y", "km", "ph", "price", "f", "tr", "rg", "name", "phone"]);
  assert.equal(check(tidy({ ...AD, cur: "uzs" }))[0][1], "Слишком мало для цены в сумах");
  assert.equal(check(tidy({ ...AD, price: 140_000_000 }))[0][1], "Слишком много для цены в долларах");
  assert.equal(tidy({ ...AD, f: "electric" }).e, null);
  assert.equal(tidy({ ...AD, mk: "BYD", pos: 3 }).pos, null);
});
test("объявление: цену и телефон меняем без проверки, фото и текст — с проверкой", () => {
  const a = tidy(AD), b = (p: object) => recheck(a, tidy({ ...AD, ...p }));
  assert.deepEqual([b({ price: 11000, km: 86000, phone: "+998901112233" }), b({ ph: [] }), b({ tx: "новое" }), b({ ph: ["b".repeat(22)] })], [false, false, true, true]);
});
test("фото: верим началу файла, а не названию", () => {
  assert.equal(kind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(kind(new TextEncoder().encode("RIFF1234WEBPVP8 ")), "image/webp");
  assert.equal(kind(new TextEncoder().encode("<svg onload=1>")), null);
});
test("синхронизация: принимаем только известные записи", () => {
  assert.deepEqual([{ k: "fav", id: "1", v: { at: 1 }, t: 1 }, { k: "fav", id: "1", v: {}, t: 1 }, { k: "set", id: "cur", v: "eur", t: 1 }, { k: "set", id: "cur", v: "uzs", t: 1 }, { k: "x", id: "1", v: null, t: 1 }].map(opOk), [true, false, false, true, false]);
});

const ago = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const car = (p: Partial<Car>): Car => ({ id: 1, src: "a", t: "", mk: "Chevrolet", md: "Gentra", y: 2022, km: 60_000, p: 10_500, f: null, tr: "manual", e: null, rg: null, ct: null, ph: [], d: ago(1), n: 1, ...p });
const park = Array.from({ length: 30 }, (_, i) => car({ id: 100 + i, p: 10_000 + i * 50, km: 40_000 + i * 2000 }));
const flat = (r: ReturnType<typeof answer>) => ({ ...r, letter: { ...r.letter, text: r.letter.text.replace(/\u00a0/g, " ") } });
const ask = (c: Car, more = {}) => flat(answer("ru", "https://s", { c, rate: 12_000, m: marketIndex(park)(c), w: worth(park, { mk: c.mk, md: c.md, y: c.y!, km: c.km }), ...more }));
test("проверка объявления: цена в рынке, дорого, подозрительно дёшево, первый взнос", () => {
  const say = (p: Partial<Car>, more = {}) => ask(car(p), more);
  assert.deepEqual([10_700, 13_000, 9_000, 5_000].map((p) => say({ p }).verdict), ["mid", "high", "low", "odd"]);
  assert.match(say({ p: 5_000 }).letter.text, /Не отправляйте предоплату/);
  assert.match(say({ p: 13_000 }).letter.text, /Дороже рынка на \d+%: обычно просят 10 \d00 \$/u);
  const part = flat(answer("ru", "https://s", { c: car({ p: 3_000, x: { rs: 1, pay: [24, 300, "$"] } }), rate: 12_000, m: null, w: null, usual: 10_700 }));
  assert.equal(part.verdict, "part");
  assert.match(part.letter.text, /это первый взнос[\s\S]*Осталось 24 мес\. по 300 \$\.[\s\S]*около 10 200 \$[\s\S]*обычно стоит 10 700/u);
});
test("проверка объявления: чужой текст не ломает разметку, ссылки ведут на наш сайт", () => {
  const { letter } = answer("uz", "https://s", { c: car({ mk: "", md: "", t: "<b>&", p: null, y: null }), rate: 0, m: null, w: null });
  assert.ok(letter.text.includes("&lt;b&gt;&amp;") && !/[А-Яа-я]/.test(letter.text), letter.text);
  assert.ok(letter.rows.flat().every((b) => b.url.startsWith("https://s/") && b.url.includes("l=uz")));
});
test("проверка объявления: где ещё висит и как менялась цена", () => {
  const twin = car({ src: "a", d: ago(1), fd: ago(20), also: [{ src: "b", url: "", p: 10_200, d: ago(3) }, { src: "c", url: "", p: 11_000, d: ago(20) }] });
  const h = history(car({ id: 0, src: "a" }), twin);
  assert.deepEqual([h.others, h.less?.src, h.was, h.days], [2, "b", null, 20]);
  const old = history(car({}), car({ also: [{ src: "b", url: "", p: 10_200, d: ago(40) }, { src: "c", url: "", p: 11_000, d: ago(50) }] }));
  assert.deepEqual([old.less, old.was], [undefined, 11_000]);
});
import { fixed, marked } from "../../web/lib/marks.ts";
import { dayKeys, tidy as tidyHits } from "../lib/hits.ts";

const auto = (x: Partial<Car>): Car => ({ id: 1, src: "kanal", t: "", mk: "Chevrolet", md: "Cobalt", y: 2009, km: 100, p: 1550, f: null, tr: null, e: null, rg: null, ct: null, ph: [], d: "2027-01-01T10:00:00Z", n: 1, ...x });
test("правка команды живёт, пока продавец не поменял объявление", () => {
  const was = { y: 2009, p: 1550 }, now = { y: 2004, p: 1050 };
  assert.deepEqual([fixed(auto({}), was, now).y, fixed(auto({}), was, now).p], [2004, 1050]);
  assert.equal(fixed(auto({ p: 1560 }), was, now).p, 1050); // пересчёт по курсу — та же цена
  assert.deepEqual([fixed(auto({ p: 1900 }), was, now).p, fixed(auto({ p: 1900 }), was, now).y], [1900, 2004]);
  const part = fixed(auto({ x: { rs: 1 }, rs: 1, hd: ["p", "y"] }), { rs: 1, y: 2009 }, { rs: 0, y: 2004 });
  assert.deepEqual([part.rs, part.x?.rs, part.hd], [undefined, undefined, ["p"]]);
});
test("с сайта уходят: скрытые, проданные до нового поста, выключенный источник, забытые по настройке", () => {
  const xs = [auto({}), auto({ id: 2, d: "2027-01-02T10:00:00Z" }), auto({ id: 3, src: "olx.uz", old: 1, dead: 1 }), auto({ id: 5, src: "olx.uz", old: 1 }), auto({ id: 4, src: "other" })], at = Date.parse("2027-01-01T12:00:00Z");
  const ids = (m: object) => marked(xs, { gone: [], maybe: [], ...m }).items.map((c) => c.id);
  assert.deepEqual(ids({}), [1, 2, 3, 5, 4]);
  assert.deepEqual(ids({ gone: [[1, at], [2, at]] }), [2, 3, 5, 4]);
  assert.deepEqual(ids({ gone: [[2, 9e15]] }), [1, 3, 5, 4]);
  assert.deepEqual(ids({ off: ["other"], old: 1 }), [1, 2, 5]);
  assert.equal(marked(xs, { gone: [], maybe: [], fix: [[1, { y: 2009 }, { y: 2004 }]] }).items[0].y, 2004);
});
test("посещения: принимаем только известное, дни — по Ташкенту", () => {
  assert.deepEqual(tidyHits('[["day"],["car",12],["car"],["call",-7],["x"],["p:cars"],5]'), [["day", null], ["car", 12], ["call", -7], ["p:cars", null]]);
  assert.deepEqual(tidyHits("{"), []);
  assert.deepEqual(dayKeys(2, Date.parse("2027-01-02T20:30:00Z")), ["2027-01-02", "2027-01-03"]);
});
import { type SitesFile, dress } from "../../web/lib/ext.ts";
test("забыто только то, что висит в разы дольше срока своей модели; без срока не убираем", () => {
  const at = (days: number) => new Date(Date.now() - days * 864e5).toISOString(), olx = (id: number, md: string, days: number) => auto({ id: 100_000_000 + id, src: "olx.uz", md, fd: at(days) });
  const xs = [olx(1, "Gentra", 80), olx(2, "Gentra", 120), olx(3, "Gentra", 500), olx(4, "K5", 120), olx(5, "K5", 500), olx(6, "Rare", 120), olx(7, "Rare", 1000)];
  const f = { also: {}, body: {}, life: { "Chevrolet|Gentra": [84, 90, 420], "Chevrolet|K5": [93, 180, 930] } } as unknown as SitesFile;
  assert.deepEqual(dress(xs, f).items.map((c) => [c.old ?? 0, c.dead ?? 0]), [[0, 0], [1, 0], [1, 1], [0, 0], [1, 0], [1, 0], [1, 0]]);
  assert.ok(!dress([olx(8, "Gentra", 900)], { also: {}, body: {} } as unknown as SitesFile).items[0].dead);
});
