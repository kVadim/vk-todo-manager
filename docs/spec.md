# Personal To-Do Manager — specification

Application requirements, stack and decisions. The step-by-step plan and the history of the work are in [implementation-plan.md](implementation-plan.md).

- **Source of requirements**: the original task in [requirements.md](requirements.md). The work is accepted against it. If the spec disagrees with it, the original is right and the spec must be fixed.
- **The spec adds** what the task does not contain: the stack, the structure, the data model, the API, the WebSocket protocol and the decisions the task leaves to the developer.
- Package versions were checked against npm on 2026-11-21.

---

## 1. Product

**Scenario.** A user keeps personal tasks in several projects: plans them, sets priorities and due dates, and quickly sees what needs attention today and this week.

**Main rules**

- Many users; each sees only their own data.
- No sharing: no invitations, no public links, no shared lists.
- Sign-in only through SSO: Google and GitHub.
- The app runs locally following the README.

**MVP includes**

- sign-in with Google and GitHub, sign-out, the session survives a page reload;
- lists (projects): create, rename, delete;
- tasks: create, edit, delete, quick status change;
- search and filters by status, priority and due date, within a list and across all lists at once ("All tasks");
- WebSocket notifications about overdue tasks and tasks due soon;
- sample data on a button press;
- automated tests, README, API description in Swagger.

**Not included**

- sharing and account linking: one person signed in through Google and through GitHub has two different accounts;
- dark theme and localization: the UI is light only and in English;
- Docker: the developer's machine does not have it, and the README says so;
- deployment, moving a task to another list, subtasks, attachments, drag-and-drop sorting, pagination.

---

## 2. Stack

| Layer | Technology | Version |
|---|---|---|
| Runtime | Node.js 22 LTS, npm workspaces | ≥ 22.22.3 |
| Frontend | Angular: standalone components, no Zone.js, signals | 22.3 |
| UI library | Angular Material (Material 3), `@angular/cdk`, Material Icons (the `material-icons` package) | 22.3 |
| Styles | SCSS with BEM, Material system tokens (`--mat-sys-*`) | — |
| Backend | NestJS, the Nest CLI 12 ESM template | 12.6 |
| WebSocket | `@nestjs/websockets` + `@nestjs/platform-ws` (`WsAdapter`): plain WebSocket, not Socket.IO | 12.6 |
| Validation | `class-validator`, `class-transformer`, global `ValidationPipe` | — |
| API description | `@nestjs/swagger`, Swagger UI at `/api/docs` | — |
| Database | SQLite, a file in the backend folder | — |
| ORM | Prisma + `@prisma/adapter-better-sqlite3` | 7.10 |
| Sign-in | `@nestjs/passport`, `passport-google-oauth20` (OAuth 2.0 with OpenID Connect scopes), `passport-github2`, `@nestjs/jwt` | — |
| Backend tests | Vitest (from the Nest CLI ESM template), `supertest`, the `ws` client | 5.1 |
| Frontend tests | Vitest (the Angular CLI default) | — |
| Code quality | Backend: oxlint from the Nest template (with type-aware checks); frontend: ESLint (angular-eslint); Prettier: one config for the whole repository | — |

**Why NestJS.** TypeScript across the whole project. It is structured like Angular: modules, DI, decorators, guards, pipes. One set of tools and shared types for the frontend and the backend.

**Important**

- **Node.js 22, at least 22.22.3.** Angular CLI 22 requires `^22.22.3 || ^24.15.0 || >=26`. Development runs on the latest 22 (22.23.5): it also suits the developer's other Node 22 projects, so there is no need to switch versions. `.nvmrc` says `22`, and `engines` in the root `package.json` says `^22.22.3 || ^24.15.0`, so a reviewer can also run the project on Node 24.
- **Prisma strictly 7.x.** The npm `latest` tag currently points to `8.0.0-rc.34`. Install `prisma@7` and `@prisma/client@7`.
- **TypeScript `~6.0`.** Angular 22.3 requires `>=6.0 <6.1`, while the npm `latest` tag is already 7.x. The version is pinned in every part.
- **Vitest 5 in both apps.** The Nest 12 template installs Vitest 4.1, but npm 10 (shipped with Node 22) fails on its peer dependencies with the error `Cannot read properties of null (reading 'edgesOut')`. Vitest 5 installs without errors, and Angular 22.3 supports it.
- **Angular Material, not PrimeNG.** From version 22, PrimeNG, its `@primeuix/themes` 3.x themes and PrimeIcons 8.x are distributed under the commercial PrimeUI license: a license key is needed, even the free Community one, renewed every year. PrimeNG 21 is still MIT but works only with Angular 21. Angular Material is MIT, made by the Angular team, with versions matching Angular. `@angular/cdk` is installed in the same version as `@angular/material`.
- **Icons are local.** The Material Icons font from the `material-icons` npm package (Apache-2.0) goes into the build, so the app needs no access to Google Fonts. The text font is the system one (`system-ui`).
- **`better-sqlite3` is a native module.** npm downloads a prebuilt binary. If it fails to download (for example, behind a proxy), Visual Studio Build Tools are needed. To be checked in F0.

