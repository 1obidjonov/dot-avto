"""Postgres: миграции, upsert объявлений с историей событий."""
import os
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb

MIGRATIONS = Path(__file__).resolve().parents[2] / "db" / "migrations"


def connect() -> psycopg.Connection:
    return psycopg.connect(os.environ.get("DATABASE_URL", "postgresql:///dotavto"), autocommit=True)


def migrate(conn) -> list[str]:
    conn.execute("CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())")
    done = {r[0] for r in conn.execute("SELECT version FROM schema_migrations")}
    applied = []
    for f in sorted(MIGRATIONS.glob("*.sql")):
        if f.stem in done:
            continue
        sql = f.read_text().replace("CREATE TABLE schema_migrations", "CREATE TABLE IF NOT EXISTS schema_migrations")
        with conn.transaction():
            conn.execute(sql)
            conn.execute("INSERT INTO schema_migrations (version) VALUES (%s)", (f.stem,))
        applied.append(f.stem)
    return applied


def source_id(conn, code: str, kind: str, title: str | None = None) -> int:
    return conn.execute(
        "INSERT INTO sources (code, kind, title) VALUES (%s,%s,%s) "
        "ON CONFLICT (code) DO UPDATE SET title = COALESCE(EXCLUDED.title, sources.title) RETURNING id",
        (code, kind, title)).fetchone()[0]


_catalog_ids: dict = {}


def catalog_ids(conn, make: str | None, model: str | None, model_name: str | None = None):
    if not make:
        return None, None
    key = (make, model)
    if key not in _catalog_ids:
        from dotavto import catalog
        mk_name, models = catalog._models()[1][make]
        mk = conn.execute("INSERT INTO catalog_makes (slug, name) VALUES (%s,%s) ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name RETURNING id",
                          (make, mk_name)).fetchone()[0]
        md = None
        if model:
            md = conn.execute("INSERT INTO catalog_models (make_id, slug, name) VALUES (%s,%s,%s) "
                              "ON CONFLICT (make_id, slug) DO UPDATE SET name=EXCLUDED.name RETURNING id",
                              (mk, model, models.get(model) or model_name or model)).fetchone()[0]
        _catalog_ids[key] = (mk, md)
    return _catalog_ids[key]


COLS = ["url", "published_at", "title", "description", "price_amount", "price_currency", "price_usd", "price_note",
        "make_id", "model_id", "raw_model", "year", "mileage_km", "engine_l", "fuel", "transmission", "paint",
        "region", "city", "phone_hash", "contacts", "photos", "parser_version", "parse_confidence"]


def _sold_event(conn, lid: int, price, reason: str | None):
    conn.execute("UPDATE listings SET extra = COALESCE(extra, '{}'::jsonb) || %s WHERE id=%s", (Jsonb({"sold_reason": reason}), lid))
    conn.execute("INSERT INTO listing_events (listing_id, type, old) VALUES (%s,'sold',%s)",
                 (lid, Jsonb({"price": float(price) if price is not None else None, "reason": reason})))


def mark_sold(conn, src_id: int, external_id: str, reason: str, status: str = "sold") -> bool:
    """Пометить объявление проданным (архив) или просто скрытым (removed). Ответить «сотилди» могли и на круглое видео объявления. -> True, если было активным."""
    row = conn.execute("UPDATE listings SET status=%s, removed_at=COALESCE(removed_at, now()) "
                       "WHERE source_id=%s AND (external_id=%s OR extra->'rv' @> %s) AND status='active' RETURNING id, price_amount",
                       (status, src_id, external_id, Jsonb([[int(external_id)]] if external_id.isdigit() else [["-"]]))).fetchone()
    if row and status == "sold":
        _sold_event(conn, row[0], row[1], reason)
    elif row:
        conn.execute("UPDATE listings SET extra = COALESCE(extra, '{}'::jsonb) || %s WHERE id=%s", (Jsonb({"removed_reason": reason}), row[0]))
    return bool(row)


