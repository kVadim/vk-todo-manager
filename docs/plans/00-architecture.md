# Architecture

How the code is split into modules and components and how they connect. What the application does and why is in [spec.md](../spec.md); its sections are given here in parentheses. This file was written in step 4, before the skeleton (2026-11-23). When a feature changes the design, this file is updated together with the code.

---

## 1. Overview

```
Browser ──> :4200  Angular dev server ──proxy /api, /ws──> :3000  NestJS ──> Prisma ──> SQLite
                   frontend/                                       backend/
                        └──────────── import type ── shared/ ── import type ───┘
```

- The browser talks only to `:4200`, and the OAuth callback URLs point there too. The cookie is set for this origin, so no CORS is needed (3, 11).
- `shared/` contains only types. Both apps import it with `import type`, so `shared/` needs no build of its own (section 4 below).

---

## 2. Backend

### 2.1. Modules

| Module | Contents |
|---|---|
| `AppModule`, `configureApp()` | Env validation at startup. Global `APP_FILTER` (error format 7.2) and `APP_PIPE` (`ValidationPipe` with `whitelist` and `forbidNonWhitelisted`); the global `APP_GUARD` (JWT) is declared in `AuthModule`, next to its dependencies. `configureApp(app)` sets the `/api` prefix, `WsAdapter`, cookie-parser, the `Origin` check for state-changing requests (`common/origin-check.ts`, 403 for a foreign `Origin`) and Swagger at `/api/docs`. Both `main.ts` and the e2e tests call it, so the tests run through the same setup as the app. `main.ts` listens on `127.0.0.1` only |
| `PrismaModule` (global) | `PrismaService` with the `@prisma/adapter-better-sqlite3` adapter |
| `ClockModule` (global) | Abstract class `Clock` with `today(): string`, which is also the DI token. `SystemClock` takes the server's local date (7.1). Helpers for `YYYY-MM-DD` dates such as `addDays`, used by the `due` filter, notifications and sample data |
| `AuthModule` | `AuthController` (6). Google and GitHub strategies, a custom store for `state` and the PKCE verifier in the signed cookie `todo_oauth_<provider>`. On a failed sign-in `GoogleAuthGuard` and `GithubAuthGuard` do not throw 401 but leave `request.user = null`, and the controller redirects to `/login?error=oauth_failed`. `SessionService` signs the JWT, sets and clears the `todo_session` cookie, and `authenticate()` returns the user from the cookie; the module exports it for test login and the gateway. Global `JwtAuthGuard` (`APP_GUARD`), `@Public()` and `@CurrentUser()` decorators |
| `TestLoginModule` | `POST /api/auth/test-login`. Registered in `AppModule` through `ConditionalModule.registerWhen()` only if `AUTH_TEST_LOGIN=true` and `NODE_ENV` is not `production`; otherwise the route does not exist at all |
| `UsersModule` | `UsersService`: upsert by (`provider`, `providerUserId`), lookup by id, saving notification settings |
| `ListsModule` | List CRUD (7.3). The `taskCount` and `openTaskCount` counters come from one `task.groupBy` by (`listId`, `status`) for all lists of the user: `_count` cannot hold two counters of the same relation. `findOwned(userId, listId)` is the shared owner check, 404 for another user's list |
| `TasksModule` | `/lists/:listId/tasks`, `/tasks` ("All tasks", F4) and `/tasks/:id`. Both list queries go through one `find()` method with an optional `listId` (7.4): status, priority and due date are a Prisma condition (`taskWhere()`, everything combined with `AND`), the substring match is done in code (`searchMatcher()`) because Prisma turns `contains` into `LIKE` without escaping `%` and `_`. The service fills `searchText` (`toSearchText()`) on every save, takes the task's `userId` from the checked list and sorts the result in code (`compareTasks()`). In DTOs `null` is allowed only in `dueDate`: the other fields use `@ValidateIf(isPresent)` instead of `@IsOptional()`; the date uses `@IsCalendarDate()`. Query parameters use `TaskQueryDto` (`search`, `status`, `priority`, `due`), so the global pipe answers 400 to invalid, repeated and unknown parameters |
| `SampleDataModule` | `POST /api/sample-data` (7.3). Creates the data through `ListsService` and `TasksService` so `searchText` and the checks are not bypassed. Due dates are computed from `Clock.today()` with `addDays`. If the user already has lists, 409 |
| `NotificationsModule` | `NotificationsService` computes the notification set (`toNotifications()`, a pure function of the rules) and handles `ack` (8.2). `NotificationsGateway` handles `/ws` connections (8.1, 8.3) |
| `common/` | Exception filter and an `exceptionFactory` that turns class-validator errors into `details[]` (7.2). `ParseIdPipe`: the path `id` must be an integer 1…2147483647 in decimal without a sign or leading zeros, otherwise 400 with `details` (7.1). The global `ValidationPipe` does not convert path parameters to numbers (`ApiValidationPipe`), otherwise `ParseIdPipe` would see 1000 instead of "1e3". `orNotFound()` turns Prisma error P2025 from `update` and `delete` with `where: { id, userId }` into 404; task `create` passes P2003 to it (the list was deleted between the check and the insert). Before transformation `ApiValidationPipe` checks the depth of the body and query without recursion: more than 10 levels is 400, otherwise `class-transformer` overflowed the stack. `@MaxTextLength()` measures length with `String.length`, like `Validators.maxLength` on the frontend (spec 5), instead of `@MaxLength()` |