---

## 3. Repository structure

```
vk-todo-manager/
├── package.json        npm workspaces and shared scripts
├── .nvmrc              22
├── frontend/           Angular, dev server :4200
├── backend/            NestJS, :3000
│   ├── prisma/         schema.prisma and migrations
│   ├── .env            secrets, git-ignored
│   └── .env.example
├── shared/             shared TypeScript types: DTOs and WebSocket messages, types only
└── docs/               requirements.md, spec.md, implementation-plan.md, plans/
```

The SQLite database file is git-ignored.

**Commands from the root**

| Command | What it does |
|---|---|
| `npm install` | Installs the dependencies of all parts |
| `npm run db:migrate` | Creates or updates the database from the migrations |
| `npm run dev` | Runs the backend in watch mode and the frontend at the same time |
| `npm run test` | Backend and frontend tests |
| `npm run lint` | ESLint over the whole project |
| `npm run typecheck` | Type checking of both apps |
| `npm run build` | Builds both apps |

The Angular dev server proxies `/api` and `/ws` (with `ws: true`) to `http://127.0.0.1:3000`. For the browser the whole app lives at `http://localhost:4200`: the cookie is shared and no CORS is needed. The backend listens on `127.0.0.1` only, so it is not visible from the local network. The dev server adds the headers `Content-Security-Policy: frame-ancestors 'none'` (the app cannot be shown in a frame on another site) and `X-Content-Type-Options: nosniff`; the backend does not send `X-Powered-By`.

---

## 4. Key decisions

| # | Question | Decision | Why |
|---|---|---|---|
| 1 | Backend | NestJS | See section 2 |
| 2 | Database | SQLite, no Docker | Nothing to install |
| 3 | Session | JWT in an HttpOnly cookie, no server-side sessions | The session is not lost when the server restarts in watch mode; the cookie goes both with HTTP requests and with the WebSocket upgrade |
| 4 | Deleting a list | Deletes its tasks in a cascade. Before deleting, the UI asks for confirmation and shows the number of tasks | Fewer steps for the user. The task allows either option |
| 5 | Another user's resource | 404, as if it did not exist | Does not reveal that such an id exists |
| 6 | Task due date | Optional, a date only, `YYYY-MM-DD`, no time | Not every task has a due date. A date without time does not shift across time zones |
| 7 | "Today" | In the server's time zone; the `TZ` variable can set it | The app runs locally, the server and the browser are in the same time zone |
| 8 | Client → server messages | Both: `subscribe` (notification settings) and `ack` (read) | `subscribe` changes what the server sends and how often; `ack` removes a notification for good |
| 9 | Check interval | 60 seconds by default; the user picks 30 s, 1 min or 5 min | The task leaves the choice to the developer |
| 10 | Sample data | `POST /api/sample-data` and a button in the empty state | A reviewer needs no separate scripts |
| 11 | Search and filters | Within the selected list or across all lists as "All tasks". Case-insensitive search, Cyrillic included | A list is for working on one project. "All tasks" answers the question from the task's scenario: what needs attention today and this week across all projects. Case: see 7.4 |
| 12 | Theme and language | Light theme only, English UI | The language of the task, less work |
| 13 | Docker | Not provided. The README notes that Docker is not available on the developer's machine | Allowed by the task |

---

## 5. Data model

Prisma and SQLite. All ids are auto-incremented integers. Every table has `createdAt` and `updatedAt`.

**User**

| Field | Type | Rules |
|---|---|---|
| `id` | Int | Primary key |
| `provider` | String | `google` or `github` |
| `providerUserId` | String | The provider's id: `sub` for Google, `id` for GitHub |
| `email` | String? | If the provider returned it |
| `displayName` | String | — |
| `avatarUrl` | String? | — |
| `notifyOverdue` | Boolean | `true` by default |
| `notifyDueSoon` | Boolean | `true` by default |
| `notifyIntervalSec` | Int | 30, 60 or 300, 60 by default |

The unique pair is (`provider`, `providerUserId`). The email is not unique and is not used for identification: GitHub may not return it.

**List**

| Field | Type | Rules |
|---|---|---|
| `id` | Int | Primary key |
| `userId` | Int | Reference to User, cascade delete |
| `name` | String | 1–100 characters after trimming whitespace |

**Task**

