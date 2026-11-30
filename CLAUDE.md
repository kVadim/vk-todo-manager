# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working
with code in this repository.

## Project

Personal To-Do Manager, a full-stack MVP. Original task:
docs/requirements.md (acceptance is based on it). Stack, API, WebSocket
protocol and decisions: docs/spec.md. Modules and data flows:
docs/plans/00-architecture.md. Step-by-step plan and history:
docs/implementation-plan.md.

At session start a hook (.claude/hooks/session-context.mjs) prints the
current part of docs/implementation-plan.md: the first section with
unchecked steps.

## Workflow
- Work through docs/implementation-plan.md one step (one checkbox) at a
  time, in order. After each step, stop, report what was done and wait
  for the user to review it. Start the next step only after approval.
- Mark a step `[x]` only after the user approves it, never in advance.
- While writing code, add temporary comments in Russian above each
  function and at every non-obvious place, to make review easier. They
  are removed before submission (docs/implementation-plan.md, section 9).
  Until then this overrides any "avoid code comments" rule.

## Stack
- Node.js 22 LTS (>= 22.22.3), npm workspaces
- Frontend: Angular 22 (standalone components, zoneless, signals),
  Angular Material 22 (Material 3, light theme only, Material Icons from
  npm), SCSS (BEM). No PrimeNG: since v22 it needs a commercial license
  key
- Backend: NestJS 12 (ESM, oxlint), @nestjs/platform-ws (plain
  WebSocket), class-validator, @nestjs/swagger
- TypeScript ~6.0 everywhere: Angular 22.3 does not support 6.1 or 7.x
- Vitest 5 in both apps: npm 10 cannot install Vitest 4.1.x
- DB: SQLite via Prisma 7. Install Prisma packages as `@7`: the npm
  `latest` tag points to 8.0 RC. Ignore Prisma's "update available"
  banner.
- Auth: Passport (Google OIDC, GitHub OAuth), JWT in an HttpOnly cookie

## Layout
- frontend/ — Angular app, dev server :4200, proxies /api and /ws
- backend/ — NestJS API and WebSocket gateway, :3000
- shared/ — type-only TypeScript shared by both apps
- docs/ — requirements, spec, implementation plan, feature plans

## Commands (repo root)
- Install: `npm install` (its postinstall generates the Prisma client)
- DB: `npm run db:migrate` (migrate deploy + generate). New migration
  after a schema change: `cd backend && npx prisma migrate dev --name <name>`
- Dev, both apps: `npm run dev`. One app: `npm run start:dev -w backend`
  or `npm start -w frontend`. Never set `PORT` in the shell: `ng serve`
  takes it over any port setting and leaves :4200.
- Build: `npm run build`
- Tests: `npm run test` (backend unit, then backend e2e, then frontend)
- Lint and types: `npm run lint` (oxlint, ESLint, Prettier check),
  `npm run typecheck`. Format: `npm run format`
- One test file or test name:
  - backend unit: `cd backend && npx vitest run <path> -t "<name>"`
  - backend e2e: `cd backend && npx vitest run --config
    vitest.config.e2e.ts <path> -t "<name>"`
  - frontend: `npm run test -w frontend -- --include <path>
    --filter "<name>"`

## Architecture

Backend (backend/src):
- `configureApp()` (configure-app.ts) is the app setup shared by main.ts
  and the e2e tests: `/api` prefix, cookie-parser, WsAdapter, Swagger at
  `/api/docs`. The global ValidationPipe and exception filter are
  registered in AppModule (`APP_PIPE`, `APP_FILTER`), so tests get them
  too. The pipe uses `whitelist` + `forbidNonWhitelisted`: unknown fields
  return 400.
- Env variables are validated at startup in config/env.ts. A new
  variable goes there, to backend/.env.example, README and the `env`
  block of vitest.config.e2e.ts.
- ESM with `nodenext`: relative imports end in `.js`. The Prisma client
  is generated into src/generated/prisma (git-ignored), imported from
  `generated/prisma/client.js`. Prisma config: prisma7.config.ts.
- PrismaModule and ClockModule are global. `Clock` is an abstract class
  used as the DI token.

Frontend (frontend/src/app):
- `App` holds only the router outlet. Screens after sign-in are child
  routes of the `Shell` layout (layout/shell); `/login` stays outside it.
- Theme: `mat.theme` in styles.scss. Style with `--mat-sys-*` tokens and
  `mat.<component>-overrides`, no hard-coded colors; spacing in rem.

Across the stack:
- The browser talks only to :4200, which proxies `/api` and `/ws` to
  :3000. OAuth callback URLs point to :4200 too, so the cookie is set for
  that origin. No CORS.
- shared/ (`@vk-todo/shared`) is type-only: import it with `import type`.
  Its package exports only a `types` condition, so a value import fails.

Spec decisions that are easy to miss (not built yet):
- A global JWT guard protects every route; only auth endpoints carry
  `@Public()`, so new controllers are private by default.
- `Task.userId` duplicates the list owner so task queries filter by user
  directly. `dueDate` is a `YYYY-MM-DD` string compared as a string;
  `status` and `priority` are strings validated in DTOs, not enums.
- `Task.searchText` (lowercased title + description) is rewritten on
  every task save: SQLite `LIKE` ignores case only for Latin.
- WebSocket messages are `{ event, data }` (Nest WsAdapter). A missing or
  invalid cookie closes the socket with code 4401. Message types live in
  shared/.

## Tests
- Backend e2e tests use backend/test.db, recreated from the migrations
  before every run (test/global-setup.ts); test files run one by one.
  Test env variables are set in vitest.config.e2e.ts and take priority
  over .env.
- The required SSO test goes through the real callback endpoint with the
  provider mocked. It does not use `POST /api/auth/test-login`, which
  exists only with `AUTH_TEST_LOGIN=true` outside production.
- Fix "today" by overriding `Clock`; drive the notification interval with
  fake timers (`vi.useFakeTimers()`), never real waits.

## Rules
- Every query on lists, tasks and acks filters by the current user id.
  Another user's resource returns 404.
- Use the Clock provider for "today"; never `new Date()` in services.
- WebSocket connections are authenticated by the session cookie.
- Errors follow the format in docs/spec.md, section 7.2.
- Tests never call real Google or GitHub.
- Never read or print .env files. New variables go to
  backend/.env.example and README.
- Never edit an applied migration; add a new one.
- If a change contradicts docs/spec.md, stop and ask. Update the spec
  together with the code.

## Definition of done
- Tests for the feature are added and `npm run test` passes
- Lint and typecheck are clean
- README is updated if API, WebSocket messages or env variables changed
- Approved steps are checked in docs/implementation-plan.md, following
  the rules at the top of that file (date, "Факт:" notes for deviations)