### 2.2. Dependencies

```
AuthModule ──────────> UsersModule
TasksModule ─────────> ListsModule (findOwned), ClockModule
SampleDataModule ────> ListsModule, TasksModule, ClockModule
NotificationsModule ─> AuthModule (SessionService), UsersModule, ClockModule
all services ────────> PrismaModule
```

There are no reverse dependencies. In particular, `TasksModule` knows nothing about the WebSocket: notifications are recomputed only by the timer (8.3).

### 2.3. Cross-cutting rules

- **Owner.** Every method of the list, task and acknowledgement services takes `userId` as its first argument and filters by it. Another user's or a missing resource is a `NotFoundException`, that is 404 (7.1).
- **Current user.** `JwtAuthGuard` calls `SessionService.authenticate()`: it verifies the JWT from the cookie, loads the user by `sub` and checks that the JWT was issued no earlier than the user was created. If any check fails, 401 (7.1). Controllers get the user through `@CurrentUser()`.
- **Date.** "Today" comes only from `Clock.today()`. Tests replace `Clock` with `overrideProvider(Clock)`.
- **Errors.** REST errors go through the exception filter (7.2). Errors in WebSocket messages are not thrown but sent as an `error` event (8.4), and the connection stays open.

### 2.4. Sign-in (F1)

```
GET /api/auth/google ──> strategy: state and PKCE verifier in cookie todo_oauth_google ──> Google
GET /api/auth/google/callback ──> state check, cookie cleared ──> code exchanged for a token
  ──> profile ──> UsersService.upsertFromProvider ──> SessionService sets todo_session
  ──> redirect FRONTEND_URL
  on error ──> redirect /login?error=oauth_failed
```

GitHub works the same way, without PKCE. The email is the primary verified one from `GET /user/emails`: the strategy is created with `allRawEmails: true`, otherwise `passport-github2` takes the primary address without checking `verified` (6).

### 2.5. WebSocket (F5)

Each connection keeps its own state: `userId`, a timer and the ids from the last send. The gateway keeps a map "`userId` → open connections".

- **Connect:** in `handleConnection` check `Origin`, then the cookie through `SessionService.authenticate()`, the same check as in `JwtAuthGuard`; on failure close with code 4401. The cookie is parsed by `session-cookie.ts`: `cookie-parser` does not run on the upgrade request. Otherwise register the connection, send `subscribed` and the set with `reason: "connect"`, and start the timer with the interval from the user's settings.
- **Messages without `@SubscribeMessage` (F5).** The `message` handler is attached to the socket by hand, only after the connection check (`ws-messages.ts` parses the message and validates it with class-validator DTOs). The global `JwtAuthGuard` and `ApiExceptionFilter` are built for HTTP and do not apply to messages, so they stay unchanged; a message cannot be handled before the check. Each handler catches its own errors, otherwise an exception in a socket handler would crash the process. ~~F1 note: handle `context.getType() === 'ws'` in `JwtAuthGuard`~~ — not needed without `@SubscribeMessage`.
- **Timer tick:** recompute the set and send it only if the set of ids changed. The tick is a separate method; `tickAll()` goes through all connections, and tests can call it directly without waiting for the interval (10.3).
- **`subscribe`:** save the settings through `UsersService`. In every connection of the user restart the timer and send `subscribed` and the set (8.3).
- **`ack`:** keep only ids from the user's current set, save `NotificationAck`, send the set to every connection of the user.
- **Disconnect:** stop the timer and remove the connection from the map.
- **Limits (findings M1 and M2 of `security-reviewer` in F5).** A connection's messages go through a promise-chain queue (`queue`), together with the first messages after connecting and the timer ticks (a timer set cannot slip in between replies, and tests check "nothing arrived" with a probe message instead of pauses): `better-sqlite3` runs queries on the main thread, and a parallel stream of messages would slow the server down for everyone. More than 10 queued messages or more than 10 connections per user closes with `1008`; more than 1 MB in the send buffer calls `terminate()`.