| Field | Type | Rules |
|---|---|---|
| `id` | Int | Primary key |
| `listId` | Int | Reference to List, cascade delete |
| `userId` | Int | Reference to User. Duplicates the list owner so every query filters by `userId` directly |
| `title` | String | 1–200 characters after trimming whitespace |
| `description` | String | Up to 5000 characters, an empty string by default |
| `status` | String | `TODO`, `IN_PROGRESS` or `DONE`, `TODO` by default |
| `priority` | String | `LOW`, `MEDIUM` or `HIGH`, `MEDIUM` by default |
| `dueDate` | String? | `YYYY-MM-DD` |
| `searchText` | String | `title` and `description` in lower case (`toLowerCase()`: the result does not depend on the machine's locale). The service fills the field on every task create and update. The field exists from the first `Task` migration (F3): SQLite `lower()` lowercases only Latin letters, so it cannot be filled by an SQL migration |

Indexes: (`userId`, `listId`) and (`userId`, `dueDate`). Status and priority are stored as strings and validated in DTOs, so the schema does not depend on enum support in SQLite. Dates in the `YYYY-MM-DD` format compare correctly as strings.

The length of `name`, `title` and `description` is counted in UTF-16 units (`String.length`), as in the frontend forms: an emoji usually takes two. Otherwise the API could save a text that the form would later reject.

**NotificationAck**: read notifications

| Field | Type | Rules |
|---|---|---|
| `id` | Int | Primary key |
| `userId` | Int | Reference to User, cascade delete |
| `taskId` | Int | Reference to Task, cascade delete |
| `type` | String | `overdue` or `due_soon` |
| `dueDate` | String | The task's due date at the time of the notification |

The unique combination is (`userId`, `taskId`, `type`, `dueDate`).

---

## 6. Authentication

**Sign-in**

1. The "Continue with Google" and "Continue with GitHub" buttons are plain links to `/api/auth/google` and `/api/auth/github`; the browser follows them as full page navigations.
2. The backend redirects the user to the provider. The `state` parameter is kept in a short-lived signed HttpOnly cookie and checked on the callback (CSRF protection). Google also uses PKCE, and its `code_verifier` is kept in the same cookie. By default Passport keeps `state` and PKCE in a server-side session (`req.session`), which we do not have, so the strategies get a custom store on this cookie (the `store` option).
   - The cookie is `todo_oauth_<provider>`, one per provider: signing in from two tabs does not interfere.
   - The value is a JWT (HS256, `JWT_SECRET`) with `state` and `code_verifier`, valid for 10 minutes. The flags are those of the session cookie, but with `Path=/api/auth`.
   - The callback clears the cookie whatever the outcome: it is single-use.
3. The callback `/api/auth/<provider>/callback` finds the user by the pair (`provider`, `providerUserId`) or creates a new one. The profile is updated on every sign-in.
4. The backend sets the session cookie and redirects to `FRONTEND_URL`.
5. On an error or if the user declines, a redirect to `/login?error=oauth_failed`; the sign-in page shows a message.

| | Google | GitHub |
|---|---|---|
| Protocol | OAuth 2.0 with the OpenID Connect scopes `openid email profile` through `passport-google-oauth20`; the profile comes from userinfo, the identifier is `sub` | OAuth 2.0, scopes `read:user user:email` |
| `providerUserId` | `sub` | `id`, as a string |
| `email` | `email` | The primary verified address from `GET /user/emails`, may be absent |
| `displayName` | `name`; if empty, `email`; if that is missing too, `Google user` | `name`; if empty, `login` |
| `avatarUrl` | `picture` | `avatar_url` |

**Session cookie**

- Name `todo_session`. The value is a JWT (HS256, `JWT_SECRET`) with the payload `{ "sub": <userId> }`, valid for 7 days.
- Flags: `HttpOnly`, `SameSite=Lax`, `Path=/`, plus `Secure` with `NODE_ENV=production`.
- `Max-Age` is 7 days, the same as the JWT lifetime: the session survives closing the browser.
- `Lax` and not `Strict`: with `Strict` the cookie with `state` would not reach the callback after the redirect from the provider's site.

**Endpoints**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/auth/google`, `/api/auth/github` | Start sign-in |
| GET | `/api/auth/google/callback`, `/api/auth/github/callback` | Finish sign-in |
| GET | `/api/auth/me` | The current user or 401 |
| POST | `/api/auth/logout` | Clear the cookie, response 204 |
| POST | `/api/auth/test-login` | Development only, see below |

The `/api/auth/me` response:

```json
{
  "id": 1,
  "provider": "github",
  "email": null,
  "displayName": "octocat",
  "avatarUrl": "https://avatars.githubusercontent.com/u/1"
}
```

The response has no notification settings: the client gets them over the WebSocket as a `subscribed` message right after connecting (8.3, 8.4). This is the only source, because the settings also change only over the WebSocket; a second source would go stale if they were changed in another tab (an F5 decision).

**Session after a page reload.** On startup the frontend calls `/api/auth/me` through `provideAppInitializer`. A 200 response means the user is signed in; a 401 means we show `/login`.

**Test login.** `POST /api/auth/test-login` with the body `{ "provider", "providerUserId", "displayName", "email"? }` creates the user and sets the cookie the same way as the real callback. The response is 200 with the same object as `/api/auth/me`.

- The endpoint is registered only if `AUTH_TEST_LOGIN=true` and `NODE_ENV` is not `production`. Otherwise it does not exist, response 404. When it is on, the backend logs a warning at startup.
- `providerUserId` must start with `test-`, otherwise 400. Real Google and GitHub users have numeric ids, so test login cannot open someone else's account.
- It is needed to check the UI in a browser through Playwright. The required SSO test does not use it (see section 10).

**Sign-out.** The frontend calls `/api/auth/logout`, closes the WebSocket and goes to `/login`. Then it posts `logout` to the `BroadcastChannel` `vk-todo-auth`: the other open tabs of the app clear the user, close their WebSocket and go to `/login` too, so a forgotten tab does not keep receiving notifications (an F7 decision).

---

## 7. REST API

### 7.1. General rules

- The `/api` prefix, JSON format. Every endpoint except sign-in requires the session cookie; without it the response is 401.
- The global guard checks the JWT from the cookie, that the user with the id from `sub` exists in the database, and that the JWT was issued no earlier than the user was created (`iat` is not less than `createdAt`). Otherwise 401. Without the last two checks, after the database is recreated and ids start from 1 again, an old cookie would open another user's data. Restoring a copy of the database is not covered: a cookie issued for a user of the replaced database passes the check if the restored copy has another user with the same id and an earlier `createdAt`. So after a restore `JWT_SECRET` must be changed (README says so). The sign-in endpoints are marked with the `@Public()` decorator.
- CSRF protection on top of `SameSite=Lax`: a `POST`, `PUT`, `PATCH` or `DELETE` request with an `Origin` header that does not match `FRONTEND_URL` gets 403 `FORBIDDEN`. The browser sends `Origin` with every such request; only non-browser clients (curl, tests) send none.
- Every query on lists, tasks and acknowledgements filters by the current user's `userId`. Another user's or a missing resource gives 404.
- A path `id` (`/api/lists/:id`, `/api/tasks/:id` and so on) is an integer from 1 to 2147483647 written in decimal digits without a sign or leading zeros. Otherwise 400 `VALIDATION_ERROR` with `details` for this parameter: `1e3`, `0x10`, `+1` and `007` are not accepted.
- `ValidationPipe` runs with `whitelist` and `forbidNonWhitelisted`: extra fields in a request give 400.
- Services get the current date only from the `Clock` provider (`today()` returns `YYYY-MM-DD`), never through `new Date()`. Tests replace `Clock`.
- `Clock.today()` builds the date from the server's local time, not through `toISOString()`: that gives the UTC date, and after midnight in Kyiv "today" would turn out to be yesterday.

### 7.2. Error format

A global exception filter brings all errors to one shape:

```json
{
  "statusCode": 400,
  "error": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": [
    { "field": "title", "message": "title must not be empty" }
  ]
}
```

| Code | `error` |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 401 | `UNAUTHORIZED` |
| 403 | `FORBIDDEN`: a request with a foreign `Origin` (7.1) |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT` |
| 500 | `INTERNAL_ERROR`: no stack trace or internal details |

