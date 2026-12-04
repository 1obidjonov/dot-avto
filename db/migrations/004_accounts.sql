-- dot.avto: аккаунты через dot ID и синхронизация личного (контракт: docs/api/account.md).
-- Почта — персональные данные: эти таблицы живут только на сервере в Узбекистане.

CREATE TABLE users (
  id            bigserial PRIMARY KEY,
  dot_id        text UNIQUE NOT NULL,          -- id в dot ID
  email         text NOT NULL,                 -- подтверждённая почта из dot, обновляется при каждом входе
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_sessions (
  token_hash    text PRIMARY KEY,              -- sha256(token), base64url; сам токен не храним
  user_id       bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL           -- last_seen_at + 180 дней, продлевается запросами
);
CREATE INDEX ON user_sessions (user_id);

-- Личное: избранное, просмотренное, поиски, настройки. value = NULL — надгробие удалённой записи (живёт 90 дней).
CREATE SEQUENCE user_items_rev;
CREATE TABLE user_items (
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('fav', 'recent', 'search', 'set')),
  key         text NOT NULL CHECK (length(key) <= 64),
  value       jsonb,
  t           bigint NOT NULL,                 -- время изменения на устройстве, мс: последний побеждает
  rev         bigint NOT NULL DEFAULT nextval('user_items_rev'),  -- курсор синхронизации
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, key)
);
CREATE INDEX ON user_items (user_id, rev);
CREATE INDEX ON user_items (updated_at) WHERE value IS NULL;  -- чистка надгробий старше 90 дней
