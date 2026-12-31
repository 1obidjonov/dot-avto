import { getLang, translated } from "../i18n";
import { evRange } from "./ev-range.ts";
import { CITY, shortTrim } from "./names.ts";
import type { ICar } from "./types.ts";

export const FUELS = ["ev", "phev", "erev", "hybrid", "petrol", "diesel"] as const;
export const FUEL_L = translated({ ev: "электро", phev: "гибрид с розеткой", erev: "электро с генератором", hybrid: "гибрид", petrol: "бензин", diesel: "дизель" });
export const FUEL_WHY = translated({
  ev: "Ездит только от батареи. Утилизационный сбор меньше, если с выпуска не прошло трёх лет.",
  phev: "Есть и батарея с зарядкой от розетки, и бензиновый мотор. Короткие поездки — на электричестве, дальние — на бензине.",
  erev: "Колёса крутит электромотор, а бензиновый двигатель только заряжает батарею в пути.",
  hybrid: "Бензиновый мотор с небольшой батареей. От розетки не заряжается, на бензине расходует меньше обычной.",
  petrol: "Обычный бензиновый двигатель. Чем старше машина и больше объём, тем дороже растаможка.",
  diesel: "Дизельный двигатель. Чем старше машина и больше объём, тем дороже растаможка.",
});
const BODY = { suv: "внедорожник", sedan: "седан", minivan: "минивэн", hatch: "хэтчбек", wagon: "универсал" } as Record<string, string>;
export const BODY_L = translated(BODY);
const COLOR = { black: "чёрный", white: "белый", silver: "серебристый", grey: "серый", blue: "синий", green: "зелёный", red: "красный", orange: "оранжевый", gold: "золотистый", purple: "фиолетовый", brown: "коричневый", beige: "бежевый" } as Record<string, string>;
export const COLOR_L = translated(COLOR);
/** Как в каталоге машин Узбекистана: цвет и кузов хранятся русским словом, переводятся при показе. */
export const colorRu = (k?: string) => (k ? COLOR[k] : undefined), bodyRu = (k?: string) => (k ? BODY[k] : undefined);
export const AGE_L = translated({ new: "до 1 года", "1to3": "1–3 года", "3to7": "старше 3 лет" });

export { iName } from "./names.ts";
/** Города складов поставщика. */
export const cityOf = (c?: string) => (c ? (getLang() === "uz" ? c : CITY[c] ?? c) : undefined);
export const rangeOf = (c: ICar) => evRange({ brand: c.mk, model: c.md, trim: c.tr, powertrain: c.f });

/** Комплектация для показа; сырая строка остаётся в tr: по ней узнаём запас хода. */
/** Переводчик поставщика иногда подставляет чужую марку («Honda YIN SU» у Trumpchi): такую комплектацию не показываем. */
const ALIEN = /\b(BMW|Honda|Toyota|Audi|Mercedes|Nissan|Ford|Tesla|Volkswagen)\b/i;
export const trimOf = (c: Pick<ICar, "tr" | "mk">) => { const x = c.tr?.match(ALIEN)?.[1]; return x && !c.mk.toLowerCase().includes(x.toLowerCase()) ? undefined : shortTrim(c.tr); };