Only validation errors have `details`. Broken JSON in the request body also gives 400 `VALIDATION_ERROR`, but without `details`; a body or query nested deeper than 10 levels gets the same answer. For rare 4xx statuses outside the table, `error` is the status name, for example `PAYLOAD_TOO_LARGE`.

### 7.3. Endpoints

| Method | Path | Body or parameters | Response |
|---|---|---|---|
| GET | `/api/lists` | — | 200: `[{ id, name, taskCount, openTaskCount }]` in creation order |
| POST | `/api/lists` | `{ name }` | 201: the created list |
| PATCH | `/api/lists/:id` | `{ name }` | 200: the changed list |
| DELETE | `/api/lists/:id` | — | 204; the list's tasks are deleted with it |
| GET | `/api/lists/:listId/tasks` | `search`, `status`, `priority`, `due` | 200: an array of tasks |
| GET | `/api/tasks` | `search`, `status`, `priority`, `due` | 200: tasks from all of the user's lists, the "All tasks" view |
| POST | `/api/lists/:listId/tasks` | `{ title, description?, status?, priority?, dueDate? }` | 201: the created task |
| PATCH | `/api/tasks/:id` | Any task fields | 200: the changed task |
| DELETE | `/api/tasks/:id` | — | 204 |
| POST | `/api/sample-data` | — | 201: the created lists. 409 if the user already has lists or their data is already being created |

- `openTaskCount` is the number of tasks not in `DONE`, the counter in the sidebar.
- `taskCount` is the number of all tasks, needed for the delete confirmation.
- The counters are in every response with lists: `GET`, `POST` (a new list has `0` and `0`) and `PATCH`.
- `dueDate` is a real calendar date `YYYY-MM-DD`: `2026-02-30`, `2026-13-01` and `1/12/2026` give 400. `description` is stored as is, without trimming whitespace.
- `PATCH /api/tasks/:id`: `dueDate: null` clears the due date. `null` in `title`, `description`, `status` or `priority` gives 400 (in `POST` too), not 500: `@IsOptional()` lets `null` through, so an explicit check is needed. `listId` in the body is an extra field, response 400: moving a task to another list is not supported.
- `GET /api/tasks` returns the same task objects as the list query. The frontend takes the list name from the lists it has already loaded, by `listId`.
- Sample data: two lists, Work and Personal, about 10 tasks. Due dates are counted from today so that filters and notifications work right away: two overdue, one due today, two in the next three days, two this week, the rest later or without a due date. Different statuses and priorities.

An example task in a response:

