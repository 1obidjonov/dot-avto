"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/app/ui";
import { settleRemoval } from "../../actions";

export function Settle({ id, car }: { id: number; car: boolean }) {
  const [busy, go] = useTransition(), r = useRouter();
  const put = (to: "done" | "no" | "new") => go(async () => {
    const x = await settleRemoval(id, to);
    if (x.error) { toast(x.error); return; }
    r.refresh();
    if (to !== "new") toast(x.ok!, { label: "Вернуть", run: () => put("new") });
  });
  return <span className="a-sb"><button type="button" className="btn sm" disabled={busy} onClick={() => put("done")}>{car ? "Убрать с сайта" : "Сделано"}</button><button type="button" className="btn ghost sm" disabled={busy} onClick={() => put("no")}>Отказать</button></span>;
}
