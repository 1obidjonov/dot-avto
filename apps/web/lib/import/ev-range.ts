/**
 * Electric range for EVs whose supplier doesn't state it.
 *
 * Official figures per model (manufacturer data / MIIT filings, CLTC cycle unless noted), as the span
 * from the smallest to the largest battery sold in China. A listing that names its version ("520km",
 * "Seal 510") gets that exact figure; otherwise the card shows the model's span.
 *
 * Sources: manufacturers' spec sheets and MIIT filings as reported by cnevpost.com, carnewschina.com
 * (EV database), electrive.com; checked October 2026. Update the table when a model gets a new battery.
 */

type Cycle = "CLTC" | "EPA";
type Entry = { min: number; max: number; cycle?: Cycle };

/** `brand|model` (lower-case) → official range. Several spellings of one model share an entry. */
const TABLE: [keys: string[], min: number, max: number, cycle?: Cycle][] = [
  // BYD
  [["byd|seagull"], 305, 405],
  [["byd|dolphin"], 301, 520],
  [["byd|yuan plus", "byd|yuan plus ev", "byd|atto 3"], 430, 510],
  [["byd|yuan up"], 301, 401],
  [["byd|yuan pro"], 301, 401],
  [["byd|song plus", "byd|song plus ev"], 505, 605],
  [["byd|song l"], 550, 662],
  [["byd|han"], 506, 715],
  [["byd|tang"], 505, 730],
  [["byd|tang l"], 600, 670],
  [["byd|seal"], 510, 700],
  [["byd|seal 06"], 470, 605],
  [["byd|qin plus"], 420, 610],
  [["byd|qin l"], 515, 545],
  [["denza|d9"], 600, 620],
  [["fangchengbao|tai 3"], 501, 620],
  // Tesla (China CLTC; Cybertruck is a US import — EPA)
  [["tesla|model 3"], 445, 713],
  [["tesla|model y"], 545, 821],
  [["tesla|model x"], 569, 664],
  [["tesla|cybertruck"], 515, 547, "EPA"],
  // Xiaomi
  [["xiaomi|su7"], 630, 902],
  [["xiaomi|su7 ultra"], 630, 630],
  [["xiaomi|yu7"], 760, 835],
  // Zeekr
  [["zeekr|001"], 546, 1032],
  [["zeekr|007"], 616, 870],
  [["zeekr|007gt"], 616, 705],
  [["zeekr|7x"], 605, 802],
  [["zeekr|x"], 412, 560],
  // NIO / Onvo
  [["nio|es6"], 430, 625],
  [["nio|ec6"], 440, 615],
  [["nio|es7"], 485, 620],
  [["nio|es8"], 465, 605],
  [["nio|et5"], 560, 710],
  [["nio|et5 touring", "nio|et5t"], 500, 650],
  [["nio|et7"], 550, 1000],
  [["onvo|l60", "ledao|l60"], 555, 730],
  [["onvo|l90"], 570, 605],
  // XPeng
  [["xpeng|p7"], 480, 706],
  [["xpeng|p7+"], 602, 725],
  [["xpeng|g6"], 580, 755],
  [["xpeng|g7"], 602, 702],
  [["xpeng|mona m03", "xpeng|mona"], 515, 620],
  [["xpeng|g3", "xpeng|g3i"], 460, 520],
  [["xpeng|p5"], 460, 600],
  // Li Auto (EVs)
  [["li auto|i6", "li auto|auto i6"], 660, 720],
  [["li auto|i8"], 670, 780],
  // Leapmotor
  [["leapmotor|t03"], 200, 403],
  [["leapmotor|c01"], 600, 717],
  [["leapmotor|c10"], 410, 530],
  [["leapmotor|c16"], 520, 630],
  [["leapmotor|b01"], 430, 670],
  [["leapmotor|b10"], 510, 600],
  // Geely group
  [["geely galaxy|star wish", "geely|star wish", "geely|xingyuan", "geely galaxy|xingyuan"], 310, 410],
  [["geely galaxy|galaxy e5", "geely galaxy|e5"], 440, 530],
  [["geely galaxy|galaxy e8", "geely galaxy|e8"], 550, 665],
  [["geely|panda", "geely galaxy|panda", "geely|panda mini", "geely galaxy|panda mini"], 120, 210],
  [["geely|geometry a"], 410, 600],
  [["smart|#1"], 440, 560],
  [["jiyue|07"], 550, 770],
  // Great Wall
  [["ora|black cat", "ora|r1"], 301, 401],
  [["ora|good cat"], 401, 501],
  [["ora|good cat gt"], 401, 480],
  [["ora|iq"], 360, 401],
  // GAC Aion
  [["aion|y"], 400, 610],
  [["aion|v"], 400, 650],
  [["aion|ut"], 310, 500],
  [["aion|rt"], 520, 650],
  [["aion|i60"], 520, 650],
  [["gac|aion ev", "aion|s"], 410, 610],
  // SAIC / Wuling / Baojun / Roewe / MG
  [["wuling|hongguang miniev", "wuling|miniev"], 120, 215],
  [["wuling|bingo"], 203, 410],
  [["wuling|zhiguang"], 201, 305],
  [["baojun|kiwi ev"], 301, 305],
  [["baojun|yep"], 303, 401],
  [["baojun|yunhai"], 520, 600],
  [["baojun|e100"], 155, 250],
  [["baojun|e200"], 210, 270],
  [["roewe|clever koleiwei", "roewe|clever"], 251, 301],
  [["roewe|rx5", "roewe|erx5"], 320, 425],
  [["mg|mg4 ev", "mg|mg4"], 425, 520],
  // Changan / Deepal
  [["changan|lumin"], 155, 301],
  [["changan|benben e-star"], 210, 301],
  [["changan|benben ev"], 200, 301],
  [["changan|cs15 ev"], 351, 405],
  [["changan|e-pro", "changan|cs15 e-pro"], 401, 401],
  [["changan|qiyuan a07"], 580, 710],
  [["changan|qiyuan q05"], 506, 506],
  [["changan|ruixing em80"], 260, 300],
  [["deepal|s07"], 520, 620],
  [["deepal|s05"], 510, 620],
  [["deepal|l07"], 530, 660],
  [["deepal|sl03"], 515, 705],
  // Chery group
  [["chery|eq1"], 251, 408],
  [["chery|qq ice cream"], 120, 205],
  [["exeed|es"], 550, 905],
  [["kaiyi|october", "kaiyi|shiyue"], 155, 310],
  [["sehol|flower fairy", "sehol|e10x"], 200, 301],
  // Dongfeng
  [["dongfeng|nammi 01"], 330, 430],
  [["dongfeng|nano box", "dongfeng|nammi box"], 201, 351],
  [["dongfeng|miniev"], 170, 215],
  [["dongfeng|yufeng em27"], 240, 270],
  // FAW
  [["hongqi|e-qm5"], 431, 560],
  [["bestune|pony"], 170, 301],
  [["bestune|joyful 03", "bestune|yueyi 03"], 445, 565],
  // BAIC
  [["baic|ec5"], 403, 403],
  [["arcfox|alpha t"], 480, 653],
  [["arcfox|t1"], 320, 425],
  // Huawei HIMA, AITO, HiPhi, IM, JAC, Neta, Firefly, Skyworth, Farizon
  [["luxeed|s7", "harmony intelligent mobility|zhiji s7"], 550, 855],
  [["aito|m5"], 520, 602],
  [["hiphi|x"], 460, 650],
  [["hiphi|y"], 560, 810],
  [["hiphi|z"], 555, 705],
  [["im motors|ls6"], 600, 702],
  [["jac|yiwei 3"], 405, 505],
  [["neta|v"], 301, 401],
  [["neta|s"], 520, 715],
  [["neta|u"], 400, 610],
  [["neta|x"], 401, 501],
  [["firefly|firefly"], 420, 420],
  [["wm motor|motor ex5", "wm motor|ex5"], 403, 605],
  [["zotye|e 200", "zotye|e200"], 210, 301],
  [["skyworth|ev6"], 410, 620],
  [["remote|xingxiang v", "farizon|xingxiang v"], 260, 375],
  // Joint ventures and imports (China CLTC)
  [["volkswagen|id.3"], 430, 527],
  [["volkswagen|id.4", "volkswagen|id.4 crozz", "volkswagen|id.4 x"], 425, 607],
  [["volkswagen|id.6 x", "volkswagen|id.6 crozz"], 460, 617],
  [["toyota|bz3"], 517, 616],
  [["toyota|bz3x"], 430, 610],
  [["toyota|bz5"], 520, 630],
  [["toyota|bz7"], 600, 710],
  [["bmw|i3"], 526, 592],
  [["bmw|ix3"], 490, 550],
  [["mercedes-benz|eqa"], 535, 619],
  [["mercedes-benz|eqe"], 615, 752],
  [["audi|q4 e-tron"], 535, 605],
  [["audi|q2l e-tron"], 265, 325],
  [["audi|q6l e-tron"], 640, 750],
  [["audi|e-tron"], 440, 500],
  [["ford|mustang mach-e"], 492, 619],
  [["buick|velite 6", "buick|veli 6"], 301, 518],
  [["buick|e5"], 545, 620],
];