```json
{
  "id": 42,
  "listId": 7,
  "title": "Prepare report",
  "description": "",
  "status": "IN_PROGRESS",
  "priority": "HIGH",
  "dueDate": "2026-11-20",
  "createdAt": "2026-11-15T10:00:00.000Z",
  "updatedAt": "2026-11-18T08:30:00.000Z"
}
```

### 7.4. Search, filters, sorting

`GET /api/lists/:listId/tasks` and `GET /api/tasks` take the same parameters, applied together (with "AND"):

- **`search`**: up to 200 characters after trimming whitespace at the edges; an empty one adds no condition. The server looks for a substring in `searchText`, lowercasing the query with `toLowerCase()` first, the same way the field is filled. This makes the search case-insensitive for Cyrillic too: SQLite's built-in `LIKE` can do this only for Latin letters. The substring is checked in code, not with `LIKE`: `%` and `_` are matched as plain characters.
- **`status`**: `TODO`, `IN_PROGRESS` or `DONE`. Without the parameter, all statuses.
- **`priority`**: `LOW`, `MEDIUM` or `HIGH`. Without the parameter, all priorities.
- **`due`**: the due category. `D` is today's date from `Clock`:

| Value | Condition |
|---|---|
| `overdue` | `dueDate < D` and the status is not `DONE` |
| `today` | `dueDate = D` |
| `week` (Next 7 days) | `D ≤ dueDate ≤ D + 6`: seven days, counting today |
| `all` or not set | No condition, tasks without a due date included |

An invalid parameter value, an empty `status`, `priority` or `due`, a repeated parameter and an unknown parameter give 400 `VALIDATION_ERROR` with `details`. An empty `search` adds no condition.

**Sorting:**

1. tasks not in `DONE` first;
2. by due date ascending, tasks without a due date last;
3. by priority, `HIGH` first;
4. by creation date.

Status and priority are stored as strings, and their alphabetical order is wrong (`DONE` < `IN_PROGRESS`, `HIGH` < `LOW` < `MEDIUM`). So the service sorts the tasks in code, not in the database query. There is no pagination, so this is cheap.

---

## 8. WebSocket

### 8.1. Connection

- **URL:** `/ws`, in development `ws://localhost:4200/ws` through the proxy.
- **Authorization:** the same `todo_session` cookie from the headers of the upgrade request. If there is no cookie or the JWT is invalid, the connection is closed with code `4401`.
- **Origin:** the `Origin` header of the upgrade request must match `FRONTEND_URL`, otherwise the connection is also closed with code `4401`. This way a third-party site cannot connect to the WebSocket with the user's cookie.
- **Message format** in both directions: `{ "event": string, "data": object }` (the NestJS `WsAdapter` convention).
- A user gets notifications only about their own tasks. `ack` accepts only ids from this user's current notification set. Other ids (another user's, stale, made-up) are silently ignored.
- **Limits.** At most 10 connections per user: an extra one is closed with code `1008`. One connection's messages are handled in order; if more than 10 messages are queued, the connection is closed with code `1008`. The server disconnects a client that does not read its messages (more than 1 MB in the send buffer).

### 8.2. Notification rules

`D` is today's date from `Clock`. Only tasks not in `DONE` count.

| Type | Condition |
|---|---|
| `overdue` | `dueDate < D` |
| `due_soon` | `D ≤ dueDate ≤ D + 3`: today and the next three days, `D + 3` inclusive |

- **Notification id:** `<type>:<taskId>:<dueDate>`, for example `overdue:42:2026-11-18`. If the task's due date changes, it is a different notification.
- **The result** contains notifications whose type is enabled in the user's settings and that have no `NotificationAck` record. The order is by due date, then by task id.

### 8.3. When the server sends notifications

The server always sends the full current notification set, not only new ones. Thanks to this, notifications about completed, deleted or rescheduled tasks disappear from the panel by themselves.

| Moment | Behavior |
|---|---|
| Connect | Send `subscribed` with the current settings right away, then the set with `reason: "connect"`, even if empty |
| Every `notifyIntervalSec` seconds | Recompute and send with `reason: "interval"`, but only if the set of ids changed since the last send to this connection |
| After `subscribe` | Save the settings. In every open connection of the user restart the timer and send `subscribed` and the set with `reason: "subscribe"` |
| After `ack` | Save the acknowledgement, send the set with `reason: "ack"` to every open connection of the user |

Each connection has its own timer, stopped on disconnect.

### 8.4. Server → client messages

**`notifications`**: the current notification set:

```json
{
  "event": "notifications",
  "data": {
    "reason": "connect",
    "items": [
      {
        "id": "overdue:42:2026-11-18",
        "type": "overdue",
        "taskId": 42,
        "taskTitle": "Prepare report",
        "listId": 7,
        "listName": "Work",
        "dueDate": "2026-11-18"
      }
    ]
  }
}
```

**`subscribed`**: the current settings. It is the first message after connecting (this is how the client learns the settings) and the reply to `subscribe`, which reaches every open connection of the user:

