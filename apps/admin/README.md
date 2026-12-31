# Админка dot.avto

Отдельное приложение: заявки, машины из Китая, наценка, настройки, команда, журнал. Живёт на сервере в Узбекистане: в базе имена и телефоны клиентов.
Расчёт цены, словари и дизайн общие с сайтом (`apps/web`), поэтому на сервере нужны обе папки.

**Вход:** dot ID, затем код из приложения-аутентификатора. Владельцы — `OWNER_EMAILS`, менеджеров добавляет владелец. Почт в коде нет.

**Как связана с сайтом.** Сайт собирается с `NEXT_PUBLIC_IMPORT_API=<адрес админки>` и берёт `/pub/import/list/`, `/pub/import/photos/<номер>/`, заявки шлёт в `/pub/import/lead/`.
Закупка, заработок, номер и ссылка поставщика наружу не уходят (`publicList` в `lib/catalog.ts` перечисляет поля поимённо). Пока владелец не открыл раздел, сайт пишет «скоро».

## Запуск

1. `cd workers && uv run python -m dotavto.cli migrate` — таблицы (`db/migrations/005_admin.sql`).
2. `cp .env.example .env.local`, заполнить; `ADMIN_KEY` — `openssl rand -base64 48`.
3. `pnpm install` в `apps/web` и `apps/admin`, затем `pnpm build && pnpm start` (порт 4400, наружу — через nginx с https и `X-Forwarded-For`).
4. Раз в 6 часов по таймеру: `pnpm sync` (в окружении нужны `DATABASE_URL` и `MARKET_JSON`). Кнопка «Обновить машины» делает то же.
5. В dot (`lib/connect.ts`, приложение `avto`) разрешить возврат на `https://<адрес админки>/login/`.

**Тестовая версия на Vercel** (проект `dot-avto-admin`, папка `apps/admin`, база Neon). Таблицы создаёт сборка (`scripts/migrate.ts`). Машины обновляются только кнопкой.
Имена и телефоны клиентов там не сохраняются (`TEST` в `lib/db.ts`): сервер не в Узбекистане.

Разработка без dot: `node ../web/scripts/mock-api.mjs`, `NEXT_PUBLIC_DOT_ID=http://localhost:8787/dot`. Проверки: `pnpm test`, `npx tsc --noEmit`.
