"use client";
// Вход: сцена из точек во весь экран, под ней — один шаг. Машина включает фары, когда начинаем входить, и уезжает, когда дверь открыта.
import { CarScene, type SceneMode } from "@/app/scene";
import { Brand } from "@/app/ui";

export function Gate({ mode, onGone, children, wide }: { mode: SceneMode; onGone?: () => void; children: React.ReactNode; wide?: boolean }) {
  return <div className={`gate ${wide ? "wide" : ""}`}><CarScene mode={mode} onGone={onGone} y={wide ? 0.5 : 0.52} max={19} /><header><Brand /><span>админка</span></header><main>{children}</main></div>;
}
