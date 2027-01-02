import Link from "next/link";
import { n } from "../../lib/labels";
import { asked, waiting } from "../../lib/sold";

/** «На разбор»: отметки покупателей и просьбы владельцев — две вкладки одного раздела. */
export async function Review({ at }: { at: "sold" | "asks" }) {
  const [sold, asks] = await Promise.all([waiting(), asked()]), tab = (k: string, href: string, l: string, c: number) => <Link key={k} className={`chip ${at === k ? "on" : ""}`} href={href} aria-current={at === k ? "page" : undefined}>{l}<span className="c">{n(c)}</span></Link>;
  return <div className="chips scroll a-tabs">{tab("sold", "/sold/", "Уже проданы?", sold)}{tab("asks", "/removals/", "Просьбы убрать", asks)}</div>;
}
