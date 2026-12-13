# Personal To-Do Manager

A full-stack MVP: to-do lists and tasks with search and filters, sign-in
with Google or GitHub, and real-time notifications about overdue and
due-soon tasks over WebSocket.

- **Frontend:** Angular 22, Angular Material 22 (Material 3, light theme)
- **Backend:** NestJS 12, plain WebSocket (`@nestjs/platform-ws`)
- **Database:** SQLite via Prisma 7
- **Tests:** Vitest in both apps

The app was built with Claude Code; see "Development with Claude Code" at
the end.

## Requirements

- **Node.js 22.22.3+ or 24.15+** with npm (the repo is developed on
  22.23.5; `.nvmrc` pins major 22). Check with `node -v` and update Node
  first if it is older: `npm install` then stops with `EBADENGINE`
  (`engine-strict` in `.npmrc`), and the Angular CLI does not start.
- **Visual Studio Build Tools** (Windows), only if npm cannot download the
  prebuilt `better-sqlite3` binary, for example behind a proxy.

## Quick start

From the repository root:

```bash
npm install
cp backend/.env.example backend/.env   # PowerShell: Copy-Item backend\.env.example backend\.env
# fill in backend/.env, see "Environment variables",
# "Google OAuth setup" and "GitHub OAuth setup"
npm run db:migrate
npm run dev
```

- `npm install` prints a few deprecation warnings and reports 2 low
  severity vulnerabilities in `minimatch`, used by the Nest CLI (a
  development tool). They do not affect the app.
- `npm run db:migrate` may show Prisma's "Update available" banner with
  `npm i prisma@latest`. Ignore it: the project uses Prisma 7, and
  `latest` points to an 8.0 release candidate.
- **To try the app without Google and GitHub:** put any placeholder into
  the four client ID and secret values, set `AUTH_TEST_LOGIN=true` and
  sign in as described in "Test sign-in".

Then open:

- the app: <http://localhost:4200>
- the API docs (Swagger UI): <http://localhost:4200/api/docs>

`npm run dev` starts both apps; if one of them fails to start, it stops
the other one too. The frontend must run on port **4200**:
the OAuth callback URLs point there, and the dev server proxies `/api` and
`/ws` to the backend on port 3000. Open the app as `localhost:4200`, not
`127.0.0.1:4200`: the session cookie and the origin check are tied to
`FRONTEND_URL`, so on another address sign-in and logout fail.

> **Do not set `PORT` in your shell environment.** The Angular dev server
> reads it too and would leave port 4200. The backend port belongs in
> `backend/.env`, which only the backend reads.

## Running the backend and the frontend separately

**Backend** (NestJS, port 3000):

```bash
npm run start:dev -w backend      # watch mode
# or a production build:
npm run build -w backend
npm run start:prod -w backend
```

The API is served under `/api`, Swagger UI at
<http://localhost:3000/api/docs>. The backend listens on `127.0.0.1` only,
so it is not reachable from the local network. It reads `backend/.env`; run
it through npm as above so that relative paths (the SQLite file) resolve
from `backend/`. Signing in with Google or GitHub also needs the frontend:
the OAuth callback URLs point to port 4200.

Swagger UI opened on port 3000 can read data, but its `POST`, `PUT`,
`PATCH` and `DELETE` requests get `403`: the backend accepts them only from
`FRONTEND_URL` (see "API"). Use <http://localhost:4200/api/docs> to try
them.

**Frontend** (Angular dev server, port 4200):

```bash
npm start -w frontend
```

The dev server proxies `/api` and `/ws` to `http://127.0.0.1:3000`
(`frontend/proxy.conf.json`), so the backend has to be running for any API
call.

## Commands

All commands run from the repository root.

| Command              | What it does                                             |
| -------------------- | -------------------------------------------------------- |
| `npm run dev`        | Backend (watch mode) and frontend dev server together    |
| `npm run build`      | Production build of both apps                            |
| `npm run test`       | All tests: backend unit and e2e, frontend unit           |
| `npm run lint`       | oxlint (backend), ESLint (frontend), Prettier check      |
| `npm run typecheck`  | TypeScript check of `shared`, backend and frontend       |
| `npm run format`     | Format the code with Prettier                            |
| `npm run db:migrate` | Apply database migrations and generate the Prisma client |

