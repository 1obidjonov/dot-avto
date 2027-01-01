"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/app/ui";
import { markSold } from "../../actions";

export function Decide({ id }: { id: number }) {
  const [busy, go] = useTransition(), r = useRouter();
  const put = (state: "sold" | "ok" | "") => go(async () => {
    const x = await markSold(id, state);
    if (x.error) { toast(x.error); return; }
    r.refresh();
    if (state) toast(x.ok!, { label: "Вернуть", run: () => put("") });
  });
  return <span className="a-sb"><button type="button" className="btn sm" disabled={busy} onClick={() => put("sold")}>Продана, убрать</button><button type="button" className="btn ghost sm" disabled={busy} onClick={() => put("ok")}>Ещё продаётся</button></span>;
}
