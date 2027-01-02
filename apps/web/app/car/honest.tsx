"use client";
// Честность: предупреждаем о подозрительной цене и давнем объявлении, принимаем отметку «уже продана».
import Link from "next/link";
import { useEffect, useState } from "react";
import { accountsOn } from "@/lib/account";
import { type Car, ODD, STALE, type Market, ageDays, isOwn, isRs, plural } from "@/lib/data";
import { t } from "@/lib/i18n";
import { saySold } from "@/lib/marks";
import { useStore } from "@/lib/store";
import { Glyph } from "../dots";
import { toast } from "../ui";

const KEY = "dotavto.sold";
const mine = (): number[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const keep = (ids: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(ids.slice(-300))); } catch { /* приватный режим */ } };

export function Honest({ c, m }: { c: Car; m: Market }) {
  const [told, setTold] = useState(false), token = useStore().acct?.token;
  useEffect(() => { setTold(mine().includes(c.id)); }, [c.id]);
  const days = Math.floor(ageDays(c.d)), odd = !isRs(c) && m && m.diff <= ODD, old = days > STALE && days < 900, own = isOwn(c.id);
  const say = async (undo = false) => {
    setTold(!undo); keep(undo ? mine().filter((x) => x !== c.id) : [...mine(), c.id]);
    if (!(await saySold(c.id, token, undo))) { setTold(undo); keep(undo ? [...mine(), c.id] : mine().filter((x) => x !== c.id)); toast("Не получилось. Проверьте интернет и попробуйте ещё раз"); return; }
    if (!undo) toast("Спасибо, проверим", { label: "Отменить", run: () => void say(true) });
  };
  const [h, p] = odd ? ["Цена подозрительно низкая", "Почти вдвое дешевле таких же машин. Бывает, это опечатка или только первый взнос, а бывает обман. Не переводите деньги заранее: сначала посмотрите машину и документы."]
    : c.sm ? ["Говорят, что машина уже продана", "Это отметили несколько покупателей. Уточните у продавца, прежде чем ехать."]
      : old ? [t("Объявлению {n} {u}", { n: days, u: plural(days, "день", "дня", "дней") }), "За это время машину могли продать. Уточните у продавца."] : ["", ""];
  return <>
    {h && <div className={`warn-b ${odd ? "odd" : ""}`} role="note"><i /><p><b>{t(h)}</b><span className="sm">{t(p)}</span></p></div>}
    {accountsOn && !own && <button type="button" className="sold-b" aria-pressed={told} disabled={told} onClick={() => void say()}><Glyph name={told ? "check" : "x"} s="xs" />{t(told ? "Вы отметили: продана" : "Уже продана? Сообщите нам")}</button>}
    {accountsOn && !own && <Link href={`/remove/?id=${c.id}`} className="mine-b">{t("Это ваше объявление? Можно убрать")}</Link>}
  </>;
}