To create a new migration after changing `backend/prisma/schema.prisma`:

```bash
cd backend
npx prisma migrate dev --name <migration-name>
```

## Project structure

```
frontend/   Angular app (dev server :4200)
backend/    NestJS API and WebSocket gateway (:3000), Prisma schema
shared/     TypeScript types shared by both apps (type-only)
docs/       requirements, specification, architecture, feature plans,
            implementation plan and history
.claude/    Claude Code setup: rules, hooks, agents, skills
```

## Environment variables

The backend reads `backend/.env`. Copy `backend/.env.example` and fill it
in; `backend/.env` is git-ignored.

| Variable                                   | Example                                          | Purpose                                                                                                                                                |
| ------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PORT`                                     | `3000`                                           | Backend port                                                                                                                                           |
| `FRONTEND_URL`                             | `http://localhost:4200`                          | `http` or `https`. Where the browser returns after sign-in; the only origin allowed to send `POST`, `PUT`, `PATCH`, `DELETE` and to open the WebSocket |
| `DATABASE_URL`                             | `file:./dev.db`                                  | SQLite file, relative to `backend/`                                                                                                                    |
| `JWT_SECRET`                               | 32+ random characters                            | Signs the session cookie and the OAuth state cookie. Shorter values stop the backend from starting                                                     |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | —                                                | Google OAuth client                                                                                                                                    |
| `GOOGLE_CALLBACK_URL`                      | `http://localhost:4200/api/auth/google/callback` | Must match the redirect URI in Google Cloud Console                                                                                                    |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | —                                                | GitHub OAuth App                                                                                                                                       |
| `GITHUB_CALLBACK_URL`                      | `http://localhost:4200/api/auth/github/callback` | Must match the callback URL of the GitHub OAuth App                                                                                                    |
| `AUTH_TEST_LOGIN`                          | `false`                                          | `true` enables test sign-in without Google or GitHub, see "Test sign-in". Ignored when `NODE_ENV=production`                                           |
| `NODE_ENV`                                 | not set                                          | `development`, `test` or `production`. `production` adds the `Secure` flag to the cookies (HTTPS only) and disables test sign-in                       |
| `TZ`                                       | not set                                          | Time zone for "today"; the system time zone by default                                                                                                 |

Generate `JWT_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

After restoring a database file from a copy, generate a new `JWT_SECRET`
and restart the backend. Otherwise a session cookie issued before the
restore can open the account of another user with the same id. Everyone
signs in again.

The backend validates its configuration on startup and refuses to start
with a list of the invalid variables. Every variable without a default
(`FRONTEND_URL`, `DATABASE_URL`, `JWT_SECRET` and all Google and GitHub
values) must be filled in. To try only one provider, put any placeholder
into the client ID and secret of the other one: the backend starts, and
only that provider's button fails.

## Google OAuth setup

Sign-in with Google uses OAuth 2.0 with the OpenID Connect scopes
`openid email profile` and PKCE.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and
   create a project or pick an existing one.
2. Go to **Google Auth Platform** (APIs & Services → OAuth consent screen)
   and click **Get started**:
   - **App information:** any app name, your email as the support email;
   - **Audience:** **External**;
   - **Contact information:** your email. Then click **Create**.
3. **Audience:** keep the publishing status **Testing** and add every
   Google account that will sign in under **Test users**. While the app is
   in testing, Google blocks all other accounts.
4. **Data Access → Add or remove scopes:** select `openid`,
   `.../auth/userinfo.email` and `.../auth/userinfo.profile`, then
   **Save**. These scopes are not sensitive and need no verification.
5. **Clients → Create client:**
   - **Application type:** Web application, any name;
   - **Authorized redirect URIs:**
     `http://localhost:4200/api/auth/google/callback` (port 4200, not
     3000). Authorized JavaScript origins are not needed;
   - click **Create** and copy the **Client ID** and the **Client secret**.
     Google shows the secret in full only now. If you lose it, add a new
     one on the client page: **Client secrets → Add secret**.
6. Put the values into `backend/.env`:

   ```dotenv
   GOOGLE_CLIENT_ID=<client id>.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=<client secret>
   GOOGLE_CALLBACK_URL=http://localhost:4200/api/auth/google/callback
   ```