```json
{
  "event": "subscribed",
  "data": { "types": ["overdue"], "intervalSec": 300 }
}
```

**`error`**: the client's message is invalid; the connection stays open:

```json
{
  "event": "error",
  "data": {
    "code": "INVALID_MESSAGE",
    "message": "intervalSec must be one of 30, 60, 300"
  }
}
```

- `INVALID_MESSAGE`: broken JSON, not `{ event, data }`, an unknown `event`, invalid `data` or nesting deeper than 10 levels. Client values do not end up in the error text: for an extra field in `data` the text is the constant `data has unknown fields`, without the field name.
- `INTERNAL_ERROR`: an unexpected server error while handling the message.
- A message larger than 16 KB closes the connection with code `1009`: this is how the `ws` library behaves.

### 8.5. Client → server messages

**`subscribe`**: change the notification settings. They are saved in the user's profile, applied right away to all of the user's open connections (tabs), and apply to all later connections.

```json
{
  "event": "subscribe",
  "data": { "types": ["overdue", "due_soon"], "intervalSec": 60 }
}
```

- `types`: any subset of `["overdue", "due_soon"]`; an empty array turns notifications off.
- `intervalSec`: 30, 60 or 300.

**`ack`**: mark notifications as read. A read notification does not arrive again, also after a reconnect.

```json
{
  "event": "ack",
  "data": { "ids": ["overdue:42:2026-11-18"] }
}
```

- `ids`: an array of strings, at most 400: more would not fit into the 16 KB message limit. The client sends "Mark all as read" in batches of 400 ids.

### 8.6. Client

- Connects after sign-in and disconnects on sign-out.
- On a drop it reconnects with a growing delay: 1, 2, 4 seconds and so on, but no more than 30.
- If the connection is closed with code `4401`, it goes to `/login`.

---

## 9. Frontend

### 9.1. Routes

| Path | Access | Screen |
|---|---|---|
| `/login` | Only when signed out, otherwise go to `/` | Sign-in. With `?error=oauth_failed` it shows an error |
| `/` | After sign-in | Go to the first list. With no lists, an empty state with the "Create list" and "Create sample data" buttons |
| `/lists/:listId` | After sign-in | The list's tasks. Filters are kept in the query parameters `q`, `status`, `priority`, `due`, so they survive a page reload |
| `/tasks` | After sign-in | "All tasks": tasks of all lists, the same filters in the same query parameters |
| `**` | — | Go to `/` |

Every route except `/login` is protected by a guard. If a list is not found (404), the app shows a message and goes to `/`.

Filters in the address: invalid values (`?status=FOO`) are ignored as if the parameter were absent; `q` is trimmed at the edges and cut to 200 characters. A filter change replaces the browser history entry: "Back" leaves the page instead of stepping through filters. The sidebar links have no query parameters, so going to another list resets the filters. The `id` in `/lists/:listId` is accepted in the same form as on the server (7.1): `/lists/01` and `/lists/0x1` are a missing list.

### 9.2. Layout

- **Header:** the app name; a connection indicator ("Live" or "Reconnecting…", "Connecting…" before the first connection; as text and an icon, not only color); a notification button with a counter; the user's avatar and name with a menu that has Logout.
- **Sidebar on the left:** the "All tasks" item at the top, the lists below it with a counter of unfinished tasks; the current item is highlighted; a "New list" button. Each list has a menu with Rename and Delete.
- **Main area:** the list name, the search and filter panel, a "New task" button, the task list.
- **Narrow screen (less than 768px):** the sidebar is hidden and opens from a menu button: `MatSidenav` in `over` mode, in `side` mode on a wide screen. Task rows turn into cards. The header has too little room, so the connection indicator is shown only as an icon (each state has its own shape, not only a color), and the user menu only as the avatar. The connection label and the user name are visually hidden but stay available to screen readers.

### 9.3. Tasks

- **Task row:**
  - title;
  - priority as a `MatChip` label;
  - due date; if it is overdue, it is highlighted with a color and an icon;
  - status as a compact `MatSelect` right in the row, for a quick status change;
  - Edit and Delete buttons;
  - in "All tasks", also the list name.
- Completed tasks are visually muted.
- **Create and edit** in a `MatDialog` with a form:
  - Title: required, up to 200 characters;
  - Description: up to 5000 characters;
  - Status and Priority: `MatSelect`;
  - Due date: `MatDatepicker` with `provideNativeDateAdapter()`; the value can be cleared with a button in the field. The date goes to the server as `YYYY-MM-DD` built from local date parts, not through `toISOString()`; otherwise in a UTC+ time zone it would shift one day back;
  - List: a required `MatSelect`, only when creating a task in "All tasks".
- **Validation errors:**
  - are shown under the field once the user has left the field or tried to save;
  - the Save button is disabled while saving;
  - 400 errors from the server are shown at the matching fields.
- **Deleting** a task or a list goes through a confirmation dialog: a small custom component on `MatDialog`, since Material has none ready. For a list the text is like: "Delete "Work" and its 12 tasks?"

### 9.4. Search and filters

