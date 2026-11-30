# Personal To-Do Manager

A full-stack MVP: to-do lists and tasks with search and filters, sign-in
with Google or GitHub, and real-time notifications about overdue and
due-soon tasks over WebSocket.

- **Frontend:** Angular 22, Angular Material 22 (Material 3, light theme)
- **Backend:** NestJS 12, plain WebSocket (`@nestjs/platform-ws`)
- **Database:** SQLite via Prisma 7
- **Tests:** Vitest in both apps

> **Status:** work in progress. The project skeleton (F0) is in place;
> sections marked _Coming in Fx_ are filled in as features land.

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
# fill in backend/.env, see "Environment variables"
npm run db:migrate
npm run dev
```

Then open:

- the app: <http://localhost:4200>
- the API docs (Swagger UI): <http://localhost:4200/api/docs>

`npm run dev` starts both apps. The frontend must run on port **4200**:
the OAuth callback URLs point there, and the dev server proxies `/api` and
`/ws` to the backend on port 3000.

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
<http://localhost:3000/api/docs>. The backend reads `backend/.env`; run it
through npm as above so that relative paths (the SQLite file) resolve from
`backend/`.

**Frontend** (Angular dev server, port 4200):

```bash
npm start -w frontend
```

The dev server proxies `/api` and `/ws` to `http://localhost:3000`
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

| Variable                                   | Example                                          | Purpose                                                                    |
| ------------------------------------------ | ------------------------------------------------ | -------------------------------------------------------------------------- |
| `PORT`                                     | `3000`                                           | Backend port                                                               |
| `FRONTEND_URL`                             | `http://localhost:4200`                          | Where the browser returns after sign-in; allowed WebSocket origin          |
| `DATABASE_URL`                             | `file:./dev.db`                                  | SQLite file, relative to `backend/`                                        |
| `JWT_SECRET`                               | 32+ random characters                            | Signs the session cookie and the OAuth state                               |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | —                                                | Google OAuth client                                                        |
| `GOOGLE_CALLBACK_URL`                      | `http://localhost:4200/api/auth/google/callback` | Must match the redirect URI in Google Cloud Console                        |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | —                                                | GitHub OAuth App                                                           |
| `GITHUB_CALLBACK_URL`                      | `http://localhost:4200/api/auth/github/callback` | Must match the callback URL of the GitHub OAuth App                        |
| `AUTH_TEST_LOGIN`                          | `false`                                          | `true` enables test sign-in without Google or GitHub (never in production) |
| `TZ`                                       | not set                                          | Time zone for "today"; the system time zone by default                     |

Generate `JWT_SECRET` with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The backend validates its configuration on startup and refuses to start
with a list of the invalid variables.

## Google OAuth setup

_Coming in F1 (sign-in)._

## GitHub OAuth setup

_Coming in F1 (sign-in)._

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

Covered so far: the API error format for an unknown route, the app shell
(header, navigation, main area). The list grows with each feature.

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

_The endpoint table is coming with F1–F4._

## WebSocket notifications

_Coming in F5: address, authentication, message formats, notification
rules and the check interval._

## Deleting a list

_Coming in F2._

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