7. Restart the backend: it reads `backend/.env` only on startup.

Changes in Google Cloud can take a few minutes to apply.

| What you see                                                                                                             | Cause and fix                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Google: "Access blocked" or "has not completed the Google verification process"                                          | Your account is not in **Test users** (step 3)                                                                                   |
| Google: "Error 400: redirect_uri_mismatch"                                                                               | The redirect URI of the client differs from `GOOGLE_CALLBACK_URL`                                                                |
| Back on the sign-in page with "Sign-in failed"; the backend log says `TokenError: The provided client secret is invalid` | The client does not accept this secret (for example, it was reset). Add a new secret, update `backend/.env`, restart the backend |

## GitHub OAuth setup

Sign-in with GitHub uses an **OAuth App** (not a GitHub App). The app asks
for the scopes `read:user` and `user:email` at sign-in; nothing to
configure for them.

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**
   (<https://github.com/settings/applications/new>):
   - **Application name:** any;
   - **Homepage URL:** `http://localhost:4200`;
   - **Authorization callback URL:**
     `http://localhost:4200/api/auth/github/callback`;
   - **Enable Device Flow:** leave unchecked.
2. Click **Register application** and copy the **Client ID**. Click
   **Generate a new client secret** and copy it right away: GitHub shows it
   only once.
3. Put the values into `backend/.env`:

   ```dotenv
   GITHUB_CLIENT_ID=<client id>
   GITHUB_CLIENT_SECRET=<client secret>
   GITHUB_CALLBACK_URL=http://localhost:4200/api/auth/github/callback
   ```

4. Restart the backend.

If GitHub says "The redirect_uri is not associated with this application",
the callback URL of the OAuth App differs from `GITHUB_CALLBACK_URL`.

## Sign-in and sessions

- The sign-in page has "Continue with Google" and "Continue with GitHub".
  After the provider confirms the user, the backend creates the user, or
  updates the profile of an existing one, and sets the session cookie.
  Then it redirects to the app.
- A user is identified by the provider and the provider's user id. The
  same person signing in with Google and with GitHub gets two separate
  accounts.
- The email is the Google account email or the primary verified email of
  the GitHub account. A GitHub account without a verified primary email
  has no email in the app.
- The session is a JWT in the HttpOnly cookie `todo_session`
  (`SameSite=Lax`), valid for 7 days. It survives page reloads and backend
  restarts. **Logout** in the user menu deletes it and signs out the other
  open tabs of the app too.
- If sign-in fails or the user cancels it, the app shows "Sign-in failed"
  on the sign-in page. The backend log names the reason in a line like
  `WARN [OAuth google] Sign-in failed: …`.

### Test sign-in

For browser checks without Google or GitHub, for example with Playwright,
set `AUTH_TEST_LOGIN=true` in `backend/.env` and restart the backend. The
backend then logs a warning and accepts:

```bash
# sign in and keep the session cookie in cookies.txt (git-ignored)
curl -i -c cookies.txt -X POST http://localhost:4200/api/auth/test-login \
  -H "Content-Type: application/json" \
  -d '{"provider":"github","providerUserId":"test-1","displayName":"Test User"}'
# use the session
curl -b cookies.txt http://localhost:4200/api/auth/me
```

To sign in in the browser, open <http://localhost:4200/login>, run this in
the developer tools console and the app opens signed in:

```js
await fetch('/api/auth/test-login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    provider: 'github',
    providerUserId: 'test-1',
    displayName: 'Test User',
  }),
});
location.href = '/';
```

- The body is `{ provider, providerUserId, displayName, email? }`.
  `providerUserId` must start with `test-`, so test sign-in cannot open
  the account of a real Google or GitHub user.
- The response is the same user object as `GET /api/auth/me`, plus the
  session cookie.
- With `AUTH_TEST_LOGIN=false` (the default) or `NODE_ENV=production` the
  endpoint does not exist: `404`.

## Tests

```bash
npm run test
```

- **Backend:** Vitest. Unit tests, then e2e tests against the real Nest
  app. The e2e tests use their own SQLite database, `backend/test.db`,
  which is recreated from the migrations before every run; test files run
  one after another because they share it. Tests never call Google or
  GitHub.
- **Frontend:** Vitest through the Angular CLI (`ng test`).

One part at a time:

```bash
npm run test -w backend       # backend unit, then e2e
npm run test:e2e -w backend   # backend e2e only
npm run test -w frontend      # frontend
```

What the tests cover:

- **SSO sign-in (required):** for Google and for GitHub, through the real
  callback endpoint with the provider mocked over HTTP (`nock`). Sign-in
  creates the user with the right provider and provider user id, sets the
  session cookie, and `GET /api/auth/me` then returns the profile. A
  repeated sign-in creates no second user. GitHub without a verified
  primary email gives `email: null`. A wrong or missing `state`, a denied
  consent and a failed code exchange send the user back to the sign-in
  page, and no user is created.
- **Session:** `GET /api/auth/me` and logout answer `401` without a valid
  session (tampered, expired, foreign and stale tokens). The cookie has the
  right flags, and logout deletes it. Requests from another origin get
  `403`. Test sign-in works only behind its flag.
- **Lists (required part):** a user creates a list and sees it in
  `GET /api/lists`. Lists come back in creation order, can be renamed and
  deleted. Names are validated after trimming (1–100 characters), extra
  body fields such as `userId` are rejected, and malformed ids get `400`.
  Every endpoint answers `401` without a session.
- **Access to another user's lists (required part):** user B gets `404` on
  renaming or deleting user A's list, B's `GET /api/lists` contains nothing
  of A, and A's list stays unchanged. Requests from another origin get
  `403`. Deleting a user deletes their lists.
- **Tasks (required part):** a user creates a list and a task in it, and
  the task comes back in `GET` with its defaults. Tasks can be edited
  (several fields at once, clearing the due date with `null`) and deleted.
  The order follows "Task order" below, list counts follow every change,
  deleting a list deletes its tasks, and the search text is kept in lower
  case, Cyrillic included.
- **Validation error format (required part):** invalid tasks get
  `400 VALIDATION_ERROR` with `details` naming the field: empty or too
  long titles, `null` where it is not allowed, unknown statuses and
  priorities, impossible dates such as `2026-02-30`, arrays and objects
  instead of strings, extra fields such as `listId` or `userId`. A body
  nested too deeply gets `400` instead of crashing the server.
- **Access to another user's tasks (required part):** user B gets `404`
  on reading, adding to, editing and deleting user A's list and tasks, and
  A's data stays unchanged. A task always belongs to the owner of its
  list. Requests from another origin get `403`.
- **Sample data:** two lists with due dates relative to a fixed "today".
  The answer is `409` for a repeated call, for a user who already has
  lists, and for the second of two simultaneous requests.
- **Search and filters:** the boundaries of every `due` category with a
  fixed "today", including a week across the end of a month and of a year;
  case-insensitive search in Cyrillic, in titles and descriptions, with
  `%` and `_` taken literally; filters combined with AND; `400` for
  invalid, empty, repeated and unknown parameters; `GET /api/tasks` in
  task order across lists.
- **Access to another user's tasks in "All tasks" (required part):** user
  B's `GET /api/tasks` contains none of user A's tasks, with or without
  filters and with a search for A's task title.
- **WebSocket notifications (required part):** with a fixed "today", the
  server sends overdue and due-soon notifications on connect, but none for
  done tasks, tasks without a due date or tasks due more than three days
  ahead. The periodic check, driven by fake timers, sends a new
  notification and stays quiet while nothing changes. `subscribe` turns a
  type off and is saved for the next connections. After `ack` a
  notification does not come back, even after reconnecting. Without a
  valid session cookie or with a foreign `Origin` the connection closes
  with `4401`. User B never receives user A's notifications and cannot
  mark them as read.
- **WebSocket, other cases:** several tabs of one user, invalid messages
  answered with an `error` event, messages processed in order, the
  connection and message limits, the notification rules as a unit test.
- **Frontend:** the WebSocket client (reconnect delays, `4401` → sign-in
  page), the toast rules, the notification bell and panel, the connection
  indicator, the search and filter panel (search 300 ms after the last
  keystroke), filters read from and written to the page address, the
  "No tasks match" state, the "All tasks" page and choosing a list in the
  task dialog, the task form with its validation (required), the task
  row, the list page with its tasks, the auth service, the route guards,
  the HTTP error interceptor, the sign-in page, the user menu, routing into
  the app shell, the lists store, the list dialog with its validation, the
  sidebar (delete only after confirmation, with the task count) and the
  home page.
- The API error format for an unknown route.

## API

Interactive docs (Swagger UI): <http://localhost:4200/api/docs>, the
OpenAPI JSON at `/api/docs-json`.

All errors share one format:

```json
{
  "statusCode": 404,
  "error": "NOT_FOUND",
  "message": "Cannot GET /api/nope"
}
```

Validation errors (`400 VALIDATION_ERROR`) also carry `details`: a list of
`{ field, message }`. Malformed JSON and a body nested deeper than 10
levels get `400 VALIDATION_ERROR` without `details`.

All endpoints except sign-in require the session cookie `todo_session`.
Without a valid one the answer is `401 UNAUTHORIZED`. Requests that change
data (`POST`, `PUT`, `PATCH`, `DELETE`) with an `Origin` header other than
`FRONTEND_URL` get `403 FORBIDDEN`: this protects against CSRF on top of
`SameSite=Lax`.

| Method | Path                                                     | Description                                                                                       |
| ------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/api/auth/google`, `/api/auth/github`                   | Start sign-in: redirect to the provider                                                           |
| GET    | `/api/auth/google/callback`, `/api/auth/github/callback` | Finish sign-in: set the session cookie and redirect to the app, or to `/login?error=oauth_failed` |
| GET    | `/api/auth/me`                                           | Current user: `{ id, provider, email, displayName, avatarUrl }`                                   |
| POST   | `/api/auth/logout`                                       | Delete the session cookie; `204`                                                                  |
| POST   | `/api/auth/test-login`                                   | Development only, see "Test sign-in"                                                              |
| GET    | `/api/lists`                                             | Lists of the current user in creation order: `[{ id, name, taskCount, openTaskCount }]`           |
| POST   | `/api/lists`                                             | Create a list from `{ name }`; `201` with the list                                                |
| PATCH  | `/api/lists/:id`                                         | Rename a list with `{ name }`; `200` with the list                                                |
| DELETE | `/api/lists/:id`                                         | Delete a list with its tasks; `204`, see "Deleting a list"                                        |
| GET    | `/api/lists/:listId/tasks`                               | Tasks of a list, filtered (see "Search and filters") and in the order below                       |
| GET    | `/api/tasks`                                             | Tasks of all lists of the user ("All tasks"), with the same filters and order                     |
| POST   | `/api/lists/:listId/tasks`                               | Create a task from `{ title, description?, status?, priority?, dueDate? }`; `201` with the task   |
| PATCH  | `/api/tasks/:id`                                         | Change any task fields; `200` with the task                                                       |
| DELETE | `/api/tasks/:id`                                         | Delete a task; `204`                                                                              |
| POST   | `/api/sample-data`                                       | Create sample lists and tasks; `201` with the lists, see "Sample data"                            |

- **Data is private.** Every list and task request works only with the
  current user's data. Another user's list or task answers `404`, exactly
  like a missing one.
- **List names** are trimmed and must then be 1–100 characters. Names may
  repeat.
- **List counts.** Every response with lists carries `taskCount` (all
  tasks) and `openTaskCount` (tasks not `DONE`, the number in the
  sidebar).
- **Ids in the path** must be integers from 1 to 2147483647, written as
  plain decimal digits without a sign or leading zeros. Anything else, for
  example `abc`, `1e3` or `007`, gets `400 VALIDATION_ERROR`.
- **Lengths** count UTF-16 code units (JavaScript `String.length`), as the
  forms do: an emoji usually counts as two characters.

A task in a response:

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

- **Fields.** `title` is trimmed and must then be 1–200 characters.
  `description` is up to 5000 characters, stored as is, `""` by default.
  `status` is `TODO` (default), `IN_PROGRESS` or `DONE`; `priority` is
  `LOW`, `MEDIUM` (default) or `HIGH`.
- **Due date.** `dueDate` is a real calendar date in `YYYY-MM-DD` format,
  or `null` for no date: `2026-02-30` and `1/12/2026` get `400`.
- **`null`.** In `PATCH`, `dueDate: null` clears the due date. `null` in
  `title`, `description`, `status` or `priority` gets `400`, in `POST`
  too.
- **Moving tasks** between lists is not supported: `listId` in a `PATCH`
  body is an extra field and gets `400`.
- **Task order:** tasks not `DONE` first; then by due date, earliest
  first, tasks without a date last; then by priority, `HIGH` to `LOW`;
  then by creation time.

### Search and filters

`GET /api/lists/:listId/tasks` and `GET /api/tasks` take the same optional
query parameters. When several are given, a task must match all of them.

| Parameter  | Values                            | Meaning                                                               |
| ---------- | --------------------------------- | --------------------------------------------------------------------- |
| `search`   | up to 200 characters              | Substring of the title or description, case-insensitive, Cyrillic too |
| `status`   | `TODO`, `IN_PROGRESS`, `DONE`     | Tasks with this status                                                |
| `priority` | `LOW`, `MEDIUM`, `HIGH`           | Tasks with this priority                                              |
| `due`      | `overdue`, `today`, `week`, `all` | Due date category, see the next table and "Time zone"                 |

| `due`            | Tasks                                                     |
| ---------------- | --------------------------------------------------------- |
| `overdue`        | Due before today and not `DONE`                           |
| `today`          | Due today, any status                                     |
| `week`           | Due from today to today + 6 days (seven days), any status |
| `all` or omitted | All tasks, including those without a due date             |

- `search` is trimmed; an empty one is ignored. `%` and `_` are ordinary
  characters.
- An invalid value, an empty `status`, `priority` or `due`, a repeated
  parameter and an unknown parameter get `400 VALIDATION_ERROR` with
  `details`. An empty `search` is ignored.
- Example: `GET /api/tasks?due=week&priority=HIGH&search=report`.

In the app the filters live in the page address (`q`, `status`,
`priority`, `due`), so a filtered view survives a page reload and can be
bookmarked.

## WebSocket notifications

While a user is signed in, the app keeps a WebSocket connection open, and
the server pushes notifications about overdue and due-soon tasks.

### Connection

- **Address:** `ws://localhost:4200/ws`. The Angular dev server proxies it
  to the backend (`ws://localhost:3000/ws`).
- **Authentication:** the same session cookie `todo_session` as the API,
  and the `Origin` header must equal `FRONTEND_URL`. Otherwise the server
  closes the connection with code `4401`, and the app goes to the sign-in
  page.
- **Format:** JSON messages `{ "event": string, "data": object }` in both
  directions.
- **Reconnecting:** after a dropped connection the app reconnects after 1,
  2, 4 … seconds, at most 30.
- **Limits:** up to 10 connections per user and messages of up to 16 KB
  (larger ones close the connection with `1009`). A client that sends more
  than 10 messages before the earlier ones are handled is disconnected
  with `1008`.

### Notification rules

Only tasks that are not `DONE` count. "Today" is the server's date (see
"Time zone").

