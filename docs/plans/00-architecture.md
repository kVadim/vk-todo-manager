# Архитектура

Как код делится на модули и компоненты и как они связаны. Что приложение делает и почему — в [spec.md](../spec.md), здесь его разделы указаны в скобках. Файл составлен на шаге 4, до каркаса (2026-11-23). Если при реализации фичи устройство меняется, этот файл обновляется вместе с кодом.

---

## 1. Общая схема

```
Браузер ──> :4200  Angular dev server ──proxy /api, /ws──> :3000  NestJS ──> Prisma ──> SQLite
                   frontend/                                       backend/
                        └──────────── import type ── shared/ ── import type ───┘
```

- Браузер работает только с `:4200`, туда же ведут callback-адреса OAuth. Cookie ставится для этого адреса, CORS не нужен (3, 11).
- `shared/` содержит только типы. Обе части подключают его через `import type`, поэтому собирать `shared/` отдельно не нужно (раздел 4 ниже).

---

## 2. Бэкенд

### 2.1. Модули

| Модуль | Что внутри |
|---|---|
| `AppModule`, `configureApp()` | Проверка env при старте. Глобальные `APP_GUARD` (JWT), `APP_FILTER` (формат ошибок 7.2), `APP_PIPE` (`ValidationPipe` с `whitelist` и `forbidNonWhitelisted`). `configureApp(app)` ставит префикс `/api`, `WsAdapter`, cookie-parser и Swagger на `/api/docs`. Её вызывают и `main.ts`, и e2e-тесты, поэтому тесты идут через ту же настройку, что и приложение |
| `PrismaModule` (global) | `PrismaService` с адаптером `@prisma/adapter-better-sqlite3` |
| `ClockModule` (global) | Абстрактный класс `Clock` с `today(): string` — он же токен DI. `SystemClock` берёт локальную дату сервера (7.1). Функции для дат `YYYY-MM-DD`, например `addDays`: их используют фильтр `due`, уведомления и тестовые данные |
| `AuthModule` | `AuthController` (6). Стратегии Google и GitHub, своё хранилище `state` и PKCE verifier на подписанной cookie. `SessionService` — подпись и проверка JWT, установка и удаление cookie `todo_session`; модуль его экспортирует для gateway. Глобальный `JwtAuthGuard`, декораторы `@Public()` и `@CurrentUser()`. Тестовый вход подключается, только если `AUTH_TEST_LOGIN=true` и `NODE_ENV` не `production` |
| `UsersModule` | `UsersService`: upsert по (`provider`, `providerUserId`), поиск по id, сохранение настроек уведомлений |
| `ListsModule` | CRUD списков (7.3). Счётчики `taskCount` и `openTaskCount` через `_count` с фильтром по статусу. `findOwned(userId, listId)` — общий метод проверки владельца, при чужом списке 404 |
| `TasksModule` | `/lists/:listId/tasks`, `/tasks` («All tasks») и `/tasks/:id`. Оба списочных запроса идут через один метод поиска с необязательным `listId` (7.4). Сервис заполняет `searchText` при каждом сохранении и сортирует результат в коде |
| `SampleDataModule` | `POST /api/sample-data` (7.3). Создаёт данные через `ListsService` и `TasksService`, чтобы не обходить `searchText` и проверки |
| `NotificationsModule` | `NotificationsService` — расчёт набора уведомлений и `ack` (8.2). `NotificationsGateway` — соединения `/ws` (8.1, 8.3) |
| `common/` | Exception filter и `exceptionFactory`, который превращает ошибки class-validator в `details[]` (7.2) |

### 2.2. Зависимости

```
AuthModule ──────────> UsersModule
TasksModule ─────────> ListsModule (findOwned), ClockModule
SampleDataModule ────> ListsModule, TasksModule, ClockModule
NotificationsModule ─> AuthModule (SessionService), UsersModule, ClockModule
все сервисы ─────────> PrismaModule
```

Обратных зависимостей нет. В частности, `TasksModule` ничего не знает о WebSocket: уведомления пересчитываются только по таймеру (8.3).

### 2.3. Сквозные правила

- **Владелец.** Каждый метод сервисов списков, задач и прочтений получает `userId` первым аргументом и фильтрует по нему. Чужой или несуществующий ресурс — `NotFoundException`, то есть 404 (7.1).
- **Текущий пользователь.** `JwtAuthGuard` проверяет JWT из cookie и загружает пользователя по `sub`. Нет пользователя — 401 (7.1). Контроллеры получают его через `@CurrentUser()`.
- **Дата.** «Сегодня» — только `Clock.today()`. Тесты подменяют `Clock` через `overrideProvider(Clock)`.
- **Ошибки.** REST-ошибки проходят через exception filter (7.2). Ошибки в сообщениях WebSocket не бросаются, а отправляются событием `error` (8.4), соединение остаётся открытым.

### 2.4. Вход (F1)

```
GET /api/auth/google ──> стратегия: state и PKCE verifier в подписанную cookie ──> Google
GET /api/auth/google/callback ──> проверка state ──> обмен code на токен ──> профиль
  ──> UsersService.upsert ──> SessionService ставит todo_session ──> redirect FRONTEND_URL
  при ошибке ──> redirect /login?error=oauth_failed
```

GitHub устроен так же, но без PKCE. Email берётся из `GET /user/emails` (6).

### 2.5. WebSocket (F5)

Каждое соединение хранит своё состояние: `userId`, таймер и id из последней отправки. Gateway ведёт словарь «`userId` → открытые соединения».