---

## 3. Frontend

Standalone components, no Zone.js, state in signals (2).

### 3.1. Structure

```
core/       AuthService (auth.service.ts) — user (signal), loadMe() for
              provideAppInitializer, logout(), clear()
            authGuard, guestGuard (auth.guards.ts); errorInterceptor
              (error.interceptor.ts) — 401 → /login, otherwise a toast;
              leaves requests marked SKIP_ERROR_HANDLING (http-context.ts) alone
            NotificationsSocket (notifications-socket.ts) — WebSocket,
              reconnect after 1, 2, 4 … 30 s, signals status, notifications,
              settings; batches (Observable: every set with its reason, for
              toasts); subscribe(), ack(), 4401 → /login; WEB_SOCKET_FACTORY —
              replaces WebSocket in tests; Shell connects and disconnects it
            ListsStore (lists.store.ts) — lists, loading, loaded, error; load,
              refresh (no progress bar, for the counters), createSampleData,
              create, rename, remove, reset; Shell loads and resets it
            dates.ts — YYYY-MM-DD ↔ Date from local date parts, formatDueDate
            form-errors.ts — applyServerErrors, errorText, validationDetails
layout/     ShellComponent — header (ConnectionStatus, NotificationBell,
              UserMenu), MatSidenav (side, < 768px — over), router-outlet;
              no separate AppHeader: the header has three items
            UserMenu — avatar, name, menu with Logout
            ConnectionStatus — Connecting… / Live / Reconnecting…, role="status"
            ListsSidebar — "All tasks" and its own list of links (not mat-nav-list:
              a menu button inside a link is invalid), New list, Rename / Delete menu
            ListDialog (New list and Rename), openListDialog()
features/   auth/LoginPage
            lists/HomePage — `/`: go to the first list or show the empty state
            tasks/TasksApi — create, update, remove; tasksUrl for httpResource
            tasks/task-query.ts — filters from the address and back, API parameters
            tasks/TaskListPage — `/lists/:listId` and `/tasks` ("All tasks", F4;
              the mode comes from the route's `data.mode`, a query cannot override it),
              tasks through httpResource;
              TaskFilters; TaskItem (row or card, with the list name in
              "All tasks"); TaskDialog (with a list select in "All tasks")
            notifications/NotificationBell — button with MatBadge, panel on
              CdkConnectedOverlay; NotificationPanel — groups, Mark as read,
              Mark all as read, settings (MatSlideToggle, MatSelect);
              NotificationToasts — toast rules (9.5), MatSnackBar queue;
              notification-text.ts — summary and labels
shared/ui/  EmptyState — the four empty states (9.6), configurable heading
              level (h1 on a page without its own h1)
            ConfirmDialog — delete confirmation on MatDialog, openConfirmDialog()
```

### 3.2. Data flows