const INDEX = new Map<string, Entry>(TABLE.flatMap(([keys, min, max, cycle]) => keys.map((k) => [k, { min, max, cycle }] as const)));

/** Share of the rated range people actually get in mixed driving (CLTC is generous, EPA much less so). */
const REAL_SHARE: Record<Cycle, number> = { CLTC: 0.7, EPA: 0.9 };

export type EvRange = {
  /** Exact figure for this version, when known. */
  km?: number;
  min: number;
  max: number;
  cycle: Cycle;
  /** Rough real-world range, same shape. */
  real: { min: number; max: number };
};

const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * Range for an EV: the supplier's figure, else the version named in the trim ("520km", "Seal 510",
 * "G6 580"), else the model's official span. Null for non-EVs and unknown models.
 */
export function evRange(car: { brand: string; model: string; trim?: string | null; powertrain?: string | null; rangeKm?: number | null }): EvRange | null {
  if (car.powertrain !== "ev") return null;
  const entry = INDEX.get(`${car.brand}|${car.model}`.toLowerCase());
  const cycle = entry?.cycle ?? "CLTC";
  const fits = (n: number) => (entry ? n >= entry.min * 0.95 && n <= entry.max * 1.05 : n >= 100 && n <= 1100);

  // The supplier's own figure or an explicit "520km" / "333 km Range" in the trim wins over our table
  // (a version we don't list); a bare leading number ("Seal 510") only if it is one of the model's versions.
  const sane = (n: number) => n >= 100 && n <= 1100;
  let km: number | undefined = car.rangeKm && sane(car.rangeKm) ? car.rangeKm : undefined;
  if (!km && car.trim) {
    const explicit = Number(car.trim.match(/(?<![\d.])(\d{3,4})\s*km\b(?!\s*\/\s*h)/i)?.[1]); // not "205km/h"
    const bare = entry ? Number(car.trim.match(/^(\d{3})(?!\d)(?!\s*(?:kw|kwh|t|nm)\b)/i)?.[1]) : 0;
    if (explicit && sane(explicit)) km = explicit;
    else if (bare && fits(bare)) km = bare;
  }
  if (!km && !entry) return null;
  const min = km ?? entry!.min;
  const max = km ?? entry!.max;
  const share = REAL_SHARE[cycle];
  return { km, min, max, cycle, real: { min: round10(min * share), max: round10(max * share) } };
}
