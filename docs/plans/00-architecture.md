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
| `AppModule`, `configureApp()` | Проверка env при старте. Глобальные `APP_FILTER` (формат ошибок 7.2) и `APP_PIPE` (`ValidationPipe` с `whitelist` и `forbidNonWhitelisted`); глобальный `APP_GUARD` (JWT) объявлен в `AuthModule`, рядом со своими зависимостями. `configureApp(app)` ставит префикс `/api`, `WsAdapter`, cookie-parser, проверку `Origin` изменяющих запросов (`common/origin-check.ts`, 403 при чужом `Origin`) и Swagger на `/api/docs`. Её вызывают и `main.ts`, и e2e-тесты, поэтому тесты идут через ту же настройку, что и приложение. `main.ts` слушает только `127.0.0.1` |
| `PrismaModule` (global) | `PrismaService` с адаптером `@prisma/adapter-better-sqlite3` |
| `ClockModule` (global) | Абстрактный класс `Clock` с `today(): string` — он же токен DI. `SystemClock` берёт локальную дату сервера (7.1). Функции для дат `YYYY-MM-DD`, например `addDays`: их используют фильтр `due`, уведомления и тестовые данные |
| `AuthModule` | `AuthController` (6). Стратегии Google и GitHub, своё хранилище `state` и PKCE verifier на подписанной cookie `todo_oauth_<provider>`. `GoogleAuthGuard` и `GithubAuthGuard` при ошибке входа не бросают 401, а оставляют `request.user = null`: контроллер перенаправляет на `/login?error=oauth_failed`. `SessionService` — подпись JWT, установка и удаление cookie `todo_session`, `authenticate()` — пользователь по cookie; модуль его экспортирует для тестового входа и gateway. Глобальный `JwtAuthGuard` (`APP_GUARD`), декораторы `@Public()` и `@CurrentUser()` |
| `TestLoginModule` | `POST /api/auth/test-login`. Подключается в `AppModule` через `ConditionalModule.registerWhen()`, только если `AUTH_TEST_LOGIN=true` и `NODE_ENV` не `production`: иначе маршрута нет вовсе |
| `UsersModule` | `UsersService`: upsert по (`provider`, `providerUserId`), поиск по id, сохранение настроек уведомлений |
| `ListsModule` | CRUD списков (7.3). Счётчики `taskCount` и `openTaskCount` — одним `task.groupBy` по (`listId`, `status`) для всех списков пользователя: у `_count` нельзя два счётчика одной связи. `findOwned(userId, listId)` — общий метод проверки владельца, при чужом списке 404 |
| `TasksModule` | `/lists/:listId/tasks`, `/tasks` («All tasks», F4) и `/tasks/:id`. Оба списочных запроса идут через один метод `find()` с необязательным `listId` (7.4): статус, приоритет и срок — условие Prisma (`taskWhere()`, всё через `AND`), подстрока — в коде (`searchMatcher()`): Prisma переводит `contains` в `LIKE` без экранирования `%` и `_`. Сервис заполняет `searchText` (`toSearchText()`) при каждом сохранении, `userId` задачи берёт из проверенного списка и сортирует результат в коде (`compareTasks()`). В DTO `null` допустим только в `dueDate`: для остальных полей `@ValidateIf(isPresent)` вместо `@IsOptional()`; дата — `@IsCalendarDate()`. Параметры — `TaskQueryDto` (`search`, `status`, `priority`, `due`): с ним глобальный pipe отвечает 400 на неверные, повторённые и неизвестные параметры |
| `SampleDataModule` | `POST /api/sample-data` (7.3). Создаёт данные через `ListsService` и `TasksService`, чтобы не обходить `searchText` и проверки. Сроки — от `Clock.today()` через `addDays`. Если списки уже есть — 409 |
| `NotificationsModule` | `NotificationsService` — расчёт набора уведомлений (`toNotifications()`, чистая функция правил) и `ack` (8.2). `NotificationsGateway` — соединения `/ws` (8.1, 8.3) |
| `common/` | Exception filter и `exceptionFactory`, который превращает ошибки class-validator в `details[]` (7.2). `ParseIdPipe` — `id` из пути, целое 1…2147483647 в десятичной записи без знака и ведущих нулей, иначе 400 с `details` (7.1). Глобальный `ValidationPipe` параметры пути не приводит к числу (`ApiValidationPipe`), иначе `ParseIdPipe` видел бы 1000 вместо «1e3». `orNotFound()` — ошибку Prisma P2025 у `update` и `delete` с `where: { id, userId }` превращает в 404; `create` задачи передаёт ему P2003 (список удалили между проверкой и вставкой). `ApiValidationPipe` до преобразования проверяет глубину тела и query без рекурсии: больше 10 уровней — 400, иначе `class-transformer` переполнял стек. `@MaxTextLength()` — длина по `String.length`, как у `Validators.maxLength` на фронтенде (spec 5), вместо `@MaxLength()` |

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
- **Текущий пользователь.** `JwtAuthGuard` вызывает `SessionService.authenticate()`: проверка JWT из cookie, загрузка пользователя по `sub` и проверка, что JWT выпущен не раньше, чем создан пользователь. Не прошло — 401 (7.1). Контроллеры получают пользователя через `@CurrentUser()`.
- **Дата.** «Сегодня» — только `Clock.today()`. Тесты подменяют `Clock` через `overrideProvider(Clock)`.
- **Ошибки.** REST-ошибки проходят через exception filter (7.2). Ошибки в сообщениях WebSocket не бросаются, а отправляются событием `error` (8.4), соединение остаётся открытым.

