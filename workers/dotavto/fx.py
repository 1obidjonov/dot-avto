"""Курс USD ЦБ Узбекистана (cbu.uz) с кешем в fx_rates."""
from datetime import date

import httpx


def usd_rate(conn) -> float | None:
    row = conn.execute("SELECT rate_uzs FROM fx_rates WHERE currency='USD' AND date=%s", (date.today(),)).fetchone()
    if row:
        return float(row[0])
    try:
        r = httpx.get("https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/", timeout=20, follow_redirects=True).json()[0]
        rate = float(r["Rate"])
        conn.execute("INSERT INTO fx_rates (date, currency, rate_uzs) VALUES (%s,'USD',%s) ON CONFLICT DO NOTHING", (date.today(), rate))
        return rate
    except Exception:  # noqa: BLE001 — без курса суммы останутся без price_usd
        row = conn.execute("SELECT rate_uzs FROM fx_rates WHERE currency='USD' ORDER BY date DESC LIMIT 1").fetchone()
        return float(row[0]) if row else None
