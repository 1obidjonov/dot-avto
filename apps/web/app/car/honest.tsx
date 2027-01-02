"use client";
// Честность: предупреждаем о подозрительной цене и давнем объявлении, принимаем отметку «уже продана».
import Link from "next/link";
import { useEffect, useState } from "react";
import { accountsOn } from "@/lib/account";
import { type Car, dayOf, fmt, ODD, STALE, type Market, ageDays, isOwn, isRs, plural } from "@/lib/data";
import { t } from "@/lib/i18n";
import { saySold } from "@/lib/marks";
import { useStore } from "@/lib/store";
import { Glyph } from "../dots";
import { toast } from "../ui";

const KEY = "dotavto.sold";
const mine = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const keep = (ids: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids.slice(-300))); } catch { /* приватный режим */ } };

/** Возраст по-человечески: дни, потом месяцы, потом годы. */
const age = (d: number) => { const y = Math.floor(d / 365), m = Math.floor(d / 30); return y ? { n: y, u: plural(y, "год", "года", "лет") } : m > 2 ? { n: m, u: plural(m, "месяц", "месяца", "месяцев") } : { n: d, u: plural(d, "день", "дня", "дней") }; };
export function Honest({ c, m, usual }: { c: Car; m: Market; /** обычный пробег такой же машины */ usual: number | null }) {
  const [told, setTold] = useState(false), token = useStore().acct?.token;
  useEffect(() => { setTold(mine().includes(c.id)); }, [c.id]);
  const days = Math.floor(ageDays(c.old ? c.fd : c.d)), odd = !isRs(c) && m && m.diff <= ODD, old = !!c.old || days > STALE && days < 900, own = isOwn(c.id);
  const few = !!c.km && !!usual && !!c.y && new Date().getFullYear() - c.y >= 4 && c.km > 100 && c.km < usual * 0.25;
  const say = async (undo = false) => {
    setTold(!undo); keep(undo ? mine().filter((x) => x !== c.id) : [...mine(), c.id]);
    if (!(await saySold(c.id, token, undo))) { setTold(undo); keep(undo ? [...mine(), c.id] : mine().filter((x) => x !== c.id)); toast("Не получилось. Проверьте интернет и попробуйте ещё раз"); return; }
    if (!undo) toast("Спасибо, проверим", { label: "Отменить", run: () => void say(true) });
  };
  const [h, p] = odd ? ["Цена подозрительно низкая", "Почти вдвое дешевле таких же машин. Бывает, это опечатка или только первый взнос, а бывает обман. Не переводите деньги заранее: сначала посмотрите машину и документы."]
    : c.kw && c.km ? ["Пробег не сходится", t("В другом объявлении этой машины, {d}, написано {a} км, а здесь {b} км. Спросите, почему.", { d: dayOf(new Date(c.kw[0] * 6e4)), a: fmt(c.kw[1]), b: fmt(c.km) })]
    : few ? ["Для своих лет пробег маленький", t("У таких же машин {y} года обычно около {n} км. Проверьте по документам и на диагностике.", { y: c.y!, n: fmt(Math.round(usual! / 1000) * 1000) })]
    : c.sm ? ["Говорят, что машина уже продана", "Это отметили несколько покупателей. Уточните у продавца, прежде чем ехать."]
      : old ? [t("Объявлению {n} {u}", age(days)), "За это время машину могли продать. Уточните у продавца."] : ["", ""];
  return <>
    {h && <div className={`warn-b ${odd ? "odd" : ""}`} role="note"><i /><p><b>{t(h)}</b><span className="sm">{t(p)}</span></p></div>}
    {accountsOn && !own && <button type="button" className="sold-b" aria-pressed={told} disabled={told} onClick={() => void say()}><Glyph name={told ? "check" : "x"} s="xs" />{t(told ? "Вы отметили: продана" : "Уже продана? Сообщите нам")}</button>}
    {accountsOn && !own && <Link href={`/remove/?id=${c.id}`} className="mine-b">{t("Это ваше объявление? Можно убрать")}</Link>}
  </>;
}
