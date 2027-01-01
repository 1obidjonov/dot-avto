// Подборки иномарок. В Узбекистане продают в основном Chevrolet и Daewoo местной сборки — остальное интереснее смотреть отдельно.
// Подборка — это набор марок в фильтре: открыл, а дальше можно выключить любую марку или добавить свою.
import type { Car } from "./data";

export type Col = { key: string; title: string; sub: string; mk?: string[]; xmk?: string[] };

/** Местные и старые советские марки — всё, что не «иномарка» в здешнем смысле. */
const LOCAL = ["Chevrolet", "Daewoo", "Ravon", "Lada", "ГАЗ", "ЗиЛ", "КамАЗ", "ЗАЗ", "УАЗ", "Москвич"];

export const COLS: Col[] = [
  { key: "ino", title: "Иномарки", sub: "всё, кроме Chevrolet, Daewoo и Lada", xmk: LOCAL },
  { key: "jp", title: "Японские", sub: "Toyota, Lexus, Honda, Nissan и другие",
    mk: ["Toyota", "Lexus", "Honda", "Nissan", "Infiniti", "Mazda", "Mitsubishi", "Subaru", "Suzuki", "Isuzu", "Daihatsu", "Acura"] },
  { key: "cn", title: "Китайские", sub: "BYD, Chery, Jetour, Haval и другие",
    mk: ["BYD", "Chery", "Jetour", "Haval", "Leapmotor", "GAC", "Changan", "Dongfeng", "Li Auto", "Bestune", "JAC", "Zeekr", "Voyah", "Hongqi",
      "Deepal", "Geely", "Venucia", "Xpeng", "Exeed", "MG", "Wuling", "Neta", "Kaiyi", "Hengchi", "Great Wall", "Tank", "Omoda", "Jaecoo",
      "Avatr", "Aito", "Nio", "FAW", "Lynk & Co", "Haima", "Lifan", "Foton", "BAIC", "Seres", "Soueast", "Zotye", "Changhe", "Livan", "Forthing", "Jetta",
      "Denza", "BAW", "Shineray", "SWM", "Hafei", "Roewe", "Rox", "Xiaomi", "Arcfox", "Weltmeister", "Maextro", "Ambertruck", "Polestar", "iCar", "Rising Auto", "Landian"] },
  { key: "kr", title: "Корейские", sub: "Kia, Hyundai, Genesis, SsangYong", mk: ["Kia", "Hyundai", "Genesis", "SsangYong", "KGM", "Asia Motors"] },
  { key: "us", title: "Американские", sub: "Tesla, Ford, Jeep, Cadillac и другие",
    mk: ["Tesla", "Ford", "Jeep", "Dodge", "Chrysler", "Cadillac", "Lincoln", "Buick", "GMC", "RAM", "Hummer", "Lucid", "Rivian"] },
  { key: "de", title: "Немецкие", sub: "Mercedes-Benz, BMW, Volkswagen, Audi", mk: ["Mercedes-Benz", "BMW", "Audi", "Volkswagen", "Porsche", "Opel", "Smart"] },
];

export const colTest = (c: Col) => {
  const inc = c.mk && new Set(c.mk), exc = c.xmk && new Set(c.xmk);
  return (x: Car) => (!inc || inc.has(x.mk)) && (!exc || !exc.has(x.mk));
};

/** Фильтр подборки: только марки, которые сейчас есть в продаже, — короче адрес и понятнее список. */
export const colFilter = (c: Col, items: Car[]) => {
  const have = new Set(items.map((x) => x.mk));
  return c.mk ? { mk: c.mk.filter((m) => have.has(m)).join(","), xmk: "", md: "" } : { mk: "", xmk: (c.xmk ?? []).filter((m) => have.has(m)).join(","), md: "" };
};

/** Какая подборка выбрана в фильтре (если марки совпадают с ней точно). */
export const colOf = (mk: string, xmk: string, items: Car[]) =>
  COLS.find((c) => { const f = colFilter(c, items); return f.mk === mk && f.xmk === xmk && (mk || xmk); });
