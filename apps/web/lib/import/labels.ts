import { translated } from "../i18n";
import { evRange } from "./ev-range.ts";
import type { ICar } from "./types.ts";

export const FUELS = ["ev", "phev", "erev", "hybrid", "petrol", "diesel"] as const;
export const FUEL_L = translated({ ev: "электро", phev: "гибрид с розеткой", erev: "электро с генератором", hybrid: "гибрид", petrol: "бензин", diesel: "дизель" });
export const FUEL_WHY = translated({
  ev: "Ездит только от батареи. Пошлины при ввозе нет, и возраст машины не ограничен.",
  phev: "Есть и батарея с зарядкой от розетки, и бензиновый мотор. Короткие поездки — на электричестве, дальние — на бензине.",
  erev: "Колёса крутит электромотор, а бензиновый двигатель только заряжает батарею в пути.",
  hybrid: "Бензиновый мотор с небольшой батареей. От розетки не заряжается, на бензине расходует меньше обычной.",
  petrol: "Обычный бензиновый двигатель. Старше трёх лет растаможка заметно дороже.",
  diesel: "Дизельный двигатель. Пошлина как у бензиновых машин.",
});
export const BODY_L = translated({ suv: "внедорожник", sedan: "седан", minivan: "минивэн" });
export const COLOR_L = translated({ black: "чёрный", white: "белый", silver: "серебристый", grey: "серый", blue: "синий", green: "зелёный", red: "красный", orange: "оранжевый", gold: "золотистый", purple: "фиолетовый", brown: "коричневый", beige: "бежевый" });
export const AGE_L = translated({ new: "до 1 года", "1to3": "1–3 года", "3to7": "старше 3 лет" });

export const iName = (c: Pick<ICar, "mk" | "md">) => `${c.mk} ${c.md}`;
export const rangeOf = (c: ICar) => evRange({ brand: c.mk, model: c.md, trim: c.tr, powertrain: c.f });

/** Куда уходят заявки. Пусто — кнопка копирует номер машины. */
export const TG = process.env.NEXT_PUBLIC_IMPORT_TG ?? "";
