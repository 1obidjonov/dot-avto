import type { MetadataRoute } from "next";
import { SITE, prices, yearsOf } from "@/lib/prices";

export const dynamic = "force-static";
/** Для поиска открыты только цены по моделям; объявления людей и остальной сайт закрыты до запуска. */
export default function sitemap(): MetadataRoute.Sitemap {
  const { models, updated } = prices(), lastModified = new Date(updated);
  const at = (tail: string) => ({ url: `${SITE}/narxi/${tail}`, lastModified, alternates: { languages: { uz: `${SITE}/narxi/${tail}`, ru: `${SITE}/cena/${tail}` } } });
  const tails = ["", ...models.flatMap((m) => [`${m.slug}/`, ...yearsOf(m).map((y) => `${m.slug}/${y}/`)])];
  return tails.flatMap((x) => [at(x), { ...at(x), url: `${SITE}/cena/${x}` }]).concat({ url: `${SITE}/price/`, lastModified, alternates: { languages: {} as never } });
}