| Type       | Condition                                                 |
| ---------- | --------------------------------------------------------- |
| `overdue`  | Due before today                                          |
| `due_soon` | Due today or in the next three days (today + 3 inclusive) |

- A notification id is `<type>:<taskId>:<dueDate>`, for example
  `overdue:42:2026-11-18`. A new due date makes a new notification.
- A notification is sent while its type is turned on and it has not been
  marked as read.
- Every `notifications` message carries the full current set, sorted by
  due date, never only the changes. Notifications of done, deleted or
  rescheduled tasks disappear by themselves.

### When the server sends notifications

| Moment                                                                         | Messages                                                                                             |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Connect                                                                        | `subscribed` with the current settings, then `notifications` with `reason: "connect"`, even if empty |
| Every check interval (60 s by default; the user can pick 30 s, 1 min or 5 min) | `notifications` with `reason: "interval"`, only if the set has changed for this connection           |
| After `subscribe`                                                              | `subscribed` and `notifications` with `reason: "subscribe"`, to every open tab of the user           |
| After `ack`                                                                    | `notifications` with `reason: "ack"`, to every open tab of the user                                  |

Editing a task does not push anything by itself: the change arrives with
the next check.

### Server → client

`notifications` — the current set:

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

`subscribed` — the current settings:

```json
{ "event": "subscribed", "data": { "types": ["overdue"], "intervalSec": 300 } }
```

