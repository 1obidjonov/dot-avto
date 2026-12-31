// Словари марок, моделей, комплектаций и цветов из dust.uz: китайские и машинно переведённые названия → принятые на экспорте.

/** Brand names as they appear on Chinese, Russian and English supplier sites. */
const BRANDS: [canonical: string, aliases: string[]][] = [
  ["BYD", ["比亚迪", "byd"]],
  ["Denza", ["腾势", "denza"]],
  ["Yangwang", ["仰望", "yangwang"]],
  ["Fangchengbao", ["方程豹", "fangchengbao", "fcb"]],
  // "Extreme Krypton" / "Jike" — how machine translation renders 极氪.
  ["Zeekr", ["极氪", "zeekr", "зикр", "jikrypton", "extreme krypton", "jike"]],
  ["Li Auto", ["理想", "li auto", "lixiang", "li xiang", "лисян", "ли авто"]],
  ["Xiaomi", ["小米", "xiaomi", "сяоми"]],
  ["Voyah", ["岚图", "voyah", "воя"]],
  ["Hongqi", ["红旗", "hongqi", "хунцы"]],
  ["Tank", ["坦克", "tank", "танк"]],
  ["Haval", ["哈弗", "haval", "хавал"]],
  ["Geely", ["吉利", "geely", "джили"]],
  ["Geely Galaxy", ["吉利银河", "geely galaxy"]],
  ["Lynk & Co", ["领克", "lynk & co", "lynk&co", "lynk co", "линк"]],
  ["AITO", ["问界", "aito", "seres", "赛力斯"]],
  ["Leapmotor", ["零跑", "leapmotor", "липмотор"]],
  ["NIO", ["蔚来", "nio"]],
  ["Onvo", ["乐道", "onvo"]],
  ["XPeng", ["小鹏", "xpeng", "xiaopeng"]],
  // Oshan and Qiyuan are Changan sub-brands; titles start with them alone ("欧尚 2023款 X5 PLUS").
  ["Changan", ["长安", "欧尚", "启源", "changan", "чанган"]],
  ["Deepal", ["长安深蓝", "深蓝", "deepal"]],
  ["Avatr", ["阿维塔", "avatr"]],
  ["Chery", ["奇瑞", "chery", "чери"]],
  ["Exeed", ["星途", "exeed", "эксид"]],
  ["Jetour", ["捷途", "jetour", "джетур"]],
  ["GAC", ["广汽", "传祺", "gac", "trumpchi"]],
  ["Aion", ["广汽埃安", "埃安", "aion"]],
  ["IM Motors", ["智己", "im motors"]],
  ["Rox", ["极石", "rox"]],
  ["JAC", ["江淮", "jac"]],
  ["BAIC", ["北京汽车", "北汽", "北京", "baic", "beijing"]],
  ["Dongfeng", ["东风", "风神", "dongfeng"]],
  ["Wuling", ["五菱", "wuling"]],
  ["Maxus", ["上汽大通", "saic maxus", "maxus"]],
  ["Neta", ["哪吒", "neta"]],
  ["Great Wall", ["长城", "great wall"]],
  ["Toyota", ["丰田", "toyota", "тойота"]],
  ["Volkswagen", ["一汽-大众", "上汽大众", "大众", "faw-volkswagen", "saic volkswagen", "volkswagen", "vw", "фольксваген"]],
  ["Mercedes-Benz", ["奔驰", "mercedes", "мерседес"]],
  ["BMW", ["宝马", "bmw", "бмв"]],
  ["Audi", ["奥迪", "audi", "ауди"]],
  ["Porsche", ["保时捷", "porsche", "порше"]],
  ["Lexus", ["雷克萨斯", "lexus", "лексус"]],
  ["Ora", ["欧拉", "ora"]],
  ["WEY", ["魏牌", "wey"]],
  ["Jetta", ["捷达", "jetta"]],
  ["Buick", ["别克", "buick", "бьюик"]],
  ["Cadillac", ["凯迪拉克", "cadillac", "кадиллак"]],
  ["Chevrolet", ["雪佛兰", "chevrolet", "шевроле"]],
  ["Ford", ["福特", "ford", "форд"]],
  ["Nissan", ["东风日产", "日产", "nissan", "ниссан"]],
  ["Honda", ["东风本田", "广汽本田", "本田", "honda", "хонда"]],
  ["Mazda", ["马自达", "mazda", "мазда"]],
  ["Hyundai", ["北京现代", "现代", "hyundai", "хендай", "хёндай"]],
  ["Kia", ["起亚", "kia", "киа"]],
  ["Volvo", ["沃尔沃", "volvo", "вольво"]],
  ["Tesla", ["特斯拉", "tesla", "тесла"]],
  ["Land Rover", ["路虎", "land rover", "ленд ровер"]],
  ["MG", ["名爵", "mg"]],
  ["Roewe", ["荣威", "roewe"]],
  ["Arcfox", ["极狐", "arcfox"]],
  ["Citroen", ["雪铁龙", "citroen", "citroën", "ситроен"]],
  ["Haima", ["海马", "haima"]],
  ["Lincoln", ["林肯", "lincoln", "линкольн"]],
  ["Skoda", ["斯柯达", "skoda", "škoda", "шкода"]],
  ["Subaru", ["斯巴鲁", "subaru", "субару"]],
  ["Farizon", ["远程", "farizon", "remote"]],
  ["Luxeed", ["智界", "luxeed"]],
  ["HiPhi", ["高合", "hiphi"]],
  ["Jiyue", ["极越", "jiyue"]],
];