def upsert_listing(conn, src_id: int, d: dict, usd_rate: float | None = None, by: str = "seller") -> str:
    """-> 'created' | 'updated' | 'same'. by — кто поменял цену: seller (правка поста) или parser (мы поняли текст иначе, в историю цены не идёт)."""
    d = dict(d)
    d["make_id"], d["model_id"] = catalog_ids(conn, d.pop("make", None), d.pop("model", None), d.pop("model_name", None))
    amt, cur = d.get("price_amount"), d.get("price_currency")
    if amt is not None and not (0 < amt < 1e13):
        d["price_amount"] = d["price_currency"] = amt = cur = None
    d["price_usd"] = amt if cur == "USD" else round(amt / usd_rate, 2) if cur == "UZS" and usd_rate else None
    d["photos"] = Jsonb(d.get("photos") or [])
    d["contacts"] = Jsonb(d["contacts"]) if d.get("contacts") else None
    status = d.pop("status", None) or "active"  # active | sold (пост отредактирован: «СОТИЛДИ»)
    reason = d.pop("sold_reason", None)
    no_contact = d.pop("no_contact", False)
    hashes = d.pop("photo_hashes", None)
    extra = d.pop("extra", None) or {}   # готовые поля сайта: подробности машины, миниатюры
    revive = d.pop("revive", False)      # сайт снова показывает объявление — оно опять в продаже
    row = conn.execute("SELECT id, price_amount, status, phone_hash, photos, price_currency FROM listings WHERE source_id=%s AND external_id=%s",
                       (src_id, d["external_id"])).fetchone()
    vals = [d.get(c) for c in COLS]
    if row is None:
        lid = conn.execute(
            f"INSERT INTO listings (source_id, external_id, status, {', '.join(COLS)}) VALUES (%s,%s,%s,{', '.join(['%s'] * len(COLS))}) RETURNING id",
            [src_id, d["external_id"], status, *vals]).fetchone()[0]
        conn.execute("INSERT INTO listing_events (listing_id, type, new) VALUES (%s,'created',%s)",
                     (lid, Jsonb({"price": d.get("price_amount")})))
        if status == "sold":
            _sold_event(conn, lid, d.get("price_amount"), reason)
        if hashes:
            conn.execute("UPDATE listings SET photo_hashes=%s WHERE id=%s", (hashes, lid))
        if extra:
            conn.execute("UPDATE listings SET extra = extra || %s WHERE id=%s", (Jsonb(extra), lid))
        return "created"
    lid, old_price, old_status, old_ph, old_photos, old_cur = row
    new = d.get("photos").obj if d.get("photos") else []
    real = lambda ps: bool(ps) and not str(ps[0]).startswith("embed:")  # noqa: E731
    if real(old_photos) and (not new or not real(new)):
        vals[COLS.index("photos")] = Jsonb(old_photos)  # уже найденные фото не затираем пустыми или заготовками
    if hashes:
        conn.execute("UPDATE listings SET photo_hashes=%s WHERE id=%s AND photo_hashes IS NULL", (hashes, lid))
    if extra:
        conn.execute("UPDATE listings SET extra = COALESCE(extra, '{}'::jsonb) || %s WHERE id=%s", (Jsonb(extra), lid))
    if old_ph and not d.get("phone_hash") and no_contact and status == "active":
        status, reason = "sold", "phone_removed"  # номер убрали из объявления — продано
    if old_status == "sold" and not revive:
        status = "sold"  # проданное не воскрешаем: ответ «сотилди» мог обработаться раньше самого поста
    conn.execute(f"UPDATE listings SET {', '.join(f'{c}=%s' for c in COLS)}, last_seen_at=now(), status=%s, "
                 "removed_at = CASE WHEN %s = 'sold' THEN COALESCE(removed_at, now()) END WHERE id=%s",
                 [*vals, status, status, lid])
    if status == "sold" and old_status != "sold":
        _sold_event(conn, lid, old_price, reason)
        return "updated"
    new_price = d.get("price_amount")
    if new_price is not None and old_price is not None and float(old_price) != float(new_price):
        by = by if cur == old_cur else "parser"  # сумы и доллары между собой не сравниваем
        conn.execute("INSERT INTO listing_events (listing_id, type, old, new) VALUES (%s,'price_changed',%s,%s)",
                     (lid, Jsonb({"price": float(old_price)}), Jsonb({"price": new_price, "by": by, "cur": cur})))
        return "updated"
    return "same"
