-- dot.avto: ядро схемы
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE sources (
  id          serial PRIMARY KEY,
  code        text UNIQUE NOT NULL,          -- olx | avtoelon | tg:<channel>
  kind        text NOT NULL,                 -- site | telegram
  title       text,
  enabled     boolean NOT NULL DEFAULT true,
  config      jsonb NOT NULL DEFAULT '{}',
  cursor      jsonb NOT NULL DEFAULT '{}',   -- состояние обхода (последний id и т.п.)
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE raw_fetches (
  id           bigserial PRIMARY KEY,
  source_id    int NOT NULL REFERENCES sources(id),
  external_id  text,
  url          text NOT NULL,
  fetched_at   timestamptz NOT NULL DEFAULT now(),
  http_status  int,
  storage_key  text,                         -- путь в хранилище сырья
  content_hash text
);
CREATE INDEX ON raw_fetches (source_id, external_id);

-- справочник
CREATE TABLE catalog_makes (
  id    serial PRIMARY KEY,
  slug  text UNIQUE NOT NULL,
  name  text NOT NULL
);
CREATE TABLE catalog_models (
  id       serial PRIMARY KEY,
  make_id  int NOT NULL REFERENCES catalog_makes(id),
  slug     text NOT NULL,
  name     text NOT NULL,
  UNIQUE (make_id, slug)
);

CREATE TABLE fx_rates (
  date      date NOT NULL,
  currency  text NOT NULL,
  rate_uzs  numeric(14,4) NOT NULL,
  PRIMARY KEY (date, currency)
);

CREATE TABLE vehicles (
  id              bigserial PRIMARY KEY,
  make_id         int REFERENCES catalog_makes(id),
  model_id        int REFERENCES catalog_models(id),
  year            int,
  best_price_usd  numeric(12,2),
  listings_count  int NOT NULL DEFAULT 0,
  first_seen_at   timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE listings (
  id               bigserial PRIMARY KEY,
  source_id        int NOT NULL REFERENCES sources(id),
  external_id      text NOT NULL,
  url              text NOT NULL,
  status           text NOT NULL DEFAULT 'active',  -- active | sold | removed
  first_seen_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at     timestamptz NOT NULL DEFAULT now(),
  published_at     timestamptz,
  removed_at       timestamptz,

  title            text,
  description      text,                     -- контакты замаскированы вне UZ
  price_amount     numeric(16,2),
  price_currency   text,                     -- USD | UZS
  price_usd        numeric(12,2),
  price_note       text,                     -- «келишамиз», «торг» и т.п.

  make_id          int REFERENCES catalog_makes(id),
  model_id         int REFERENCES catalog_models(id),
  raw_make         text,
  raw_model        text,
  trim_raw         text,                     -- позиция / комплектация как написано

  year             int,
  mileage_km       int,
  engine_l         numeric(3,1),
  fuel             text,                     -- petrol | gas_petrol | diesel | hybrid | electric | methane
  transmission     text,                     -- manual | automatic
  body             text,
  color            text,
  paint            text,                     -- состояние краски как написано
  region           text,
  city             text,

  condition_flags  jsonb NOT NULL DEFAULT '{}',
  seller_type      text,                     -- private | dealer | reseller
  phone_hash       text,
  contacts         jsonb,                    -- только на UZ-сервере
  photos           jsonb NOT NULL DEFAULT '[]',

  vehicle_id       bigint REFERENCES vehicles(id),
  parser_version   int NOT NULL,
  parse_confidence real,
  extra            jsonb NOT NULL DEFAULT '{}',
  UNIQUE (source_id, external_id)
);
CREATE INDEX ON listings (status, model_id, year);
CREATE INDEX ON listings (price_usd);
CREATE INDEX ON listings (phone_hash);
CREATE INDEX ON listings USING gin (title gin_trgm_ops);

CREATE TABLE listing_events (
  id          bigserial PRIMARY KEY,
  listing_id  bigint NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  type        text NOT NULL,                 -- created | price_changed | sold | removed | relisted
  old         jsonb,
  new         jsonb
);
CREATE INDEX ON listing_events (listing_id, at);

CREATE TABLE ingest_runs (
  id           bigserial PRIMARY KEY,
  source_id    int REFERENCES sources(id),
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  fetched      int NOT NULL DEFAULT 0,
  created      int NOT NULL DEFAULT 0,
  updated      int NOT NULL DEFAULT 0,
  skipped      int NOT NULL DEFAULT 0,
  errors       int NOT NULL DEFAULT 0,
  fill_rates   jsonb NOT NULL DEFAULT '{}',
  note         text
);

CREATE TABLE schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
