"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useActionState } from "react";

export type Res = { ok?: string; error?: string };

/** Форма с ответом сервера под кнопкой. ask — переспросить перед отправкой. */
export function Form({ action, children, label = "Сохранить", cls = "", ask, className = "a-f" }: { action: (p: Res, f: FormData) => Promise<Res>; children?: React.ReactNode; label?: string; cls?: string; ask?: string; className?: string }) {
  const [r, go, busy] = useActionState(action, {});
  return (
    <form action={go} className={className} onSubmit={(e) => {
      e.preventDefault(); // отправляем сами: иначе React сбросит поля, и при ошибке правки пропадут
      if (busy || (ask && !confirm(ask))) return;
      const f = new FormData(e.currentTarget);
      startTransition(() => go(f));
    }}>
      {children}
      <div className="a-row"><button className={`btn sm ${cls}`} disabled={busy}>{busy ? "Минуту" : label}</button>
        {r.error ? <span className="a-msg err" role="alert">{r.error}</span> : r.ok && <span className="a-msg dim" role="status">{r.ok}</span>}</div>
    </form>);
}

export function Nav({ items }: { items: { href: string; label: string; n?: number }[] }) {
  const path = usePathname();
  return <nav className="a-nav" aria-label="Разделы">{items.map((x) => {
    const on = x.href === "/" ? path === "/" : path.startsWith(x.href);
    return <Link key={x.href} href={x.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{x.label}{!!x.n && <span className="n">{x.n}</span>}</Link>;
  })}</nav>;
}
