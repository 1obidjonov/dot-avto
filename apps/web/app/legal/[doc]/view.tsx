"use client";
// Правила, данные, источники: одна страница с вкладками. Тексты — lib/legal.ts.
import Link from "next/link";
import { t, useLang } from "@/lib/i18n";
import { DOCS, type DocId, LEGAL_DATE, OPERATOR, docOf } from "@/lib/legal";

export function LegalView({ id }: { id: DocId }) {
  const l = useLang(), d = docOf(id, l), [y, m, day] = LEGAL_DATE.split("-");
  return (
    <main className="wrap lgl">
      <nav className="chips scroll" aria-label={t("Документы")}>{DOCS.map(([k, n]) => <Link key={k} href={`/legal/${k}/`} className={`chip ${k === id ? "on" : ""}`} aria-current={k === id ? "page" : undefined}>{t(n)}</Link>)}</nav>
      <div className="page-h"><h1 className="display">{d.title}</h1><p>{d.lead}</p></div>
      {d.parts.map((x) => <section key={x.h}><h2 className="h2">{x.h}</h2><div>
        {x.p?.map((s) => <p key={s}>{s}</p>)}
        {x.li && <ul>{x.li.map((s) => <li key={s}>{s}</li>)}</ul>}</div></section>)}
      <section><h2 className="h2">{t("Как с нами связаться")}</h2><div>
        {OPERATOR ? <p>{OPERATOR.name}, {OPERATOR.address}, <a className="u" href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></p>
          : <p>{t("Сайт работает в тестовом режиме. Название и адрес компании появятся здесь до открытия.")}</p>}
        <Link href="/remove/" className="btn">{t("Убрать объявление")}</Link></div></section>
      <p className="sm dim">{t("Действует с {d}", { d: `${day}.${m}.${y}` })}</p>
    </main>);
}