`error` — an invalid client message; the connection stays open:

```json
{
  "event": "error",
  "data": {
    "code": "INVALID_MESSAGE",
    "message": "intervalSec must be one of 30, 60, 300"
  }
}
```

`INVALID_MESSAGE` covers malformed JSON, an unknown `event`, invalid
`data` and nesting deeper than 10 levels; `INTERNAL_ERROR` is an
unexpected server error.

### Client → server

`subscribe` — change the notification settings. They are saved in the
user's profile, apply to every open tab at once and to later connections.
`types` is any subset of `["overdue", "due_soon"]` (an empty array turns
notifications off); `intervalSec` is 30, 60 or 300.

```json
{
  "event": "subscribe",
  "data": { "types": ["overdue", "due_soon"], "intervalSec": 60 }
}
```

`ack` — mark notifications as read: up to 400 ids (the app sends **Mark
all as read** in batches of 400). Only ids from the
user's current set count; other ids are ignored. A read notification does
not come back, even after reconnecting.

```json
{ "event": "ack", "data": { "ids": ["overdue:42:2026-11-18"] } }
```

### In the app

- **Header:** the connection indicator (Connecting…, Live, Reconnecting…)
  and the bell with the number of notifications.
- **Bell panel:** Overdue and Due soon groups, each notification with its
  list and due date, a link to the list, **Mark as read** and **Mark all
  as read**; at the bottom, the notification types and the check interval.