export function canonicalBrand(input: string | undefined): string | undefined {
  if (!input) return undefined;
  const s = input.trim().toLowerCase();
  // Longest alias wins: "广汽埃安" is Aion, not GAC; "长安深蓝" is Deepal; "北京现代" is Hyundai, not BAIC.
  let best: { name: string; len: number } | undefined;
  for (const [name, aliases] of BRANDS) {
    for (const a of aliases) if (s.startsWith(a) && a.length > (best?.len ?? 0)) best = { name, len: a.length };
  }
  return best?.name;
}

/** Chinese model names → the names used on export markets. Longest match wins. */
const MODELS: [canonical: string, aliases: string[]][] = [
  ["Song Plus", ["宋plus", "宋 plus", "song plus"]],
  ["Song L", ["宋l", "song l"]],
  ["Song Pro", ["宋pro", "song pro"]],
  ["Tang", ["唐", "tang"]],
  ["Han", ["汉", "han"]],
  ["Qin Plus", ["秦plus", "qin plus"]],
  ["Qin L", ["秦l", "qin l"]],
  ["Seal", ["海豹", "seal"]],
  ["Sealion 07", ["海狮07", "sealion 07"]],
  ["Dolphin", ["海豚", "dolphin"]],
  ["Seagull", ["海鸥", "seagull"]],
  ["Yuan Plus", ["元plus", "yuan plus", "atto 3"]],
  ["Monjaro", ["星越l", "monjaro", "xingyue l"]],
  ["Atlas", ["博越", "atlas"]],
  ["Galaxy E8", ["银河e8", "galaxy e8"]],
  ["Free", ["free", "梦想家"]],
  ["Velite 6", ["微蓝6", "velite 6"]],
  ["Envision Plus", ["昂科威plus", "昂科威 plus", "envision plus"]],
  ["Envision", ["昂科威", "envision"]],
  ["Sylphy", ["轩逸", "sylphy"]],
  ["Lanshan", ["蓝山", "lanshan"]],
  ["Good Cat", ["好猫", "good cat"]],
  ["VS5", ["捷达vs5", "vs5"]],
  ["VS7", ["捷达vs7", "vs7"]],
  ["Oshan X5 Plus", ["x5 plus"]],
  ["Qiyuan A07", ["a07"]],
  ["Xiangwang S9", ["向往s9"]],
  ["Xiangwang S7", ["向往s7"]],
  ["Shanhai T1", ["山海t1"]],
  ["Shanhai T2", ["山海t2"]],
  ["Shanhai L7", ["山海l7"]],
  ["Shanhai L9", ["山海l9"]],
  ["Leopard 5", ["豹5"]],
  ["Leopard 8", ["豹8"]],
  ["Tai 7", ["钛7"]],
  ["Tai 3", ["钛3"]],
  ["Camry", ["凯美瑞", "camry"]],
  ["Corolla", ["卡罗拉", "corolla"]],
  ["Frontlander", ["锋兰达", "frontlander"]],
  ["Highlander", ["汉兰达", "highlander"]],
  ["RAV4", ["rav4荣放", "荣放", "rav4"]],
  ["Panamera", ["帕纳美拉", "panamera"]],
  ["Cayenne", ["卡宴", "cayenne"]],
  ["Macan", ["macan"]],
  ["Cybertruck", ["赛博越野旅行车", "cybertruck"]],
  ["Hunting", ["悍途"]],
  ["Aion S", ["埃安s", "aion s"]],
  ["Aion Y", ["埃安y", "aion y"]],
  ["Yuan Up", ["元 up", "元up", "yuan up"]],
  ["Destroyer 05", ["驱逐舰05", "destroyer 05"]],
  ["Levin", ["雷凌双擎", "雷凌", "levin"]],
  ["Mondeo", ["蒙迪欧", "mondeo"]],
  ["Zongheng", ["纵横"]],
  ["Panda Mini", ["熊猫mini", "panda mini"]],
  ["Traveller", ["旅行者", "traveller"]],
  ["Talagon", ["揽境", "talagon"]],
  ["Tayron", ["探岳", "tayron"]],
  ["Emgrand", ["帝豪", "emgrand"]],
  ["Passat", ["帕萨特", "passat"]],
  ["Bora", ["宝来", "bora"]],
  ["Dargo", ["大狗", "dargo"]],
  ["Dashing", ["大圣", "dashing"]],
  ["Regal", ["君威", "regal"]],
  ["Eado Plus", ["逸动plus", "eado plus"]],
  ["Eado", ["逸动", "eado"]],
  ["XR-V", ["缤智", "xr-v"]],
  ["Integra", ["型格", "integra"]],
  ["Fulwin T8", ["风云t8", "fulwin t8"]],
  ["Yaris", ["雅力士", "yaris"]],
  ["Teramont X", ["途昂x", "teramont x"]],
  ["Teramont", ["途昂", "teramont"]],
  ["Magotan", ["迈腾", "magotan"]],
  ["Haoyue L", ["豪越l", "haoyue l"]],
  ["Binrui", ["缤瑞", "binrui"]],
  ["Coolray", ["缤越", "coolray"]],
  ["Bingo", ["缤果", "bingo"]],
  ["Accord", ["第十一代雅阁", "雅阁", "accord"]],
  ["Tiggo 5X", ["瑞虎5x", "tiggo 5x"]],
  ["Raptor", ["猛龙", "raptor"]],
  ["Starlight 730", ["星光730"]],
  ["Viloran", ["威然", "viloran"]],
  ["Lamando L", ["凌渡l", "lamando l"]],
  ["Lamando", ["凌渡", "lamando"]],
  ["Golf", ["高尔夫", "golf"]],
  ["Elantra", ["领动", "elantra"]],
  ["Nammi 01", ["纳米01", "nammi 01"]],
  ["Sonata", ["第十代索纳塔", "索纳塔", "sonata"]],
  ["Xingyuan", ["星愿", "xingyuan"]],
  ["T-Roc", ["探歌", "t-roc"]],
  ["Odyssey", ["奥德赛", "odyssey"]],
  ["X-Trail", ["奇骏", "x-trail"]],
  ["Yixuan", ["奕炫", "yixuan"]],
  ["Xingchen", ["星辰", "xingchen"]],
  ["Lavida", ["朗逸", "lavida"]],
  ["Santa Fe", ["santa fe", "胜达"]],
  ["Oshan X5 Plus", ["oushang x5 plus"]],
  ["Oshan X5", ["oushang x5", "欧尚x5"]],
  ["Oshan X7", ["oushang x7", "欧尚x7"]],
  ["Ruixing EM80", ["commercial ruixing em80", "ruixing em80", "睿行em80"]],
];

