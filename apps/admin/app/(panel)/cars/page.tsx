import { need } from "../../../lib/auth";
import { look } from "../../../lib/garage";
import { Live } from "../../ui";
import { Garage } from "./list";

/** Все машины Узбекистана: из каналов, с площадок и поданные у нас. Найти, исправить, убрать или вернуть. */
export default async function Cars({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await need("local");
  const sp = await searchParams, st = { q: (sp.q ?? "").slice(0, 200), v: sp.v ?? "", src: sp.src ?? "", s: sp.s ?? "" }, max = Math.min(600, Math.max(50, Number(sp.n) || 50));
  return <><Live /><Garage st={st} max={max} {...await look({ ...st, n: max })} /></>;
}
