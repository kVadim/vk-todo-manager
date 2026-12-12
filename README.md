# Personal To-Do Manager

A full-stack MVP: to-do lists and tasks with search and filters, sign-in
with Google or GitHub, and real-time notifications about overdue and
due-soon tasks over WebSocket.

- **Frontend:** Angular 22, Angular Material 22 (Material 3, light theme)
- **Backend:** NestJS 12, plain WebSocket (`@nestjs/platform-ws`)
- **Database:** SQLite via Prisma 7
- **Tests:** Vitest in both apps

> **Status:** work in progress. The project skeleton (F0), sign-in with
> Google and GitHub (F1) and lists (F2) are in place; sections marked
> _Coming in Fx_ are filled in as features land.

## Requirements

- **Node.js 22.22.3+ or 24.15+** with npm (the repo is developed on
  22.23.5; `.nvmrc` pins major 22).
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

Then open:

- the app: <http://localhost:4200>
- the API docs (Swagger UI): <http://localhost:4200/api/docs>

`npm run dev` starts both apps. The frontend must run on port **4200**:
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
docs/       requirements, specification, implementation plan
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
  restarts. **Logout** in the user menu deletes it.
- If sign-in fails or the user cancels it, the app shows "Sign-in failed"
  on the sign-in page. The backend log names the reason in a line like
  `WARN [OAuth google] Sign-in failed: …`.

### Test sign-in

For browser checks without Google or GitHub, for example with Playwright,
set `AUTH_TEST_LOGIN=true` in `backend/.env` and restart the backend. The
backend then logs a warning and accepts:

```bash
# sign in and keep the session cookie in cookies.txt
curl -i -c cookies.txt -X POST http://localhost:4200/api/auth/test-login \
  -H "Content-Type: application/json" \
  -d '{"provider":"github","providerUserId":"test-1","displayName":"Test User"}'
# use the session
curl -b cookies.txt http://localhost:4200/api/auth/me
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

Covered so far (the list grows with each feature):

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
- **Frontend:** the auth service, the route guards, the HTTP error
  interceptor, the sign-in page, the user menu, routing into the app shell,
  the lists store, the list dialog with its validation, the sidebar (delete
  only after confirmation), the home page and the list page.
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
`{ field, message }`.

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
| GET    | `/api/lists`                                             | Lists of the current user in creation order: `[{ id, name }]`                                     |
| POST   | `/api/lists`                                             | Create a list from `{ name }`; `201` with the list                                                |
| PATCH  | `/api/lists/:id`                                         | Rename a list with `{ name }`; `200` with the list                                                |
| DELETE | `/api/lists/:id`                                         | Delete a list (from F3 on, with its tasks); `204`, see "Deleting a list"                          |

- **Data is private.** Every list request works only with the current
  user's lists. Another user's list answers `404`, exactly like a missing
  one.
- **List names** are trimmed and must then be 1–100 characters. Names may
  repeat.
- **Ids in the path** must be integers from 1 to 2147483647, written as
  plain decimal digits without a sign or leading zeros. Anything else, for
  example `abc`, `1e3` or `007`, gets `400 VALIDATION_ERROR`.

_Tasks, search and filters are coming with F3–F4._

## WebSocket notifications

_Coming in F5: address, authentication, message formats, notification
rules and the check interval._

## Deleting a list

Deleting a list **deletes all of its tasks** too (cascade delete). The app
asks for confirmation first: list menu (⋮) → **Delete** → confirm. There
is no undo. Tasks come with F3; from then on the confirmation also says
how many tasks will be deleted.

Through the API: `DELETE /api/lists/:id` answers `204`.

## Sample data

_Coming in F3._

## Time zone

"Today" (overdue tasks, due soon, due date filters) is calculated in the
server's time zone. Set `TZ` in `backend/.env` (for example
`Europe/Kyiv`) to use another one.

## Docker

Not provided: Docker is not available on the development machine.

## Development with Claude Code

_Coming at the end of the project._
