import { DotLoader } from "../dots";

/** Пока грузится страница машины — сразу показываем её каркас, чтобы переход не казался зависанием. */
export function CarSkeleton({ ratio = "4 / 3" }: { ratio?: string }) {
  return (
    <main className="wrap">
      <div className="crumbs" style={{ height: 40 }} />
      <div className="cp">
        <div className="c-gal"><div style={{ aspectRatio: ratio, borderRadius: "var(--radius-panel)", background: "var(--line)", animation: "breathe 1.6s ease-in-out infinite" }} /></div>
        <div className="c-price"><div className="panel" style={{ display: "grid", placeItems: "center", minHeight: 220 }}><DotLoader /></div></div>
      </div>
    </main>
  );
}