- **Toasts** at the top of the screen: one summary after the page loads
  ("2 overdue, 3 due soon"), then one toast per new notification, at most
  three in a row and the rest in one summary.

## Deleting a list

Deleting a list **deletes all of its tasks** too (cascade delete). The app
asks for confirmation first: list menu (⋮) → **Delete** → confirm. The
confirmation says how many tasks will be deleted, for example
`Delete "Work" and its 6 tasks?`. There is no undo.

Through the API: `DELETE /api/lists/:id` answers `204`.

## Sample data

To try the app without typing tasks by hand, sign in with an account that
has no lists yet and click **Create sample data** on the home page. Through
the API: `POST /api/sample-data`, which answers `201` with the created
lists.

You get two lists, **Work** (6 tasks) and **Personal** (4 tasks), with
different statuses and priorities. Due dates are counted from today, so
the filters and notifications have something to show right away:

- 2 overdue tasks (not done);
- 1 task due today;
- 2 tasks due in the next three days;
- 2 tasks due later this week;
- the rest due later or without a due date; one of them is done.

Sample data can be added only while the account has no lists: otherwise,
and for a second request while the first one is still running, the answer
is `409 CONFLICT`. To create it again, delete all lists or sign in with
the other provider, which is a separate account.

## Time zone

"Today" (overdue tasks, due soon, due date filters and WebSocket
notifications) is calculated in the server's time zone. Set `TZ` in
`backend/.env` (for example `Europe/Kyiv`) to use another one.