const MODEL_ALIASES = MODELS.flatMap(([name, aliases]) => aliases.map((a) => [a, name] as const)).sort(
  (a, b) => b[0].length - a[0].length,
);

/** Trim words → short international labels (what dealers in Tashkent use). */
const TRIM_WORDS: [RegExp, string][] = [
  [/旗舰[型版]?/g, "Flagship"],
  [/尊贵[型版]?/g, "Premium"],
  [/豪华[型版]?/g, "Luxury"],
  [/尊享[型版]?/g, "Exclusive"],
  [/智驾[型版]?/g, "Smart Drive"],
  [/智享[型版]?/g, "Smart"],
  [/性能[型版]?/g, "Performance"],
  [/超长续航[型版]?/g, "Ultra Long Range"],
  [/长续航[型版]?/g, "Long Range"],
  [/标准[型版]?/g, "Standard"],
  [/冠军[型版]?/g, "Champion"],
  [/四驱/g, "AWD"],
  [/两驱|后驱/g, "RWD"],
  [/双电机/g, "Dual Motor"],
  [/([A-Za-z]+)版/g, "$1"],
  [/[型版款]/g, ""],
];

export function translateTrim(trim: string | undefined) {
  if (!trim) return undefined;
  let t = trim;
  for (const [re, en] of TRIM_WORDS) t = t.replace(re, ` ${en} `);
  // Drop anything still in Chinese rather than show it to the client.
  t = t.replace(/[\u3400-\u9fff]+/g, " ").replace(/\s+/g, " ");
  t = t.replace(/^[\s,;:–—-]+/, "");
  // "(黑猫)" leaves "( )" behind; "( Standard )" → "(Standard)".
  t = t.replace(/[(（]\s*[)）]/g, " ").replace(/[(（]\s*/g, "(").replace(/\s*[)）]/g, ")").replace(/\s+/g, " ").trim();
  return t || undefined;
}

