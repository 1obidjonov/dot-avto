/**
 * Uzbekistan import payments for a passenger car (HS 8703), estimate.
 * Pure — used by the calculator page (client) and the car page (server).
 *
 * Read in the acts themselves on lex.uz, 31.12.2026:
 *  - Duty: PP-3818 of 29.06.2018, annex 1 as amended by PP-58 of 11.02.2026 (lex.uz/docs/3802366), heading 8703.
 *      Petrol and diesel: percent + USD per cm³ by volume and age. Pure electric (8703 80): 0%, new and used alike.
 *      Hybrids (8703 40–70): 15% up to 1 year; older ones are not listed, so the general 8703 rate applies: 30%, no per-cm³ part.
 *      EREV has an engine, so by the text of the act it is a hybrid; switchable in the admin (settings.erevAsEv).
 *  - "Used" = 3 years or more since the date of manufacture (additional note 1 to group 87 of the HS nomenclature).
 *  - Utilization fee: annex to lex.uz/docs/4848953. The electric line is for 8703 80 only; hybrids pay by engine volume.
 *      The exemption for EVs and hybrids up to 20 000 $ was announced on 25.12.2026, no act yet (gazeta.uz/ru/2026/12/25/e-cars-uzb).
 *  - VAT 12% (Tax Code art. 258) on customs value + duty (art. 254).
 *  - Customs value includes delivery to the border (Customs Code art. 304).
 *  - Clearance fee by customs value: CMR №55 of 31.01.2025 (table: gazeta.uz/ru/2025/02/03/customs-duties; the act itself is not readable on lex.uz).
 *  - Origin not confirmed: extra duty of 5–20% (Customs Code art. 300¹, from 28.02.2026). Not included: we assume a certificate of origin.
 *  - BRV = 440 000 UZS (lex.uz/docs/8283680).
 * NOT confirmed by an act: the 7-year limit for cars with an engine. Only importers mention it (EVs are exempt, they say); the owner
 * decided to hide such cars, so it is a filter of the catalogue (years are set in the admin) and is not stated on the site.
 * Euro-4 is the minimum (news of PKM 597, 19.09.2025: spot.uz/ru/2025/09/22/eco-auto): cars with an engine built before 2012 are hidden.
 */

export type Engine = "petrol" | "diesel" | "hybrid" | "phev" | "erev" | "ev";
export type AgeGroup = "new" | "1to3" | "3to7";

export const RATES_AS_OF = "2026-12";
export const MAX_AGE_YEARS = 7;
export const VAT = 0.12;
/** Clearance fee in BRV by customs value, USD. */
export const CLEARANCE: [upTo: number, brv: number][] = [[10_000, 1], [20_000, 1.5], [40_000, 2.5], [60_000, 4], [100_000, 7], [200_000, 10], [500_000, 15], [1_000_000, 20], [Infinity, 25]];
export const clearanceBrv = (value: number) => CLEARANCE.find(([upTo]) => value < upTo)?.[1] ?? 25;

/** Zero duty rate (8703 80): pure EVs, plus EREVs when the admin says customs treat them as EVs. */
export const isDutyFree = (engine: Engine, erevAsEv = false) => engine === "ev" || (engine === "erev" && erevAsEv);

/** Cars with an engine and an electric motor. */
export const HYBRIDS: Engine[] = ["hybrid", "phev", "erev"];

type DutyRow = { upTo: number; pct: number; usdPerCc: number };

/** Hybrids: percent of the customs value only. */
export const HYBRID_DUTY: Record<AgeGroup, DutyRow> = {
  new: { upTo: Infinity, pct: 15, usdPerCc: 0 }, "1to3": { upTo: Infinity, pct: 30, usdPerCc: 0 }, "3to7": { upTo: Infinity, pct: 30, usdPerCc: 0 },
};

const rows = (pct: number, r: [upTo: number, usdPerCc: number][]): DutyRow[] => r.map(([upTo, usdPerCc]) => ({ upTo, pct, usdPerCc }));
/** Combined rate: duty = pct × customs value + usdPerCc × engine cm³. */
export const DUTY: Record<"petrol" | "diesel", Record<AgeGroup, DutyRow[]>> = {
  petrol: {
    new: rows(15, [[1000, 0.4], [1500, 0.6], [1800, 0.8], [3000, 1.0], [Infinity, 1.25]]),
    "1to3": rows(30, [[1000, 1.8], [1500, 2.0], [3000, 2.5], [Infinity, 3.0]]),
    "3to7": rows(40, [[Infinity, 3.0]]),
  },
  diesel: {
    new: rows(15, [[1500, 0.6], [2500, 0.8], [Infinity, 1.25]]),
    "1to3": rows(30, [[1500, 2.0], [2500, 2.5], [Infinity, 3.0]]),
    "3to7": rows(40, [[Infinity, 3.0]]),
  },
};

type UtilRow = { upTo: number; under3: number; over3: number };