- The search field fires 300 ms after the last keystroke.
- Filters:
  - Status;
  - Priority;
  - Due: Overdue, Today, Next 7 days, All.
- If a search is set or at least one filter is selected, a "Reset filters" button appears. It resets both the filters and the search.

### 9.5. Notifications

- **A bell button** with a counter (`MatBadge`) opens a panel on CDK Overlay. `MatMenu` does not fit: the panel has toggles and a select, and a menu closes on click:
  - notifications are grouped: Overdue and Due soon;
  - each shows the task title, the list, the due date, a link to the list and a "Mark as read" button that sends `ack`;
  - a "Mark all as read" button at the top of the panel.
- **Settings at the bottom of the panel:** notification type toggles (`MatSlideToggle`) and an interval select (30 s, 1 min, 5 min). A change sends `subscribe`.
- **Toast**: `MatSnackBar`. It shows one message at a time, so toasts are queued:
  - for the set that arrives on connect, one summary toast if there are notifications: "2 overdue, 3 due soon";
  - for later sets, a toast for each new notification, that is one with an id the client has not seen yet. At most three in a row, the rest in one summary.
  - the summary toast is only for the first set after sign-in. After a reconnect, the set with `reason: "connect"` is handled like the others: toasts only for new ids; otherwise the summary would repeat after every network drop.

### 9.6. Screen states

| Where | Empty state | Loading | Error |
|---|---|---|---|
| No lists | "Create list" and "Create sample data" buttons | `MatProgressBar` in the sidebar | Toast and a "Retry" button |
| List without tasks | "No tasks yet" and a "New task" button | `MatProgressBar` above the task list | Toast and a "Retry" button |
| Search without results | "No tasks match" and a "Reset filters" button | — | — |
| "All tasks" without a single list | "No tasks yet" with a hint to create a list first; the "New task" button is disabled | — | — |
| No notifications | "You're all caught up" in the panel | — | — |

HTTP interceptor: on 401 it goes to `/login`, on other errors it shows a toast with the `message` field from the response. The exception is form requests (the list and task dialogs): the form shows 400 `VALIDATION_ERROR` errors with `details` at its fields, so they need no toast. Errors without a matching field in the form are shown as a general text above the buttons. All toasts are shown at the top center of the screen.

### 9.7. Look

- Material 3 theme, light only: `mat.theme` with `theme-type: light` and `color-scheme: light`. Colors, fonts, corner radii and shadows come from the Material system tokens (`--mat-sys-*`), no colors in code.
- Material tokens have no spacing, so there is one scale of spacing and font sizes in `rem`.
- Every interactive element has visible hover and focus (`:focus-visible`) states.
- Semantic markup: `header`, `nav`, `main`, `button`. `aria-label` only on buttons without text.
- The frontend code style rules are in `.claude/rules/frontend.md`.

---

## 10. Tests

### 10.1. Required tests (section 6 of the task)

**Successful SSO sign-in in test mode.** For Google and for GitHub, a request to the callback with the provider mocked (code exchange and profile request):

- creates a user with the right `provider` and `providerUserId`;
- sets the session cookie;
- after that `/api/auth/me` returns the profile.

Also checked:

- signing in again does not create a second user;
- a GitHub sign-in without an email gives `email: null`.

**A user creates a list and a task.** `POST /api/lists`, then `POST /api/lists/:id/tasks`; the task appears in `GET`.

**No access to another user's data.** Two users, A and B:

- B gets 404 when reading, changing and deleting A's lists and tasks, and when creating a task in A's list;
- B's results (`GET /api/lists`, `GET /api/tasks`) contain none of A's data;
- A's notifications do not reach B's WebSocket;
- an `ack` with the id of A's notification changes nothing.

**WebSocket notifications about overdue tasks and tasks due soon.** The clock is fixed:

- on connect `overdue` and `due_soon` arrive;
- tasks in `DONE` and tasks due more than three days ahead do not arrive;
- the periodic check on fake timers sends a new notification;
- `subscribe` turns off the chosen type;
- after `ack` the notification does not arrive, also after a reconnect;
- without a cookie the connection is closed with code `4401`.

### 10.2. Additional tests

- Validation error format: 400 with `details`.
- `due` filter boundaries with a fixed date.
- Case-insensitive Cyrillic search.

### 10.3. How the tests work

- **No network.** Google and GitHub are mocked at the HTTP level (for example, with `nock`) or by replacing the strategy in a Nest test module. The SSO test goes through the real callback endpoint.
- **A separate database.** The tests have their own SQLite database, recreated before the run. The backend tests share one database, so the test files run one after another, not in parallel.
- **Time under control.** "Today" is set by replacing `Clock`. The periodic check runs on fake timers or by calling the scheduler directly; the tests do not wait for real intervals.
- **Frontend:** Vitest. The minimum is a task form validation test; the rest is optional.
- **Running:** everything runs with one command, `npm run test`, from the root.

---

## 11. Environment variables