### 2.4. Вход (F1)

```
GET /api/auth/google ──> стратегия: state и PKCE verifier в cookie todo_oauth_google ──> Google
GET /api/auth/google/callback ──> проверка state, cookie удаляется ──> обмен code на токен
  ──> профиль ──> UsersService.upsertFromProvider ──> SessionService ставит todo_session
  ──> redirect FRONTEND_URL
  при ошибке ──> redirect /login?error=oauth_failed
```

GitHub устроен так же, но без PKCE. Email — основной подтверждённый из `GET /user/emails`: стратегия создаётся с `allRawEmails: true`, иначе `passport-github2` берёт основной адрес без проверки `verified` (6).

### 2.5. WebSocket (F5)

Каждое соединение хранит своё состояние: `userId`, таймер и id из последней отправки. Gateway ведёт словарь «`userId` → открытые соединения».

- **Подключение:** в `handleConnection` проверить `Origin`, затем cookie через `SessionService.authenticate()` — ту же проверку, что у `JwtAuthGuard`; при ошибке закрыть с кодом 4401. Cookie разбирает `session-cookie.ts`: `cookie-parser` на запрос подключения не действует. Иначе зарегистрировать соединение, отправить `subscribed` и набор с `reason: "connect"` и запустить таймер с интервалом из настроек пользователя.
- **Сообщения без `@SubscribeMessage` (F5).** Обработчик `message` вешается на сокет вручную, только после проверки при подключении (`ws-messages.ts` разбирает и проверяет сообщение DTO class-validator). Глобальные `JwtAuthGuard` и `ApiExceptionFilter` рассчитаны на HTTP и на сообщения не действуют, поэтому не меняются; сообщение до проверки обработать нельзя. Каждый обработчик сам ловит свои ошибки, иначе исключение в обработчике сокета уронило бы процесс. ~~Замечание F1: обработать `context.getType() === 'ws'` в `JwtAuthGuard`~~ — не нужно без `@SubscribeMessage`.
- **Тик таймера:** пересчитать набор и отправить, только если набор id изменился. Тик — отдельный метод; `tickAll()` проходит по всем соединениям, тесты могут вызвать его напрямую, не дожидаясь интервала (10.3).
- **`subscribe`:** сохранить настройки через `UsersService`. Во всех соединениях пользователя перезапустить таймер и отправить `subscribed` и набор (8.3).
- **`ack`:** оставить только id из текущего набора пользователя, сохранить `NotificationAck`, отправить набор во все соединения пользователя.
- **Отключение:** остановить таймер и убрать соединение из словаря.
- **Пределы (замечания M1 и M2 `security-reviewer` в F5).** Сообщения соединения идут через очередь-цепочку промисов (`queue`), вместе с первыми сообщениями после подключения и тиками таймера (набор по таймеру не вклинится между ответами, а тесты проверяют «ничего не пришло» пробным сообщением без пауз): `better-sqlite3` выполняет запросы в главном потоке, и параллельный поток сообщений тормозил бы сервер для всех. Больше 10 сообщений в очереди или больше 10 соединений у пользователя — закрытие с `1008`; больше 1 МБ в буфере отправки — `terminate()`.

---

## 3. Фронтенд

Standalone-компоненты, без Zone.js, состояние — на сигналах (2).

### 3.1. Структура

