"use client";
// Машины из Китая: тот же каталог, что и у машин Узбекистана. Все цены — под ключ в Ташкенте.
import { useImport } from "@/lib/import/feed";
import { Catalog } from "../catalog";
import { Soon } from "./parts";

export default function Import() {
  const feed = useImport();
  return feed === null ? <Soon /> : <Catalog feed={feed?.cat} imp />;
}