/** Leading "Model Year" / "Model" / "Year" (+ commas) — what "2024款" becomes in machine translation. */
const stripYearWords = (s: string) => s.replace(/^(?:\s*(?:model\s+year|model|year)\b[\s,]*)+/i, "").trim();

/**
 * A tidy trim: no translation leftovers in front ("Model 310 Comfort" → "310 Comfort",
 * "Year, Second Facelift" → "Second Facelift") and no repeat of the make or model it follows.
 */
export function cleanTrim(trim: string | null | undefined, brand: string, model: string) {
  if (!trim) return null;
  let t = stripYearWords(trim);
  const aliases = [brand.toLowerCase(), ...(BRANDS.find(([n]) => n === brand)?.[1] ?? [])].sort((a, b) => b.length - a.length);
  for (let i = 0; i < 3; i++) {
    const lower = t.toLowerCase();
    const hit = [...aliases, model.toLowerCase()].find((a) => a && (lower === a || lower.startsWith(a + " ") || lower.startsWith(a + ",")));
    if (!hit) break;
    t = stripYearWords(t.slice(hit.length).replace(/^[\s,]+/, ""));
  }
  t = t.replace(/^(?:19|20)\d{2}\b[\s,]*/, "").replace(/^[\s,;:–—-]+/, "").trim();
  return t || null;
}

const COLORS: [key: string, re: RegExp][] = [
  ["black", /黑|black|чёрн|черн/i],
  ["white", /白|white|бел/i],
  ["silver", /银|silver|серебр/i],
  ["grey", /灰|grey|gray|сер/i],
  ["blue", /蓝|blue|син|голуб/i],
  ["green", /绿|green|зел/i],
  ["red", /红|red|красн/i],
  ["orange", /橙|orange|оранж/i],
  ["gold", /金|香槟|gold|champagne|золот/i],
  ["purple", /紫|purple|фиолет/i],
  ["brown", /棕|咖|brown|коричн/i],
  ["beige", /米|beige|беж/i],
];

export function canonicalColor(v: string | undefined) {
  if (!v) return null;
  return COLORS.find(([, re]) => re.test(v))?.[0] ?? null;
}

export function canonicalModel(model: string) {
  const m = model.trim();
  const lower = m.toLowerCase();
  const hit = MODEL_ALIASES.find(([alias]) => lower === alias || (/[\u3400-\u9fff]/.test(alias) && lower.startsWith(alias)));
  return hit ? hit[1] : m;
}

