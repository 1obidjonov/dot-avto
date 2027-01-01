"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { AdIn } from "@/lib/ad";
import { DotLoader } from "../dots";
import { Sell } from "./form";

// Подать объявление: /sell/. Исправить своё: /sell/?id=123. Вернулись после входа: /sell/?go=1 — публикуем сразу. С оценки: /sell/?mk=&md=&y=&km=&p=.
function Sell_() {
  const q = useSearchParams(), id = Number(q.get("id")) || undefined;
  const [pre] = useState<Partial<AdIn> | undefined>(() => (!id && q.get("md") ? { mk: q.get("mk") ?? "", md: q.get("md")!, y: Number(q.get("y")) || null, km: q.has("km") ? Number(q.get("km")) : null, tr: q.get("tr") === "automatic" || q.get("tr") === "manual" ? (q.get("tr") as AdIn["tr"]) : "", price: Number(q.get("p")) || null, cur: "usd" } : undefined));
  return <Sell key={id ?? 0} id={id} go={q.has("go")} pre={pre} />;
}
export default function SellPage() {
  return <Suspense fallback={<main className="wrap"><div className="wait-c"><DotLoader /></div></main>}><Sell_ /></Suspense>;
}
