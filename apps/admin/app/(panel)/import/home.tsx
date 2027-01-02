"use client";
import { DotLoader } from "@/app/dots";
import { syncNow, toggleOpen } from "../../actions";
import { Sure, useSend } from "../../ui";

export function OpenToggle({ open, can }: { open: boolean; can: boolean }) {
  const [send, busy] = useSend();
  return open ? <Sure label="Закрыть раздел" yes="Да, скрыть машины с сайта" busy={busy} onYes={() => send(toggleOpen)} />
    : can ? <Sure label="Открыть раздел" yes="Да, показать всем" cls="" busy={busy} onYes={() => send(toggleOpen)} /> : <button className="btn sm" disabled>Открыть раздел</button>;
}
export function SyncButton({ going }: { going: boolean }) {
  const [send, busy] = useSend();
  return going ? <div className="a-going"><DotLoader label="Обновляем" />Загружаем машины и фото</div> : <button className="btn sm ghost" disabled={busy} onClick={() => send(syncNow)}>{busy ? "Запускаем" : "Обновить машины"}</button>;
}