## Docker

Not provided: Docker is not available on the development machine.

## Development with Claude Code

The whole project was built with Claude Code in VS Code, in small steps
that were reviewed one by one. Everything Claude Code worked with is in the
repository, so the setup can be inspected and reused.

### Documents that drove the work

| File                                            | Role                                                                                                                 |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `docs/requirements.md`                          | The original task, verbatim; acceptance is based on it                                                               |
| `docs/spec.md`                                  | Stack, data model, API, WebSocket protocol and every decision the task leaves open; written before code              |
| `docs/plans/00-architecture.md`                 | Backend modules, frontend components and data flows                                                                  |
| `docs/plans/F1-auth.md` … `F5-notifications.md` | One plan per feature: scope, files, endpoints, tests and the fixes after reviews                                     |
| `docs/implementation-plan.md`                   | The step-by-step plan, now the history: every step with its date and `Actual:` notes where the work went differently |

### Workflow

- Claude worked through `docs/implementation-plan.md` one step at a time:
  it did a step, stopped, reported and waited for review. A step was
  checked off only after approval.
- Before any code, Claude compared the spec with the task in plan mode,
  looked for gaps and contradictions and proposed the architecture.
- Each feature went through the same cycle: `/clear` → `/feature F<n>` →
  feature plan approved → backend → frontend → tests → security review →
  manual check in the browser → README → requirements audit → commit.
- When a change contradicted the spec, Claude stopped and asked, and the
  spec was updated together with the code.
