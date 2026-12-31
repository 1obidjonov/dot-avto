/**
 * Uzbekistan import payments for a passenger car (HS 8703), estimate.
 * Pure — used by the calculator page (client) and the car page (server).
 *
 * Rates as of October 2026. Sources:
 *  - Duty schedule (percent + USD per cm³, summed — combined rate):
 *      autostrada.uz/rastamozhka-uzbekistan, calk.uz, buxgalter.uz (text209443)
 *  - Small-engine relief (PP-193) expired 01.01.2026: kun.uz 2026-01-06
 *  - Pure EV (8703 80): 0% duty and excise — kun.uz 2026-09-14; utilization fee 120 BRV (≤3 y) / 210 BRV —
 *      CMR №52 of 31.01.2025, in force 01.05.2025: norma.uz, buxgalter.uz text206020
 *  - Hybrids (HEV and plug-in PHEV — any car with an ICE + electric motor) are NOT duty-free:
 *      new hybrids 15% (decree of 15.04.2022, down from 30%): spot.uz 2022-04-18; older ones pay the
 *      regular ICE schedule. The "duty-free until 2030" of PP-443 (19.12.2022) covers production
 *      components only, not finished cars: kun.uz 2022-12-20, lex.uz/docs/6316585
 *  - EREV (series hybrid) is disputed: some brokers declare it as an EV (8703 80), others as a hybrid.
 *      Default here: hybrid with duty; switchable in the admin (settings.erevAsEv).
 *      Utilization fee for series hybrids: 120 / 210 BRV (as EV).
 *  - Utilization fee for ICE cars by volume/age: autostrada.uz
 *  - VAT 12% on (customs value + duty), clearance fee 2.5 BRV: tezmotors.uz
 *  - BRV = 440 000 UZS from 01.09.2026 (UP-115, 23.06.2026): spot.uz 2026-06-23
 * Update these tables when the law changes; BRV and delivery live in admin settings.
 */

export type Engine = "petrol" | "diesel" | "hybrid" | "phev" | "erev" | "ev";
export type AgeGroup = "new" | "1to3" | "3to7";

export const RATES_AS_OF = "2026-10";
export const MAX_AGE_YEARS = 7;
export const VAT = 0.12;
export const CLEARANCE_FEE_BRV = 2.5;

/** Duty-free (and exempt from the 7-year age limit): pure EVs, plus EREVs when the admin says customs treat them as EVs. */
export const isDutyFree = (engine: Engine, erevAsEv = false) => engine === "ev" || (engine === "erev" && erevAsEv);

/** Cars with an engine and an electric motor. */
export const HYBRIDS: Engine[] = ["hybrid", "phev", "erev"];

/** New hybrids (≤1 year): 15% of the customs value, no per-cm³ charge. */
export const HYBRID_NEW: DutyRow = { upTo: Infinity, pct: 15, usdPerCc: 0 };

type DutyRow = { upTo: number; pct: number; usdPerCc: number };

/** Combined rate: duty = pct × customs value + usdPerCc × engine cm³. */
export const DUTY: Record<AgeGroup, DutyRow[]> = {
  new: [
    { upTo: 1000, pct: 15, usdPerCc: 0.4 },
    { upTo: 1500, pct: 15, usdPerCc: 0.6 },
    { upTo: 1800, pct: 15, usdPerCc: 0.8 },
    { upTo: Infinity, pct: 15, usdPerCc: 1.0 },
  ],
  "1to3": [
    { upTo: 1000, pct: 30, usdPerCc: 1.8 },
    { upTo: 1500, pct: 30, usdPerCc: 2.0 },
    { upTo: 3000, pct: 30, usdPerCc: 2.5 },
    { upTo: Infinity, pct: 30, usdPerCc: 3.0 },
  ],
  "3to7": [{ upTo: Infinity, pct: 40, usdPerCc: 3.0 }],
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
/** Utilization fee table used per engine type (EREV follows the EV rate as a series hybrid). */
const usesElectricUtil = (engine: Engine) => engine === "ev" || engine === "erev";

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
    : HYBRIDS.includes(i.engine) && i.age === "new"
      ? HYBRID_NEW
      : DUTY[i.age].find((r) => cc <= r.upTo)!;
  const dutyAdValorem = dutyRow ? (customsValue * dutyRow.pct) / 100 : 0;
  const dutySpecific = dutyRow ? cc * dutyRow.usdPerCc : 0;
  const duty = dutyAdValorem + dutySpecific;

  const vat = (customsValue + duty) * VAT;

  const under3 = i.age !== "3to7";
  // освобождение электромобилей и гибридов до заданной цены машины (настройка админки, 0 — нет)
  const spared = !!rates.utilFree && (i.engine === "ev" || HYBRIDS.includes(i.engine)) && i.priceUsd <= rates.utilFree;
  const utilBrv = spared ? 0 : usesElectricUtil(i.engine)
    ? under3
      ? UTIL_ELECTRIC.under3
      : UTIL_ELECTRIC.over3
    : (() => {
        const row = UTIL_ICE.find((r) => cc <= r.upTo)!;
        return under3 ? row.under3 : row.over3;
      })();
  const util = utilBrv * brvUsd;
  const clearanceFee = CLEARANCE_FEE_BRV * brvUsd;

  const payments = duty + vat + util + clearanceFee;
  return {
    customsValue,
    dutyAdValorem,
    dutySpecific,
    duty,
    vat,
    utilBrv,
    util,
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
export function ageGroupOf(year: number | null, firstRegistration?: string | null, now = new Date()): AgeGroup | "tooOld" {
  const dates = [registrationDate(firstRegistration, new Date()), year ? new Date(year, 0, 1) : null].filter((d): d is Date => d != null);
  const made = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : now;
  const years = (now.getTime() - made.getTime()) / (365.25 * 86400_000);
  if (years <= 1) return "new";
  if (years <= 3) return "1to3";
  if (years <= MAX_AGE_YEARS) return "3to7";
  return "tooOld";
}

/**
 * Can this car legally be imported? Combustion and hybrid cars must be no
 * older than MAX_AGE_YEARS when they reach the border (we check at the
 * expected arrival date, not today). Only duty-free electric cars have no age limit;
 * hybrids have an engine, so the limit applies to them too.
 */
export function isImportable(
  car: { powertrain?: string | null; year?: number | null; specs?: Record<string, string> },
  arrival: Date,
  erevAsEv = false,
) {
  if (isDutyFree(engineOf(car.powertrain ?? null), erevAsEv)) return true;
  if (!car.year && !car.specs?.firstRegistration) return true; // unknown age — let a manager decide
  return ageGroupOf(car.year ?? null, car.specs?.firstRegistration, arrival) !== "tooOld";
}

export function engineOf(powertrain: string | null): Engine {
  return powertrain === "ev" || powertrain === "phev" || powertrain === "erev" || powertrain === "hybrid" || powertrain === "diesel" ? powertrain : "petrol";
}
