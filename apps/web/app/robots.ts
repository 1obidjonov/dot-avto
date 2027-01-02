import type { MetadataRoute } from "next";
import { SITE } from "@/lib/prices";

/** Сборщики для обучения моделей и копий сайта: им закрыто всё (ещё раз — в vercel.json). */
const BOTS = ["GPTBot", "ClaudeBot", "CCBot", "Bytespider", "Amazonbot", "PerplexityBot", "meta-externalagent", "Google-Extended", "Applebot-Extended", "Diffbot", "SemrushBot", "AhrefsBot", "MJ12bot", "PetalBot"];
export const dynamic = "force-static";
/** Что закрыто от поиска, помечено на самих страницах (robots в metadata): запрет здесь не дал бы поиску это прочитать. */
export default function robots(): MetadataRoute.Robots { return { rules: [{ userAgent: "*", allow: "/" }, { userAgent: BOTS, disallow: "/" }], sitemap: `${SITE}/sitemap.xml` }; }