```
core/       AuthService (auth.service.ts) — user (signal), loadMe() для
              provideAppInitializer, logout(), clear()
            authGuard, guestGuard (auth.guards.ts); errorInterceptor
              (error.interceptor.ts) — 401 → /login, иначе toast; запросы с
              меткой SKIP_ERROR_HANDLING (http-context.ts) не трогает
            NotificationsSocket (notifications-socket.ts) — WebSocket,
              переподключение 1, 2, 4 … 30 с, signals status, notifications,
              settings; batches (Observable: каждый набор с reason, для
              toast); subscribe(), ack(), 4401 → /login; WEB_SOCKET_FACTORY —
              подмена WebSocket в тестах; подключает и отключает Shell
            ListsStore (lists.store.ts) — lists, loading, loaded, error; load,
              refresh (без полосы загрузки, ради счётчиков), createSampleData,
              create, rename, remove, reset; загружает и сбрасывает Shell
            dates.ts — YYYY-MM-DD ↔ Date по локальным компонентам, formatDueDate
            form-errors.ts — applyServerErrors, errorText, validationDetails
            даты — Date ↔ YYYY-MM-DD по локальным компонентам
layout/     ShellComponent — шапка (ConnectionStatus, NotificationBell,
              UserMenu), MatSidenav (side, < 768px — over), router-outlet;
              отдельного AppHeader нет — шапка из трёх элементов
            UserMenu — аватар, имя, меню с Logout
            ConnectionStatus — Connecting… / Live / Reconnecting…, role="status"
            ListsSidebar — «All tasks» и свой список ссылок (не mat-nav-list: кнопка меню внутри
              ссылки недопустима), New list, меню Rename / Delete
            ListDialog (New list и Rename), openListDialog()
features/   auth/LoginPage
            lists/HomePage — `/`: переход на первый список или пустое состояние
            tasks/TasksApi — create, update, remove; tasksUrl для httpResource
            tasks/task-query.ts — фильтры из адреса и обратно, параметры API
            tasks/TaskListPage — `/lists/:listId` и `/tasks` («All tasks», F4;
              режим — `data.mode` маршрута, query его не перекроет),
              задачи через httpResource;
              TaskFilters; TaskItem (строка или карточка, в «All tasks» —
              с названием списка); TaskDialog (в «All tasks» — с выбором списка)
            notifications/NotificationBell — кнопка с MatBadge, панель на
              CdkConnectedOverlay; NotificationPanel — группы, Mark as read,
              Mark all as read, настройки (MatSlideToggle, MatSelect);
              NotificationToasts — правила toast (9.5), очередь MatSnackBar;
              notification-text.ts — сводка и подписи
shared/ui/  EmptyState — четыре пустых состояния (9.6), уровень заголовка
              задаётся (на странице без h1 — h1)
            ConfirmDialog — подтверждение удаления на MatDialog, openConfirmDialog()
```

### 3.2. Потоки данных

- **Вход.** `provideAppInitializer` вызывает `AuthService.loadMe()` до первой навигации. Guard'ы читают сигнал `user` (6, 9.1).
- **Маршруты.** Все экраны грузятся лениво (`loadComponent`): с F2 начальный бандл иначе превышал бюджет сборки (500 кБ).
- **Списки.** `ListsStore` — единственный источник списков. Его читают боковая панель, `HomePage`, `TaskListPage`, а также `TaskItem` и `TaskDialog` в «All tasks», где название списка ищется по `listId`.
- **URL API — только из числовых id.** `TaskListPage` и остальные экраны строят адреса запросов (`/api/lists/${id}/tasks` и т. п.) из числового `id` списка из `ListsStore` или проверенного параметра (`/^[1-9]\d*$/`), а не из сырого параметра маршрута: Angular декодирует `%2F`, и ссылка вида `/lists/..%2Fsample-data` увела бы запрос с cookie пользователя на другой путь API (замечание `security-reviewer` в F2).
- **Задачи.** `TaskListPage` получает `listId` (его нет в «All tasks») и фильтры из маршрута и query-параметров и загружает задачи при каждом изменении. Источник фильтров — адрес: `TaskFilters` сообщает новые фильтры, страница пишет их в query-параметры (`replaceUrl`), запрос строится из разобранных inputs. Пока грузится выдача по новым фильтрам, видна прежняя выдача того же списка (`visibleTasks`): `httpResource` при смене параметров сбрасывает значение. После создания, изменения или удаления задачи перезагружает задачи и `ListsStore`, чтобы обновились счётчики в боковой панели.
- **Уведомления.** `NotificationsSocket` подключается, когда появился пользователь, и отключается при выходе. Колокольчик и панель читают сигнал `notifications`, `NotificationToasts` сравнивает новый набор с уже показанными id.
- **Ошибки.** Запросы диалогов помечаются `INLINE_VALIDATION_ERRORS` (`core/http-context.ts`): на 400 с `details` interceptor не показывает toast, а диалог ставит ошибки у полей через `applyServerErrors()` (`core/form-errors.ts`). Тексты ошибок — `computed` от `control.events`: события приходят и при вводе, и при `setErrors` с ошибкой сервера (9.3, 9.6).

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
  - Фейковые таймеры — `vi.useFakeTimers()`. `nock` перехватывает модули `http`/`https` Node — проверено в F1: обмен кода и профиль у Google и GitHub подменяются без дополнительной настройки. Библиотека `oauth` передаёт токен Google в query-параметре `access_token`, а GitHub — в заголовке `Authorization`.
  - Тестам F2–F5 вход не нужен: `createSession(app)` из `test/helpers/session.ts` создаёт пользователя и cookie сессии, `createTestApp()` из `test/helpers/app.ts` собирает приложение как `main.ts`.
- **Проверено в F2:** `better-sqlite3` включает внешние ключи SQLite по умолчанию (`PRAGMA foreign_keys` = 1), поэтому `onDelete: Cascade` работает и через адаптер Prisma: удаление пользователя удаляет его списки. На это опирается каскад задач в F3.
- **Другое, что пригодится дальше:**
  - `ng serve` берёт `PORT` из окружения поверх любых настроек порта — переменную не задавать в окружении (README);
  - `shared/` подключается как пакет только с условием `types`: `nest build` его не собирает и за `rootDir` не выходит;
  - npm 10 иногда не пересчитывает версию, уже записанную в lock-файле (`invalid` в `npm ls`), — помогает `npm update <пакет>` или удаление устаревших записей из lock и повторный `npm install`.