// ── порядок в названиях поставщика ──
/** Марки, которые поставщик пишет по-своему. */
const MK: Record<string, string> = { Avita: "Avatr", LeDao: "Onvo", "Fangcheng Bao": "Fangchengbao", "Skywell Automotive": "Skywell" };
/** Машинный перевод названия модели → как её зовут на рынке. */
const MD: Record<string, string> = {
  "BYD|Summer": "Xia", "BYD|Song Pro DM / Song Pro EV": "Song Pro", "BYD|Song L EV": "Song L", "BYD|Yuan Plus EV": "Yuan Plus", "BYD|Yuan PRO": "Yuan Pro", "BYD|Song MAX": "Song Max",
  "Haval|Great Wall Haval H6L": "H6L", "Haval|Second-generation Dachong": "Dargo", "Haval|Big Dog Plus": "Dargo Plus", "iCAR|Chery iCAR 03": "03", "iCAR|Chery iCAR 03T": "03T", "iCAR|Super V23": "V23",
  "Fangchengbao|Ti-7": "Tai 7", "Voyah|Lantu FREE": "Free", "Voyah|Lantu Zhiyin": "Zhiyin", "Volkswagen|T-Roc TAYRON": "T-Roc", "212|BAIC 212 T01": "T01", "BAIC|Off-Road BJ40": "BJ40", "BAIC|Off-Road BJ90": "BJ90",
  "Bestune|Besturn B70": "B70", "Roewe|Clever Koleiwei": "Clever", "Audi|A5 L": "A5L", "Audi|A6 L": "A6L", "Volvo|S90 Recharge Plug-in Hybrid": "S90 Recharge", "Volvo|XC60 Plug-in Hybrid": "XC60",
  "Porsche|Cayenne Plug-in Hybrid": "Cayenne", "Geely|Xingyue L Smart Hybrid": "Monjaro", "Geely|Bo Yue L": "Boyue L", "Changan|UNI-V Smart Electric iDD": "UNI-V iDD", "Toyota|YARIS L Vios": "Yaris L Vios",
  "Honda|LIFE": "Life", "BMW|4 Series": "4 Series", "Changan|Ruilang PLUS": "Ruilang Plus", "Changan|CS55 PLUS": "CS55 Plus", "Changan|CS75 PLUS": "CS75 Plus", "Changan|X7 PLUS": "X7 Plus",
};
export function tidyName(mk: string, md: string): { mk: string; md: string } {
  const b = MK[mk] ?? mk;
  return { mk: b, md: MD[`${b}|${md}`] ?? md };
}

const HATCH = /^(BYD (Dolphin|Seagull|E2)|Ora .*|Honda (Fit|Life)|Volkswagen (Golf.*|Polo|ID\.3)|Wuling (Bingo.*|Hongguang MINI ?EV)|Baojun (KiWi EV|Yun Duo)|Bestune Pony|Changan (Benben.*|Lumin)|Chery (QQ.*|eQ1)|Firefly.*|Geely Galaxy (Panda|Star Wish)|JAC Yiwei 3|Leapmotor (T03|Lafa 5)|Leding Mango|MINI.*|Mercedes-Benz (A|B)-Class|Nissan Tiida|Roewe Clever|Sehol Flower Fairy|BMW 1 Series|Arcfox (T1|Kaola)|Dongfeng Nano BOX|Audi A3|Toyota Yaris|smart fortwo)$/i;
const WAGON = /Shooting Brake|Touring|Travel Edition Wagon|Citroen C5 X/i;
const SEDAN = /^(Kia Pegas|BMW 4 Series|Bestune B70|Changan (A06|Qiyuan A07|UNI-V.*)|Deepal L07|Mazda EZ-6|Toyota Yaris L Vios|Volkswagen (CC|ID\.7 VIZZION|Lamando)|XPeng (MONA M03|P7\+)|BYD Seal 07.*)$/i;
/** Кузов: у поставщика «седан» — всё, что не внедорожник, поэтому хэтчбеки и универсалы узнаём по модели. */
export function bodyOf(mk: string, md: string, b?: string | null) {
  const n = `${mk} ${md}`;
  return HATCH.test(n) ? "hatch" : WAGON.test(n) ? "wagon" : SEDAN.test(n) ? "sedan" : /Buick GL8|Wuling Hongguang$/i.test(n) ? "minivan" : b ?? undefined;
}

