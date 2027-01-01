-- dot.avto: уведомления в Telegram через общего бота dot и отметки «уже продана».
-- Telegram человека знает только dot ID; здесь — включены ли уведомления, с какого времени и на каком языке писать.
ALTER TABLE users ADD COLUMN alerts_at timestamptz, ADD COLUMN lang text NOT NULL DEFAULT 'ru' CHECK (lang IN ('ru', 'uz'));

-- О какой машине и с какой ценой человеку уже написали: второй раз пишем, только если подешевела.
CREATE TABLE alerts_sent (
  user_id  bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  car_id   bigint NOT NULL,
  price    integer,
  at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, car_id)
);

-- «Уже продана»: кто — хеш аккаунта или адреса, сам адрес не храним. Отметка действует на объявление, каким оно было в этот момент.
CREATE TABLE car_reports (
  car_id   bigint NOT NULL,
  who      text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (car_id, who)
);
CREATE INDEX ON car_reports (at);
-- Решение команды: sold — убрать с сайта, ok — продаётся, прежние отметки не считать. Вышел новый пост о машине — решение больше не действует.
CREATE TABLE car_marks (
  car_id   bigint PRIMARY KEY,
  state    text NOT NULL CHECK (state IN ('sold', 'ok')),
  by_id    bigint REFERENCES admin_users(id) ON DELETE SET NULL,
  at       timestamptz NOT NULL DEFAULT now()
);