/** Utilization fee, in BRV. */
export const UTIL_ICE: UtilRow[] = [
  { upTo: 1000, under3: 30, over3: 90 },
  { upTo: 2000, under3: 120, over3: 210 },
  { upTo: 3000, under3: 180, over3: 330 },
  { upTo: 3500, under3: 180, over3: 390 },
  { upTo: Infinity, under3: 300, over3: 480 },
];
export const UTIL_ELECTRIC = { under3: 120, over3: 210 };
export type CustomsInput = {
  /** Car price, USD (what the buyer pays for the car abroad). */
  priceUsd: number;
  /** Delivery to the Uzbek border/Tashkent, USD — part of the customs value. */
  deliveryUsd: number;
  engine: Engine;
  /** cm³; ignored for pure EVs. */
  engineCc: number;
  age: AgeGroup;
};

export type CustomsResult = {
  customsValue: number;
  dutyAdValorem: number;
  dutySpecific: number;
  duty: number;
  vat: number;
  utilBrv: number;
  util: number;
  feeBrv: number;
  clearanceFee: number;
  payments: number;
  total: number;
  dutyRow: DutyRow | null;
};

export function calcCustoms(i: CustomsInput, rates: { usdUzs: number; brvUzs: number; erevAsEv?: boolean; utilFree?: number }): CustomsResult {
  const brvUsd = rates.brvUzs / rates.usdUzs;
  const free = isDutyFree(i.engine, rates.erevAsEv);
  const cc = i.engine === "ev" ? 0 : Math.max(0, i.engineCc);
  const customsValue = Math.max(0, i.priceUsd) + Math.max(0, i.deliveryUsd);

  const dutyRow = free
    ? null
    : HYBRIDS.includes(i.engine)
      ? HYBRID_DUTY[i.age]
      : DUTY[i.engine === "diesel" ? "diesel" : "petrol"][i.age].find((r) => cc <= r.upTo)!;
  const dutyAdValorem = dutyRow ? (customsValue * dutyRow.pct) / 100 : 0;
  const dutySpecific = dutyRow ? cc * dutyRow.usdPerCc : 0;
  const duty = dutyAdValorem + dutySpecific;

  const vat = (customsValue + duty) * VAT;

  const under3 = i.age !== "3to7";
  // освобождение электромобилей и гибридов до заданной цены машины (настройка админки, 0 — нет)
  const spared = !!rates.utilFree && (i.engine === "ev" || HYBRIDS.includes(i.engine)) && i.priceUsd <= rates.utilFree;
  const utilBrv = spared ? 0 : free
    ? under3
      ? UTIL_ELECTRIC.under3
      : UTIL_ELECTRIC.over3
    : (() => {
        const row = UTIL_ICE.find((r) => cc <= r.upTo)!;
        return under3 ? row.under3 : row.over3;
      })();
  const util = utilBrv * brvUsd;
  const feeBrv = clearanceBrv(customsValue), clearanceFee = feeBrv * brvUsd;

  const payments = duty + vat + util + clearanceFee;
  return {
    customsValue,
    dutyAdValorem,
    dutySpecific,
    duty,
    vat,
    utilBrv,
    util,
    feeBrv,
    clearanceFee,
    payments,
    total: customsValue + payments,
    dutyRow,
  };
}

/** Age group from model year / first registration (YYYY-MM-DD). */
/** "2024-08-22" / "20240822" → a date; typos ("20218-12-29", a date in the future) → null. */
function registrationDate(v: string | null | undefined, now: Date) {
  const m = v?.trim().match(/^((?:19|20)\d{2})-?(\d{2})-?(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) || d > now || d.getFullYear() < 1990 ? null : d;
}

/**
 * Age bracket for customs. A car is as old as the earlier of its model year and its first registration:
 * a 2018 car first registered in 2020 is still 8 years old for the 7-year import limit.
 */
export function ageGroupOf(year: number | null, firstRegistration?: string | null, now = new Date(), max = MAX_AGE_YEARS): AgeGroup | "tooOld" {
  const dates = [registrationDate(firstRegistration, new Date()), year ? new Date(year, 0, 1) : null].filter((d): d is Date => d != null);
  const made = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : now;
  const years = (now.getTime() - made.getTime()) / (365.25 * 86400_000);
  if (years <= 1) return "new";
  if (years <= 3) return "1to3";
  if (years <= max) return "3to7";
  return "tooOld";
}

/**
 * Do we offer this car? Cars with an engine only up to MAX_AGE_YEARS on the expected arrival date.
 * This is our own caution, not a rule found in an act (see the header).
 */
export function isImportable(
  car: { powertrain?: string | null; year?: number | null; specs?: Record<string, string> },
  arrival: Date,
  erevAsEv = false,
  max = MAX_AGE_YEARS,
) {
  if (isDutyFree(engineOf(car.powertrain ?? null), erevAsEv)) return true;
  if (!car.year && !car.specs?.firstRegistration) return true; // unknown age — let a manager decide
  return ageGroupOf(car.year ?? null, car.specs?.firstRegistration, arrival, max) !== "tooOld";
}

export function engineOf(powertrain: string | null): Engine {
  return powertrain === "ev" || powertrain === "phev" || powertrain === "erev" || powertrain === "hybrid" || powertrain === "diesel" ? powertrain : "petrol";
}