/** Комплектация без того, что и так стоит в характеристиках: двигатель, коробка, запас хода, места, слова «Edition» и «Version». */
export function shortTrim(tr: string | null | undefined): string | undefined {
  if (!tr) return undefined;
  let t = tr.includes("|") ? tr.split("|").filter((x) => /[a-z]/i.test(x) && !/kwh|kw|km|seat|electric|lithium|nmc|lfp|updated|model/i.test(x)).join(" ") : tr;
  t = t.replace(/^.*\bBJ\d0 20\d\d Model\b/, "").replace(/\b20\d\d Model\b/, "").replace(/^BYD Song Plus\b/, "");
  for (const re of [
    /\((?:facelift|bev|phev|erev|china vi|2\.0t automatic|no air conditioning)[^)]*\)/gi, /[–-]?\s*facelift(?:ed)?(?: model)?/gi,
    /\b(?:battery electric vehicle|pure electric|all[- ]electric|fully electric|plug-in hybrid(?: electric vehicle)?|extended[- ]range(?: electric vehicle)?|electric vehicle|bev|phev|erev|gasoline|diesel|petrol)\b/gi,
    /\bwith\b/gi, /\b\d\.\d\s?(?:TD|T|L)\b/gi, /\b(?:automatic|manual)(?: transmission)?(?: DCT| CVT)?\b/gi, /\b(?:DCT|CVT)\b/g, /\b\d{2,4}\s?km(?: range)?\b/gi, /\b\d+(?:\.\d+)?\s?k(?:wh?|WH?)\b/gi, /\b\d{2,3}\s?(?:hp|ps)\b/gi,
    /\b\d(?:[\/–-]\d)?[- ]?seat(?:er|s)?\b/gi, /\bchina (?:vi|v)b?(?: emission standard)?\b/gi, /\bengine code:?\s*\w+/gi, /\bGW4\w+\b/g, /\b(?:edition|version|trim|model|range|styling|package)\b/gi, /\b(?:front|rear)[- ]wheel drive\b/gi, /\b(?:FWD|RWD|2WD)\b/g, /\(\s*\)/g,
  ]) t = t.replace(re, " ");
  t = t.replace(/\b(?:four|all)[- ]wheel drive\b/gi, "AWD").replace(/\s+([,)])/g, "$1").replace(/([,(])\s*(?=[,)])/g, "").replace(/\(\s*\)/g, " ").replace(/^EV\b|\bEV$|\bBattery\b/g, "").replace(/[\s,;:–|-]+$/g, "").replace(/^[\s,;:–|)-]+/, "").replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ").trim();
  const words = t.split(" ");
  return t.length < 2 ? undefined : words.length > 6 ? words.slice(0, 6).join(" ").replace(/[,(]+$/, "") : t;
}

/** Грузовые, пикапы и микроавтобусы: у них другая группа ТН ВЭД и другие ставки, наш расчёт для них неверен. */
export const isCargo = (mk: string, md: string, tr?: string | null) =>
  /^(Great Wall (Cannon|Wingle.*)|Isuzu .*|Iveco .*|Foton (Tuyano|Xiangling.*)|Jinbei .*|Jinhu .*|Maxus (V80|V90)|Jiangling .*|Farizon .*|Dayun Farizon.*|Changan (KuaYue.*|Ruixing.*)|Watsonville .*|Ford (Transit|New Generation Transit|Ranger.*|F-150.*)|Tesla Cybertruck|JAC (Star Rui|Shuailing.*))$/i.test(`${mk} ${md}`)
  || /\b(?:pickup|panel van|cargo|chassis|(?:long|short) bed|double cab|(?:single|dual) rear wheels|bus)\b/i.test(tr ?? "");

/** «MINI MINI», «Mazda Mazda3»: если модель уже начинается с марки, марку не повторяем. */
export const iName = (c: { mk: string; md: string }) => (c.md.startsWith("Range Rover") || c.md.toLowerCase().startsWith(c.mk.toLowerCase()) ? c.md : `${c.mk} ${c.md}`);

/** Города складов по-русски. */
export const CITY: Record<string, string> = { "Xi'an": "Сиань", Zhengzhou: "Чжэнчжоу", Wuhan: "Ухань", Hefei: "Хэфэй", Tianjin: "Тяньцзинь", Jinan: "Цзинань", Beijing: "Пекин", Shanghai: "Шанхай", Guangzhou: "Гуанчжоу", Chengdu: "Чэнду", Chongqing: "Чунцин", Hangzhou: "Ханчжоу", Nanjing: "Нанкин", Shenzhen: "Шэньчжэнь", Suzhou: "Сучжоу", Changsha: "Чанша" };

/** Перевод поставщика иногда склеивает разные модели (海狮 «морской лев» стал Seal). Китайское название точнее, верим ему. */
const BY_ZH: [zh: string, mk: string, md: string][] = [["科沃兹", "Chevrolet", "Cavalier"], ["科鲁泽", "Chevrolet", "Monza"], ["英朗", "Buick", "Excelle GT"], ["昊锐", "Skoda", "Superb"], ["昕动", "Skoda", "Rapid Spaceback"],
  ["领裕", "Ford", "Equator Sport"], ["凯绅", "Kia", "K4 Cachet"], ["凌尚", "Toyota", "Levin GT"]];
export function modelByZh(zh: string | undefined, mk: string, md: string) {
  if (!zh) return md;
  if (zh.includes("海狮")) return md.replace(/^Seal\b/, "Sealion");
  if (mk === "BYD" && zh.trim() === "元") return "Yuan";
  return BY_ZH.find(([z, b]) => b === mk && zh.includes(z))?.[2] ?? md;
}