- **Подключение:** проверить `Origin`, затем cookie через `SessionService` и наличие пользователя; при ошибке закрыть с кодом 4401. Иначе зарегистрировать соединение, отправить набор с `reason: "connect"` и запустить таймер с интервалом из настроек пользователя.
- **Тик таймера:** пересчитать набор и отправить, только если набор id изменился. Тик — отдельный метод, тесты могут вызвать его напрямую, не дожидаясь интервала (10.3).
- **`subscribe`:** сохранить настройки через `UsersService`. Во всех соединениях пользователя перезапустить таймер и отправить `subscribed` и набор (8.3).
- **`ack`:** оставить только id из текущего набора пользователя, сохранить `NotificationAck`, отправить набор.
- **Отключение:** остановить таймер и убрать соединение из словаря.

---

## 3. Фронтенд

Standalone-компоненты, без Zone.js, состояние — на сигналах (2).

### 3.1. Структура

```
core/       AuthService — user (signal), loadMe() для provideAppInitializer, logout()
            authGuard, guestGuard; errorInterceptor — 401 → /login, иначе toast
            NotificationsSocket — WebSocket, переподключение 1, 2, 4 … 30 с,
              signals status и notifications, subscribe(), ack(), 4401 → /login
            ListsStore — lists, loading, error; create, rename, remove, reload
            даты — Date ↔ YYYY-MM-DD по локальным компонентам
layout/     ShellComponent — шапка, MatSidenav (side, < 768px — over),
              router-outlet
            AppHeader — ConnectionStatus, NotificationBell, UserMenu
            ListsSidebar, ListDialog (New list и Rename)
features/   auth/LoginPage
            lists/HomePage — `/`: переход на первый список или пустое состояние
            tasks/TaskListPage — `/lists/:listId` и `/tasks` («All tasks»);
              TaskFilters; TaskItem (строка или карточка, в «All tasks» —
              с названием списка); TaskDialog (в «All tasks» — с выбором списка)
            notifications/NotificationPanel — CDK Overlay, группы, настройки;
              NotificationToasts — правила toast (9.5), очередь MatSnackBar
shared/ui/  EmptyState — четыре пустых состояния (9.6)
            ConfirmDialog — подтверждение удаления на MatDialog
```

### 3.2. Потоки данных

- **Вход.** `provideAppInitializer` вызывает `AuthService.loadMe()` до первой навигации. Guard'ы читают сигнал `user` (6, 9.1).
- **Списки.** `ListsStore` — единственный источник списков. Его читают боковая панель, `HomePage`, `TaskListPage`, а также `TaskItem` и `TaskDialog` в «All tasks», где название списка ищется по `listId`.
- **Задачи.** `TaskListPage` получает `listId` (его нет в «All tasks») и фильтры из маршрута и query-параметров и загружает задачи при каждом изменении. После создания, изменения или удаления задачи перезагружает задачи и `ListsStore`, чтобы обновились счётчики в боковой панели.
- **Уведомления.** `NotificationsSocket` подключается, когда появился пользователь, и отключается при выходе. Колокольчик и панель читают сигнал `notifications`, `NotificationToasts` сравнивает новый набор с уже показанными id.
- **Ошибки.** Как не показывать ошибку 400 дважды — toast от interceptor'а и сообщение у поля в диалоге (9.3, 9.6), — решается в F3.

---

## 4. `shared/`

Только типы, без кода:

- ответы API: пользователь, список, задача, ошибка 7.2;
- `TaskStatus`, `TaskPriority`, `DueFilter`, `NotificationType`;
- сообщения WebSocket: `ClientMessage` (`subscribe`, `ack`) и `ServerMessage` (`notifications`, `subscribed`, `error`).

Массивы допустимых значений для `@IsIn` и выпадающих списков лежат в бэкенде и во фронтенде. Их соответствие типам проверяет компилятор через `satisfies readonly TaskStatus[]`.

---

## 5. Проверено в F0

- **Prisma 7.10.** Подтвердилось с поправками:
  - конфиг называется `prisma7.config.ts` — Prisma 7.10 ищет его первым, `prisma.config.ts` считается старым именем;
  - адаптер обязателен: `PrismaService` создаёт `PrismaBetterSqlite3({ url })`;
  - `.env` сам не загружается — конфиг начинается с `import 'dotenv/config'`; переменные окружения важнее `.env`;
  - `migrate dev` не запускает `generate` — `npm run db:migrate` = `migrate deploy` + `generate`, а `postinstall` бэкенда тоже вызывает `generate`;
  - генератор `prisma-client` пишет клиент в `backend/src/generated/prisma` (в `.gitignore`);
  - `file:./dev.db` у CLI и у приложения указывает на один файл в `backend/`: оба запускаются из этой папки.
- **Тест-раннер — Vitest** (ESM-шаблон Nest 12), версия 5.1 в обеих частях: на Vitest 4.1 из шаблона npm 10 падает.
  - Файлы e2e идут по очереди через `fileParallelism: false` в `vitest.config.e2e.ts`.
  - Тестовая база `test.db` пересоздаётся в `globalSetup`, переменные тестов задаются в `test.env` и важнее `.env`.
  - Фейковые таймеры — `vi.useFakeTimers()`; `nock` перехватывает модули `http`/`https` Node — проверить в F1 на обмене кода у Google.
- **Другое, что пригодится дальше:**
  - `ng serve` берёт `PORT` из окружения поверх любых настроек порта — переменную не задавать в окружении (README);
  - `shared/` подключается как пакет только с условием `types`: `nest build` его не собирает и за `rootDir` не выходит;
  - npm 10 иногда не пересчитывает версию, уже записанную в lock-файле (`invalid` в `npm ls`), — помогает `npm update <пакет>` или удаление устаревших записей из lock и повторный `npm install`.
