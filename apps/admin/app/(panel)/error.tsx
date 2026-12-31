"use client";
export default function Err({ reset }: { error: Error; reset: () => void }) {
  return <div className="a-none"><h1 className="display">Страница не открылась</h1><p className="dim">База или сервер не ответили. Данные на месте, попробуйте ещё раз.</p><button className="btn" onClick={reset}>Попробовать ещё раз</button></div>;
}
