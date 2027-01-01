"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DotLoader } from "../dots";
import { Sell } from "./form";

// Подать объявление: /sell/. Исправить своё: /sell/?id=123. Вернулись после входа: /sell/?go=1 — публикуем сразу.
function Sell_() {
  const q = useSearchParams(), id = Number(q.get("id")) || undefined;
  return <Sell key={id ?? 0} id={id} go={q.has("go")} />;
}
export default function SellPage() {
  return <Suspense fallback={<main className="wrap"><div className="wait-c"><DotLoader /></div></main>}><Sell_ /></Suspense>;
}