The file `backend/.env`, template `backend/.env.example`.

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `3000` | Backend port |
| `FRONTEND_URL` | `http://localhost:4200` | Where to send the user after sign-in. The `Origin` of state-changing requests and of the WebSocket is checked against it. Only `http` or `https` |
| `DATABASE_URL` | `file:./dev.db` | Path to the SQLite database |
| `JWT_SECRET` | A random string of at least 32 characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` | Signs the session cookie and `state` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | Google OAuth client |
| `GOOGLE_CALLBACK_URL` | `http://localhost:4200/api/auth/google/callback` | Must match the setting in Google Cloud Console |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | — | GitHub OAuth App |
| `GITHUB_CALLBACK_URL` | `http://localhost:4200/api/auth/github/callback` | Must match the OAuth App setting |
| `AUTH_TEST_LOGIN` | `false` | Turns on `POST /api/auth/test-login` |
| `NODE_ENV` | Not set | `development`, `test` or `production`; other values are rejected. `production` adds the `Secure` cookie flag and turns off test login |
| `TZ` | Not set | Time zone for "today", the system one by default |

The callback URL points to the frontend port (4200): the proxy passes the request to the backend, and the cookie is set right away for the origin the browser works with.

---

## 12. Required README sections

1. What is needed to run it: Node.js 22.22.3+ or 24.15+ and npm. If the prebuilt `better-sqlite3` binary fails to download (for example, behind a proxy), Visual Studio Build Tools are needed.
2. Quick start: `npm install` → copy `backend/.env.example` to `backend/.env` and fill it in → `npm run db:migrate` → `npm run dev` → open `http://localhost:4200`. Separately, how to run the backend and the frontend one at a time: the task asks for instructions for both parts.
3. Google OAuth setup: in Google Cloud Console configure the OAuth consent screen (type External, status Testing, your own account in Test users, otherwise Google will not let you in), create an OAuth client of type Web application, set the redirect URI and the scopes, put the id and secret into `.env`.
4. GitHub OAuth setup: create an OAuth App with Homepage URL `http://localhost:4200` and the callback URL, put the id and secret into `.env`.
5. Environment variables: the table from section 11.
6. Tests: the `npm run test` command and what is covered.
7. API: a link to Swagger UI `/api/docs` and a short table of endpoints.
8. WebSocket: the URL, authorization, the formats of all messages, the notification rules, the check interval.
9. Deleting a list: its tasks are deleted with it.
10. Sample data: the "Create sample data" button or `POST /api/sample-data`.
11. Time zone: "today" is computed in the server's time zone.
12. Docker: not provided, because Docker is not available on the developer's machine.
13. Development with Claude Code: how Claude Code was used during development.

---

## 13. Implementation order

Each feature is done end to end: backend, frontend, tests and README. A feature is done when the definition of done in `CLAUDE.md` is met.

| ID | Feature | Contents | Spec sections |
|---|---|---|---|
| F0 | Skeleton | npm workspaces; Angular with Angular Material (theme, icons, empty shell); Nest; Prisma and SQLite with the User model; `Clock`; exception filter; Swagger; proxy; ESLint and Prettier; one test in each part; root scripts; `.env.example`; README draft | 2, 3, 7.1, 7.2 |
| F1 | Sign-in | Google and GitHub, cookie, `/me`, sign-out, test login, sign-in page, guards, interceptor; SSO tests | 6, 9.1, 10.1 |
| F2 | Lists | Create, rename, cascade delete; sidebar, dialogs, empty state; tests of creation and access to another user's data | 5, 7.3, 9.2 |
| F3 | Tasks | Create, edit, delete, quick status change; the `searchText` field from the first `Task` migration; dialog with validation; loading states; sample data; tests of creation, access and validation | 5, 7.3, 9.3, 9.6 |
| F4 | Search and filters | Query parameters, filter panel, filters in the address, the "no results" state; the "All tasks" view (`GET /api/tasks`, the `/tasks` route, a sidebar item); tests of date boundaries, Cyrillic search and `GET /api/tasks` isolation | 7.3, 7.4, 9.1–9.4 |
| F5 | Notifications | `NotificationAck`, settings in User, gateway, notification sets, `subscribe`, `ack`, panel, toasts, connection indicator, reconnects; WebSocket tests | 8, 9.5, 10.1 |
| F6 | UI polish | Responsiveness and `MatSidenav` in `over` mode, hover and focus, consistent spacing, a check of all empty and loading states | 9.2, 9.6, 9.7 |
| F7 | Submission | Complete README, check against the acceptance checklist, clean run following the README | 12, 14 |

---

## 14. Acceptance checklist mapping

| Item of the task's checklist | Where it is done |
|---|---|
| A new user signs in with Google and GitHub | F1, SSO test |
| A user creates lists and tasks and uses search and filters | F2–F4, including "All tasks" across all lists |
| Data is private; there is no access to another account | Section 7.1, tests of access to another user's data in F2, F3 and F5 |
| While connected, notifications about overdue tasks and tasks due soon arrive | F5, WebSocket test |
| At least one client → server message changes the server's behavior | `subscribe` and `ack`, section 8.5 |
| Tests pass locally | `npm run test` |
| Another developer runs the app from the README without guessing | F7: a clean run following the README in a new folder |
