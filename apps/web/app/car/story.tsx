"use client";
// История машины: сколько висит и за сколько такие уходят, как продавец менял цену, продавали ли её раньше.
import { type Car, dayOf, fmt, isRs, plural } from "@/lib/data";
import { t } from "@/lib/i18n";
import { Reveal } from "../field";

const day = (m: number) => dayOf(new Date(m * 60_000));
const days = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;

export function Story({ c, dn, days: on, sell }: { c: Car; dn?: number; days: number; sell?: [days: number, n: number] }) {
  const hs = isRs(c) ? [] : c.hs ?? [], [usual, sold] = sell ?? [0, 0];
  if (!usual && !hs.length && !c.bf) return null;
  const say = usual && on > usual * 1.5 ? t("Висит дольше обычного: есть повод поторговаться.") : usual && usual <= 14 && on <= usual / 2 ? t("Такие уходят быстро: если понравилась, не тяните.")
    : dn ? t("Продавец уже снижал цену: торг возможен.") : "";
  return (
    <Reveal><section>
      <div className="sec-h"><div className="sec-t"><h2 className="h2">{t("История машины")}</h2>{say && <span className="sm dim">{say}</span>}</div></div>
      <div className="panel story">
        <div className="mk-facts">
          <div><span className="sm dim">{t("В продаже")}</span><b className="tnum">{on >= 1 ? days(on) : t("первый день")}</b></div>
          {usual > 0 && <div><span className="sm dim">{t("Обычно такие уходят за")}</span><b className="tnum">{days(usual)}</b></div>}
          {!!dn && <div><span className="sm dim">{t("Подешевела на")}</span><b className="tnum acc">{fmt(dn)} $</b></div>}
        </div>
        {(hs.length > 1 || c.bf) && <ol className="steps">
          {c.bf && <li className="old"><i /><span><b>{t("Эту машину уже продавали")}</b><span className="xs dim">{[day(c.bf[0]), c.bf[2] ? `${fmt(c.bf[2])} ${t("км")}` : ""].filter(Boolean).join(", ")}</span></span>{c.bf[1] && <span className="p tnum">{fmt(c.bf[1])} $</span>}</li>}
          {hs.map(([at, p], i) => { const d = i ? p - hs[i - 1][1] : 0; return (
            <li key={at} className={i === hs.length - 1 ? "now" : ""}><i /><span>{day(at)}</span>{d !== 0 && <span className={`d mono ${d < 0 ? "acc" : "dim"}`}>{d < 0 ? "−" : "+"}{fmt(Math.abs(d))} $</span>}<span className="p tnum">{fmt(p)} $</span></li>); })}
        </ol>}
        {usual > 0 && <p className="xs dim st-n">{t("Срок посчитан по {n} проданным {md} в Telegram-каналах.", { n: fmt(sold), md: c.md })}</p>}
      </div>
    </section></Reveal>);
}