- While the code was written, Claude added temporary review comments above
  each function to make review easier; they were removed before
  submission.
- Commits made by Claude carry a `Co-Authored-By: Claude` trailer.

### Claude Code setup in this repository

- **`CLAUDE.md`:** commands, architecture, test conventions, project rules
  and the definition of done. A private, git-ignored `CLAUDE.local.md`
  holds personal preferences.
- **Rules** (`.claude/rules/`) load only for matching paths: `backend.md`,
  `frontend.md` (Angular 22 and Angular Material conventions),
  `websocket.md` and `testing.md`.
- **Permissions** (`.claude/settings.json`): the checks and read-only git
  commands are allowed; `npm install`, Prisma migrations and `git push`
  ask first; reading `.env`, force push, `git reset --hard` and `rm -rf`
  are denied. After F2 the allow list was extended with
  `/fewer-permission-prompts`.
- **Hooks** (`.claude/hooks/`):

  | Hook                  | Event                       | What it does                                                                                    |
  | --------------------- | --------------------------- | ----------------------------------------------------------------------------------------------- |
  | `protect-secrets.mjs` | `PreToolUse`                | Stops any tool from reading or printing `.env` files                                            |
  | `format.mjs`          | `PostToolUse` (Edit, Write) | Formats the edited file with Prettier                                                           |
  | `quick-check.mjs`     | `Stop`                      | Runs lint and typecheck when code changed; on failure Claude keeps working                      |
  | `session-context.mjs` | `SessionStart`              | Prints the current part of the implementation plan, so a new session picks up at the right step |

- **Subagents** (`.claude/agents/`):

  | Agent                  | Role                                                                                            |
  | ---------------------- | ----------------------------------------------------------------------------------------------- |
  | `test-writer`          | Writes and runs backend unit and e2e tests (Vitest, supertest, a `ws` client)                   |
  | `frontend-test-writer` | Writes and runs Angular unit tests (Vitest, TestBed, Material harnesses)                        |
  | `security-reviewer`    | Read-only review of sign-in, sessions, authorization and the WebSocket                          |
  | `requirements-auditor` | Read-only audit against the task and the spec: DONE, PARTIAL or MISSING, with evidence          |
  | `ui-reviewer`          | Reviews the running app in Chrome through Playwright MCP at 375px and 1280px; cannot edit files |

- **Skills** (`.claude/skills/`): `/feature` runs one feature through the
  cycle above; `/check` runs lint, typecheck, tests and build and
  summarizes the result; `/acceptance` audits the project against the
  deliverables and the acceptance checklist of the task.
- **MCP:** Playwright MCP (`.mcp.json`). The `ui-reviewer` agent signs in
  with test sign-in (see "Test sign-in"). `.mcp.json` starts it through
  `cmd /c`, which Claude Code needs on Windows. On macOS and Linux add a
  local server with the same name once; it takes priority over the
  project one: `claude mcp add playwright -- npx @playwright/mcp@latest`.

### What the reviews and tests caught

A few examples from the history in `docs/implementation-plan.md`:

- **`security-reviewer`, F1:** after the database was recreated, an old
  session cookie could open the account of a new user with the same id.
  The guard now rejects tokens issued before the user was created. The
  same review led to the `Origin` check against CSRF and to the backend
  listening on `127.0.0.1` only.
- **`security-reviewer`, F2:** the global validation pipe turned path ids
  into numbers before they were checked, so `1e3` and `0x10` passed. Ids
  are now checked as strings.
- **`security-reviewer`, F5:** WebSocket messages and connections had no
  limits. Each connection now handles its messages in a queue, with at
  most 10 queued messages and 10 connections per user.
- **`security-reviewer`, F7:** logout in one tab left the WebSocket open in
  the other tabs, so a forgotten tab kept receiving notifications. Logout
  now signs out every open tab.
- **Tests written by the agents** found bugs in the code: a dialog error
  text that did not update, and a notification panel that did not close.
- **A check planned for implementation** showed that Prisma's `contains`
  does not escape `%` and `_` in SQLite, so the substring search moved
  into code.
- **`ui-reviewer`** found that the first version had no narrow-screen
  layout; F6 added it.
- **`requirements-auditor`**, run before every feature commit, caught
  differences between the code, the spec and this README.
