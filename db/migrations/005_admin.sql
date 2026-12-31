-- dot.avto: админка и машины под заказ из Китая.
-- Заявки (имя, телефон) и почта сотрудников — персональные данные; хранить их за рубежом можно (ЗРУ-1125 от 26.03.2026).

-- Сотрудники. Владельца заводит настройка OWNER_EMAILS при первом входе, остальных добавляет владелец.
CREATE TABLE admin_users (
  id            serial PRIMARY KEY,
  email         text UNIQUE NOT NULL,
  dot_id        text UNIQUE,                   -- запоминается при первом входе; дальше узнаём человека только по нему
  role          text NOT NULL DEFAULT 'manager' CHECK (role IN ('owner', 'manager')),
  blocked       boolean NOT NULL DEFAULT false,
  totp          text,                          -- секрет приложения-аутентификатора, зашифрован ADMIN_KEY
  totp_on       boolean NOT NULL DEFAULT false,
  totp_last     bigint NOT NULL DEFAULT 0,     -- последний принятый шаг: код нельзя ввести дважды
  codes         text[] NOT NULL DEFAULT '{}',  -- sha256 резервных кодов
  fails         int NOT NULL DEFAULT 0,
  wait_until    timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz
);

CREATE TABLE admin_sessions (
  token_hash    text PRIMARY KEY,              -- sha256(token); сам токен не храним
  user_id       int NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  open          boolean NOT NULL DEFAULT false, -- второй шаг пройден
  sess          text,                          -- ключ входа dot ID, зашифрован
  checked_at    timestamptz NOT NULL DEFAULT now(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE admin_log (
  id        bigserial PRIMARY KEY,
  user_id   int REFERENCES admin_users(id) ON DELETE SET NULL,
  action    text NOT NULL,
  target    text,                              -- car:123, lead:7
  detail    jsonb NOT NULL DEFAULT '{}',       -- что было и что стало; без телефонов и имён клиентов
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON admin_log (at DESC);
CREATE INDEX ON admin_log (target);

CREATE TABLE app_settings (
  key         text PRIMARY KEY,                -- import, markup, fx
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Машины поставщика. id — номер на нашем сайте, случайный: по нему не узнать номер у поставщика.
CREATE TABLE import_cars (
  id          int PRIMARY KEY,
  src_id      text UNIQUE NOT NULL,
  mk text NOT NULL, md text NOT NULL, tr text,
  y int NOT NULL, my int, reg text,
  km int NOT NULL, f text NOT NULL, b text, cc int, at text, cl text, st int, ct text,
  cost_cny    numeric NOT NULL,                -- закупка; на сайт не уходит
  photos      text[] NOT NULL DEFAULT '{}',
  listed_at   bigint NOT NULL DEFAULT 0,
  mkt_med     int, mkt_n int,                  -- цена такой же в Узбекистане и число объявлений
  hidden      boolean NOT NULL DEFAULT false,
  pinned      boolean NOT NULL DEFAULT false,
  price_usd   int,                             -- своя цена машины вместо расчётной
  note        text,
  first_seen  timestamptz NOT NULL DEFAULT now(),
  gone_at     timestamptz                      -- пропала у поставщика
);

CREATE TABLE import_runs (
  id           serial PRIMARY KEY,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  ok           boolean,
  detail       jsonb NOT NULL DEFAULT '{}'
);

CREATE TABLE leads (
  id           serial PRIMARY KEY,
  car_id       int REFERENCES import_cars(id) ON DELETE SET NULL,
  car_title    text,                           -- снимок: заявка понятна и после продажи машины
  price_usd    int,
  name         text NOT NULL,
  phone        text NOT NULL,
  contact      text NOT NULL DEFAULT 'call' CHECK (contact IN ('call', 'telegram', 'whatsapp')),
  message      text,
  lang         text NOT NULL DEFAULT 'ru',
  status       text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'work', 'won', 'lost')),
  assigned_to  int REFERENCES admin_users(id) ON DELETE SET NULL,
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON leads (status, created_at DESC);
