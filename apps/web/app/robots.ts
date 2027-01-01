import type { MetadataRoute } from "next";
import { SITE } from "@/lib/prices";

export const dynamic = "force-static";
/** Что закрыто от поиска, помечено на самих страницах (robots в metadata): запрет здесь не дал бы поиску это прочитать. */
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE}/sitemap.xml` }; }
