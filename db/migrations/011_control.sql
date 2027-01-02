-- Управление всей площадкой из админки: правки машин, скрытие, доступ по разделам, счёт посещений.

-- hidden — убрала команда: с новым постом не возвращается, в отличие от sold
ALTER TABLE car_marks DROP CONSTRAINT car_marks_state_check;
ALTER TABLE car_marks ADD CONSTRAINT car_marks_state_check CHECK (state IN ('sold', 'ok', 'removed', 'hidden'));

-- Правка действует, пока в объявлении стоит то, что команда исправила (was): продавец поменял сам — верим ему.
CREATE TABLE car_edits (
  car_id  bigint PRIMARY KEY,
  was     jsonb NOT NULL,
  now     jsonb NOT NULL,
  by_id   int REFERENCES admin_users(id) ON DELETE SET NULL,
  at      timestamptz NOT NULL DEFAULT now()
);

-- Какие разделы видит менеджер; владельцу открыто всё
ALTER TABLE admin_users ADD COLUMN areas text[] NOT NULL DEFAULT '{local,import}';

-- Посещения без людей: только счёт за день. Одно устройство считается раз в день, кто это был, не записываем.
CREATE TABLE hits (
  day  date NOT NULL,
  k    text NOT NULL,
  n    int NOT NULL DEFAULT 0,
  PRIMARY KEY (day, k)
);
CREATE TABLE car_hits (
  car_id  bigint NOT NULL,         -- из Китая — со знаком минус
  day     date NOT NULL,
  views   int NOT NULL DEFAULT 0,
  calls   int NOT NULL DEFAULT 0,  -- «Позвонить», Telegram или переход на объявление
  PRIMARY KEY (car_id, day)
);
CREATE INDEX ON car_hits (day);
