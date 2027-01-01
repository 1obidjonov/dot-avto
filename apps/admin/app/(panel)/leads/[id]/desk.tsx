"use client";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { Glyph } from "@/app/dots";
import { toast } from "@/app/ui";
import { CONTACT, LEAD1, nick } from "../../../../lib/labels";
import { deleteLead, patchLead } from "../../../actions";
import { Note, Pick, Sure, safe, useSend } from "../../../ui";

type P = { id: number; name: string; phone: string; contact: string; status: string; who: number | null; note: string; hello: string };
const STEPS = ["new", "work", "won", "lost"];
export function Desk({ l, team, owner, children }: { l: P; team: { id: number; email: string }[]; owner: boolean; children: React.ReactNode }) {
  const [now, set] = useOptimistic({ status: l.status, who: l.who }, (a, p: Partial<{ status: string; who: number | null }>) => ({ ...a, ...p }));
  const router = useRouter(), [, start] = useTransition(), [send, busy] = useSend(), tel = l.phone.replace(/[^+\d]/g, ""), q = encodeURIComponent(l.hello);
  const go = (p: Partial<{ status: string; who: number | null }>) => start(async () => { set(p); const r = await safe(patchLead(l.id, p)); toast(r.error ?? r.ok ?? ""); });
  const ways: Record<string, React.ReactNode> = {
    call: <a key="call" className="btn" href={`tel:${tel}`}><Glyph name="phone" s="sm" />Позвонить</a>,
    whatsapp: <a key="whatsapp" className="btn" href={`https://wa.me/${tel.replace("+", "")}?text=${q}`} target="_blank" rel="noreferrer"><Glyph name="chat" s="sm" />WhatsApp</a>,
    telegram: <a key="telegram" className="btn" href={`https://t.me/${tel.startsWith("+") ? tel : `+${tel}`}?text=${q}`} target="_blank" rel="noreferrer"><Glyph name="chat" s="sm" />Telegram</a>,
  };
  const copy = (s: string, ok: string) => navigator.clipboard.writeText(s).then(() => toast(ok), () => toast("Не получилось скопировать"));
  return <section className="ld">
    <div><h1 className="display">{l.name}</h1><button className="ld-tel" onClick={() => copy(l.phone, "Номер скопирован")} data-tip="Скопировать номер">{l.phone}<Glyph name="copy" s="sm" /></button></div>
    {children}
    <div className="ld-w">{ways[l.contact] ?? ways.call}<span>{Object.keys(ways).filter((k) => k !== l.contact).map((k) => <span key={k} className="alt">{ways[k]}</span>)}</span><p className="sm dim">{l.contact === "call" ? "Клиент просил позвонить." : `Клиент просил написать в ${CONTACT[l.contact]}. Приветствие уже подставлено.`}</p></div>
    <div className="ld-s" role="radiogroup" aria-label="Статус">{STEPS.map((s) => <button key={s} role="radio" aria-checked={now.status === s} className={now.status === s ? `on k-${s}` : ""} onClick={() => now.status !== s && go({ status: s })}><i />{LEAD1[s]}</button>)}</div>
    <div className="a-row"><span className="sm dim">Ответственный</span><Pick label="Ответственный" value={String(now.who ?? "")} set={(v) => go({ who: v ? Number(v) : null })} opts={[["", "никто"], ...team.map((u) => [String(u.id), nick(u.email)] as [string, string])]} /></div>
    <Note value={l.note} save={(note) => patchLead(l.id, { note })} ph="О чём договорились, когда перезвонить" />
    {owner && <Sure label="Удалить заявку" yes="Да, удалить имя и телефон навсегда" cls="ghost" busy={busy} onYes={() => send(() => deleteLead(l.id), (r) => { if (r.ok) { router.push("/leads/"); router.refresh(); } })} />}
  </section>;
}