- **Sign-in.** `provideAppInitializer` calls `AuthService.loadMe()` before the first navigation. The guards read the `user` signal (6, 9.1).
- **Routes.** All screens are loaded lazily (`loadComponent`): from F2 on, the initial bundle otherwise went over the build budget (500 kB).
- **Lists.** `ListsStore` is the only source of lists. The sidebar, `HomePage`, `TaskListPage`, and `TaskItem` and `TaskDialog` in "All tasks" (where the list name is looked up by `listId`) read it.
- **API URLs only from numeric ids.** `TaskListPage` and the other screens build request URLs (`/api/lists/${id}/tasks` and so on) from the numeric list `id` in `ListsStore` or a checked parameter (`/^[1-9]\d*$/`), never from the raw route parameter: Angular decodes `%2F`, and a link like `/lists/..%2Fsample-data` would send a request with the user's cookie to another API path (`security-reviewer` finding in F2).
- **Tasks.** `TaskListPage` gets `listId` (absent in "All tasks") and the filters from the route and query parameters and loads the tasks on every change. The address is the source of the filters: `TaskFilters` reports new filters, the page writes them to the query parameters (`replaceUrl`), and the request is built from the parsed inputs. While results for new filters load, the previous results of the same list stay visible (`visibleTasks`): `httpResource` resets its value when the parameters change. After a task is created, changed or deleted, the page reloads the tasks and `ListsStore` so the sidebar counters update.
- **Notifications.** `NotificationsSocket` connects when a user appears and disconnects on sign-out. The bell and the panel read the `notifications` signal; `NotificationToasts` compares a new set with the ids already shown.
- **Errors.** Dialog requests are marked with `INLINE_VALIDATION_ERRORS` (`core/http-context.ts`): on a 400 with `details` the interceptor shows no toast, and the dialog sets the errors on its fields with `applyServerErrors()` (`core/form-errors.ts`). Error texts are a `computed` of `control.events`: events arrive both on input and on `setErrors` with a server error (9.3, 9.6).

---

## 4. `shared/`

Types only, no code:

- API responses: user, list, task, error 7.2;
- `TaskStatus`, `TaskPriority`, `DueFilter`, `NotificationType`;
- WebSocket messages: `ClientMessage` (`subscribe`, `ack`) and `ServerMessage` (`notifications`, `subscribed`, `error`).

The arrays of allowed values for `@IsIn` and the select options live in the backend and the frontend. The compiler checks that they match the types through `satisfies readonly TaskStatus[]`.

---

## 5. Verified in F0

- **Prisma 7.10.** Confirmed, with corrections:
  - the config is named `prisma7.config.ts`: Prisma 7.10 looks for it first and treats `prisma.config.ts` as the old name;
  - the adapter is required: `PrismaService` creates `PrismaBetterSqlite3({ url })`;
  - `.env` is not loaded by itself, so the config starts with `import 'dotenv/config'`; environment variables take priority over `.env`;
  - `migrate dev` does not run `generate`: `npm run db:migrate` is `migrate deploy` + `generate`, and the backend's `postinstall` also runs `generate`;
  - the `prisma-client` generator writes the client to `backend/src/generated/prisma` (git-ignored);
  - `file:./dev.db` points to the same file in `backend/` for the CLI and the app: both run from that folder.
- **Test runner: Vitest** (the Nest 12 ESM template), version 5.1 in both apps: with Vitest 4.1 from the template npm 10 fails.
  - E2e files run one by one through `fileParallelism: false` in `vitest.config.e2e.ts`.
  - The test database `test.db` is recreated in `globalSetup`; test variables are set in `test.env` and take priority over `.env`.
  - Fake timers: `vi.useFakeTimers()`. `nock` intercepts Node's `http`/`https` modules, verified in F1: the code exchange and the profile of Google and GitHub are replaced without extra setup. The `oauth` library sends Google's token in the `access_token` query parameter and GitHub's in the `Authorization` header.
  - Tests of F2–F5 need no sign-in: `createSession(app)` from `test/helpers/session.ts` creates a user and a session cookie, and `createTestApp()` from `test/helpers/app.ts` builds the app like `main.ts`.
- **Verified in F2:** `better-sqlite3` turns SQLite foreign keys on by default (`PRAGMA foreign_keys` = 1), so `onDelete: Cascade` works through the Prisma adapter too: deleting a user deletes their lists. The task cascade in F3 relies on this.
- **Other things that will be useful later:**
  - `ng serve` takes `PORT` from the environment over any port setting, so do not set the variable in the environment (README);
  - `shared/` is linked as a package with only the `types` condition: `nest build` does not build it and does not go beyond `rootDir`;
  - npm 10 sometimes does not recompute a version already recorded in the lock file (`invalid` in `npm ls`); `npm update <package>` or removing the stale entries from the lock and running `npm install` again helps.
