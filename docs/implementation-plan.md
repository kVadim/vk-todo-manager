# To-Do Manager — implementation plan and history

A step-by-step list of actions from an empty folder to submission. It starts as a plan, and as the work goes on the file becomes a history: what was done, when and how it was actually done.

- What we are building: [spec.md](spec.md), "spec" below. The original task: [requirements.md](requirements.md).
- How we work with Claude Code: the plan outside the repository, [Practical tasks - Claude Code plan.md](../../Practical%20tasks%20-%20Claude%20Code%20plan.md), "CC plan" below.
- The `SessionStart` hook shows Claude the first section of this file with unchecked steps, and the `/feature` skill checks off a feature's steps by the rules below.
- "(manual)": you do the step yourself, without Claude.

## How to keep this file

- **Order**: steps are done one at a time, top to bottom. Claude does a step, stops and waits for review; the next step starts only after your approval.
- **Step done**: after your review and approval, put `[x]` and add the date at the end of the line: `(2026-11-24)`. Steps are not checked in advance.
- **Done differently than planned**: add an "Actual:" line under the step: what was done differently and why.
- **Step cancelled or moved**: do not delete it: remove the checkbox, strike the text through `~~like this~~` and add the reason or where the step moved.
- **New step**: insert it in the right place marked "(added)".
- **Section closed**: add the date and the commit hash to the heading: `### F2 — lists — done 2026-11-27, a1b2c3d`.

Example:

```markdown
- [x] Check that `better-sqlite3` installed without errors (2026-11-24)
  - Actual: the prebuilt binary did not download because of the proxy, Visual Studio Build Tools were installed
```

---

## 0. Preparation — done 2026-11-21

- [x] The task analyzed: Practical tasks - summary.md (2026-11-19)
- [x] The To-Do Manager task chosen as the simplest of the three (2026-11-21)
- [x] A plan for working with Claude Code written (2026-11-21)
- [x] Stack chosen: Angular 22 and PrimeNG 22, NestJS 12, Prisma 7 and SQLite, Node.js 24 (2026-11-21)
  - Actual: Node.js 24 was replaced with the latest 22 (at least 22.22.3). It suits both the new project and older projects on 22.14, and there is no need to switch versions with nvm
  - Actual: PrimeNG 22 was replaced with Angular Material 22 in F0 (2026-11-30): from version 22 PrimeNG is distributed under a commercial license with a key
- [x] spec.md written (2026-11-21)
- [x] This implementation plan written (2026-11-21)

## 1. Environment (manual) — done 2026-11-22

- [x] Install the latest Node.js 22 with nvm: `nvm install 22.23.5`, `nvm use 22.23.5`, check `node --version` (at least 22.22.3) (2026-11-21)
  - The current 22.14 is too old for Angular CLI 22, and it does not support 25.3 at all. Older projects keep working on 22.23.5, the same LTS line. Do not remove 22.14 yet
- [x] Reinstall the global npm packages for the new version (nvm keeps them separately for each Node version): `npm install -g @anthropic-ai/claude-code vsts-npm-auth`, then `claude --version` (2026-11-21)
  - Actual: Claude Code updated to 2.1.330. Reinstall `vsts-npm-auth` if not done yet
  - The `vsts-npm-auth` tokens are in `%USERPROFILE%\.npmrc` and do not depend on the Node version
  - The Claude Code extension in VS Code updates itself and does not depend on the Node version (2.1.328 on 2026-11-21, the latest)
- [x] Run `/doctor` in a Claude Code session (2026-11-21)
- [x] Create a local `todo-manager` folder and run `git init` in it. The project is pushed to GitLab at the end, in section 9 (2026-11-21)
  - Actual: the folder is named `vk-todo-manager` and is in `Projects\Pratcical`. The branch was renamed from `master` to `main` (2026-11-22)
- [x] Google Cloud Console: create an OAuth client of type Web application with redirect URI `http://localhost:4200/api/auth/google/callback` (2026-11-22)
  - Actual: the client is named "VK Todo Manager local"
- ~~GitHub Developer Settings: create an OAuth App with Homepage URL `http://localhost:4200` and callback URL `http://localhost:4200/api/auth/github/callback`~~ — moved to F1 (2026-11-22)
- [x] Save the client id and secret in a password manager. Do not paste them into the chat (2026-11-22)
  - Actual: the Google values are saved; the GitHub values are saved in F1

## 2. Documents and git — done 2026-11-22, 6fb94c6

- [x] `docs/requirements.md`: the English text of the To-Do Manager task from Practical tasks.md (2026-11-22)
  - Actual: the text is verbatim; only Markdown markup was added: headings and lists
- [x] `docs/spec.md`: a copy of spec.md; remove or fix the link to the CC plan (2026-11-22)
  - Actual: spec.md and this file were not copied but moved from `Pratcical`, so there are no two versions
- [x] `docs/implementation-plan.md`: this file (2026-11-22)
- [x] `.gitignore`: `node_modules`, `dist`, `.env`, database files `*.db`, `.claude/settings.local.json`, `CLAUDE.local.md`, `.claude/worktrees/` (2026-11-22)
  - Actual: also added `coverage/`, `.angular/`, `.env.*` (except `.env.example`), SQLite journals, logs and system files
- [x] Commit (2026-11-22)

## 3. Basic Claude Code setup (CC plan, section 3) — done 2026-11-23, 47d2495

- [x] `CLAUDE.md` from the template in 3.1 (2026-11-22)
  - Actual: two lines added: read the current section of this plan before starting work (until there is a `SessionStart` hook), and a note that the npm scripts appear in F0
- [x] `CLAUDE.local.md` with personal preferences (2026-11-22)
- [x] `.claude/settings.json` with the permissions from 3.2 (2026-11-22)
- [x] Hook `.claude/hooks/protect-secrets.mjs`, registered in `settings.json` (3.3) (2026-11-22)
  - Actual: the script was tested directly: `.env` and `.env.local` are blocked for Read, Write, Grep, Bash and PowerShell, including by a path like `C:\...\backend\.env`; `.env.example` and `process.env` in code pass
- [x] Check: the hook blocks a request to "read backend/.env"; `/permissions` and `/hooks` show the settings (2026-11-23)
  - Actual: Read was stopped by the `deny` rule from `settings.json` even before the hook, and `cat backend/.env` through Bash was stopped by the hook. There is no `backend/` folder yet; repeat the check on a real file after F0
- [x] Commit (2026-11-23)

## 4. Spec review and architecture (CC plan, section 4) — done 2026-11-23, b5580b4

- [x] Plan mode: Claude compares `requirements.md` with the spec, looks for contradictions and gaps, proposes backend modules and frontend components (2026-11-23)
- [x] The spec fixed after the discussion (2026-11-23)
  - Actual: this plan was fixed too: `searchText` moved from F4 to F3, and F4 got steps for the "All tasks" view
- [x] The architecture saved in `docs/plans/00-architecture.md` (2026-11-23)
- [x] A rule about temporary review comments in the code, in `CLAUDE.md`, Workflow section (added) (2026-11-23)
- [x] Commit (2026-11-23)

## 5. F0 — skeleton (spec, section 13) — done 2026-11-30, ba2d805

There is no `/feature` skill yet, so F0 is done like this: in plan mode Claude writes a plan, you approve it, then the implementation goes in blocks following the list below.

**Root**

- [x] `package.json` with npm workspaces (`frontend`, `backend`, `shared`) and `engines`, a `.nvmrc` file (2026-11-29)
- [x] `.gitattributes` with the line `* text=auto eol=lf` (added): git on Windows converts line endings to CRLF, while Prettier expects LF and otherwise flags every file (2026-11-29)

**Backend**

- [x] A NestJS 12 project in `backend/`, created with the Nest CLI (2026-11-29)
  - Actual: the ESM template (`--type esm`). Vitest 5.1.2 instead of 4.1 from the template: npm 10 from Node 22 fails on the Vitest 4.1.x peer dependencies (`Cannot read properties of null (reading 'edgesOut')`). oxlint 1.95 and `oxlint-tsgolint` 7.0.2009. Removed the `AppController` and `AppService` examples, `AGENTS.md`, `README.md`, the nested `.gitattributes`, the `deploy` script and `@nestjs/mau`; `.prettierrc` moved to the root
- [x] `@nestjs/platform-ws` and `WsAdapter` (2026-11-29)
  - Actual: `WsAdapter` is set up in `src/configure-app.ts`, the setup shared by `main.ts` and the e2e tests
- [x] Prisma strictly version 7 (`prisma@7`, `@prisma/client@7`, `@prisma/adapter-better-sqlite3`), the `User` model, the first migration (2026-11-29)
  - Actual: the config is named `prisma7.config.ts`: in Prisma 7.10 this is the main name, and `prisma.config.*` is considered outdated. `migrate dev` in Prisma 7 does not generate the client, so the backend has `postinstall: prisma generate`. `User` has no notification settings yet; a migration adds them in F5. A vulnerability in `effect@3.20.0` (a dependency of the Prisma CLI) is closed with an `overrides` to 3.22.5 in the root `package.json`: `npm audit fix` suggested going back to Prisma 6. The database `backend/dev.db` is the same file for the CLI and the adapter
- [x] `better-sqlite3` installed without errors (2026-11-29)
  - Actual: 12.11.1 came as a dependency of the Prisma adapter; npm downloaded the prebuilt binary, Build Tools were not needed
- [x] The `/api` prefix, a global `ValidationPipe`, an exception filter with the format from spec 7.2, the `Clock` provider, Swagger at `/api/docs` (2026-11-29)
  - Actual: added `ConfigModule` checking `PORT`, `FRONTEND_URL`, `DATABASE_URL` at startup, and cookie-parser. The pipe and the filter are registered through `APP_PIPE` and `APP_FILTER` so they also apply in tests. Added to spec 7.2: `details` only for validation errors, broken JSON gives 400 `VALIDATION_ERROR`, for 4xx statuses outside the table `error` is the status name
- [x] `backend/.env.example` with all variables from spec 11 (2026-11-30)
- [x] `backend/.env` with the real Google values (manual). The GitHub values are added in F1 (2026-11-30)
- [x] Intermediate commit: root and backend (added) (2026-11-30, fcd1719)

**Frontend**

- [x] An Angular 22 project in `frontend/`, created with the Angular CLI (SCSS, routing) (2026-11-30)
  - Actual: the project is zoneless from the start, tests on Vitest. TypeScript `~6.0.3` and Vitest `^5.1.2`, as in the backend. Removed the nested `README.md`, `.vscode/`, `.prettierrc`, `prettier`, the `packageManager` field and `.gitignore` (what the frontend needs is already in the root one). `.editorconfig` moved to the root and applies to both apps
- ~~PrimeNG 22, Aura theme, PrimeIcons, light theme only~~ — cancelled: PrimeNG 22, its themes and PrimeIcons 8 moved to the commercial PrimeUI license with a key (spec 2)
- [x] Angular Material 22: Material 3 theme, light only, Material Icons from npm (added) (2026-11-30)
- [x] `proxy.conf.json`: `/api` and `/ws` to `localhost:3000` (2026-11-30)
  - Actual: checked with `ng serve` on port 4300, because 4200 was taken by another process. `/api/docs` through the proxy serves Swagger, `/api/nope` gives a 404 from the backend. The WebSocket through the proxy is checked in F5
- [x] An empty shell: header, sidebar, main area (2026-11-30)
  - Actual: the shell is a separate `layout/shell` component (route `''`), and `App` contains only `router-outlet`: the sign-in page in F1 will have no header or panel. The template test `should render title` fails until step 17: it looked for the removed Angular placeholder
- [x] Intermediate commit: frontend (added) (2026-11-30, 0db6ed3)

**Shared**

- [x] `shared/` with shared types (types only), linked into both apps (2026-11-30)
  - Actual: the `@vk-todo/shared` package is linked as a `devDependency`, with only the `types` condition in `exports`, so a value import fails right away. The 7.2 error types moved from the backend, and the frontend got `isApiError()` for the F1 interceptor. `nest build` did not go beyond `rootDir`: TypeScript does not build files from `node_modules`
- [x] ESLint and Prettier in both apps (2026-11-30)
  - Actual: the backend uses oxlint from the Nest template instead of ESLint (the step 3 decision), the frontend uses ESLint (angular-eslint 22.8). `ng add` pinned typescript-eslint 8.72.2 with vulnerabilities; raised to `^8.74.0`. Prettier: one config in the root with `parser: angular` for templates; `*.md` and `.claude/` are excluded, documents are formatted by hand. 7 files from the Nest CLI and the Angular CLI were on disk with CRLF; converted to LF, and `end_of_line = lf` added to `.editorconfig`
- [x] Root scripts `dev`, `test`, `lint`, `typecheck`, `build`, `db:migrate` (2026-11-30)
  - Actual: added `format` (`prettier --write .`); `lint` also runs `prettier --check .`. The frontend `test` is `ng test --watch=false`, and `test:watch` is for watch mode. `typecheck` is a script in each part, and the root one runs them in turn
- [x] One simple test in the backend and in the frontend (2026-11-30)
  - Actual: backend: an e2e test `GET /api/nope` → 404 in the 7.2 format through `AppModule` and `configureApp()`; the `test.db` database is recreated in `globalSetup`, files run one by one (`fileParallelism: false`), test variables are set in the Vitest config and take priority over `.env`. The unit config has `passWithNoTests` while there are no unit tests. Frontend: `App` with the real routes renders `header`, `nav` and `main` (the template test was removed)
- [x] A README draft: what is needed to run it and a quick start (2026-11-30)

**Check**

- [x] From scratch: `npm install` → `npm run db:migrate` → `npm run dev` → `http://localhost:4200` and `http://localhost:4200/api/docs` open (2026-11-30)
  - Actual: checked on a clean copy in a separate folder (only the files git sees) instead of deleting `node_modules` in the working copy: no `rm -rf`, and a check that nothing is missing from git. The copy has no `.env`, so `FRONTEND_URL` and `DATABASE_URL` were passed through the environment. Found: `ng serve` takes `PORT` from the environment over any port setting; the README warns not to set `PORT` in the environment
- [x] `npm run test`, `npm run lint`, `npm run typecheck` pass (2026-11-30)
- [x] Commit (2026-11-30)

## 6. More Claude Code setup (CC plan, sections 4–6) — done 2026-11-30, a7b8a7e

- [x] `/init`: add the real commands to `CLAUDE.md`, remove what is not needed (2026-11-30)
  - Actual: added the Architecture and Tests sections, commands for a single test (checked), build, formatting and a new migration. The "Before starting work…" line stays until the `SessionStart` hook (step 5). There are no Cursor, Copilot, Codex or Gemini rules
- [x] Rules in `.claude/rules/`: `backend.md`, `frontend.md`, `websocket.md`, `testing.md` (4.1) (2026-11-30)
  - Actual: `frontend.md` targets Angular Material instead of PrimeNG. The rules do not repeat `CLAUDE.md`, only topic details. The `websocket.md` paths follow the module names from the architecture; the files do not exist yet
- [x] Hook `format.mjs` (`PostToolUse`): formats the changed file (4.2) (2026-11-30)
  - Actual: only Prettier through its Node API, without `eslint --fix`: linter autofixes change code, and they are visible through `npm run lint`. The exclusions are the same as for `prettier --check .`; the hook never blocks work
- [x] Hook `quick-check.mjs` (`Stop`): lint and type check, guarded with `stop_hook_active` (4.2) (2026-11-30)
  - Actual: the checks run only if code changed (not `*.md`, `docs/`, `.claude/`) and something changed since the last successful check; a fingerprint of the changed files is kept in the system temp folder. `lint` and `typecheck` run in parallel (~9 s)
- [x] Hook `session-context.mjs` (`SessionStart`): shows the first section of this file with unchecked steps (4.2) (2026-11-30)
  - Actual: in a section with subsections (7) only the first subsection with unchecked steps and the section's intro paragraph are shown; otherwise all of F1–F5 would end up in the context. The "Before starting work…" line in `CLAUDE.md` was replaced with a note about the hook
- [x] Each hook tested with test JSON and visible in `/hooks` (2026-11-30)
  - Actual: all four hooks were run by one script (12 cases). `protect-secrets` was checked on the real path `backend/.env`, which closes the deferred check from section 3; the file itself was not read
- [x] Agents `test-writer`, `security-reviewer`, `requirements-auditor` (5) (2026-11-30)
  - Actual: the agents were extended with what took shape in F0 (how e2e works, run commands) and with spec decisions (Origin on the WebSocket, `SameSite=Lax`, `@Public()`); all of them are forbidden to read `.env`
- [x] Agent `frontend-test-writer` based on your `angular-unit-tester`, adapted to Angular 22 and Vitest (5) (2026-11-30)
  - Actual: the rules of the personal agent were carried over almost entirely; Jasmine replaced with Vitest mocks and matchers, `flushEffects` with `TestBed.tick()`, Material harnesses and `HttpTestingController` added
- [x] Skills `/feature`, `/check`, `/acceptance` (6) (2026-11-30)
  - Actual: `/feature` goes through a feature's steps from section 7 one at a time with approval after each (Workflow), tests through `test-writer` and `frontend-test-writer`, `requirements-auditor` before the feature commit. `/check` runs all checks to the end. `/acceptance` also checks section 7 "Deliverables"
- [x] Check: `/agents` shows the agents, `/check` passes (2026-11-30)
  - Actual: the `/agents` wizard was removed from Claude Code. The agents were confirmed by the list Claude Code loaded by itself from `.claude/agents/` (all four, with descriptions and tools). `/check`: lint, typecheck, test, build, 4 of 4
- [x] Commit (2026-11-30)

## 7. Features F1–F5

Each feature goes through one cycle (CC plan, 8.2): `/clear` → `/feature F<n>` → approve the plan → implementation → tests → review → look at `git diff` yourself → commit. Below is what should come out of it.

### F1 — sign-in with Google and GitHub (spec 6) — done 2026-12-11, 2aee10c

- [x] GitHub Developer Settings: create an OAuth App with Homepage URL `http://localhost:4200` and callback URL `http://localhost:4200/api/auth/github/callback`; save the Client ID and secret in a password manager and put them into `backend/.env` (manual, moved from section 1) (2026-12-10)
- [x] Plan approved: `docs/plans/F1-auth.md` (2026-12-11)
- [x] Backend: Google (OIDC and PKCE) and GitHub strategies, `state` check, the `todo_session` cookie, `/api/auth/me`, sign-out, test login behind `AUTH_TEST_LOGIN` (2026-12-11)
  - Actual: until F5 `/api/auth/me` returns no `notificationSettings`: `User` has no settings fields yet. The GitHub strategy is created with `allRawEmails: true`: without this option `passport-github2` takes the primary email without checking `verified`. `APP_GUARD` is declared in `AuthModule`, not in `AppModule`. Test login is registered through `ConditionalModule` from `@nestjs/config`. Checked by running: redirects to Google (with PKCE) and GitHub, `oauth_failed` on an invalid `state` and on a decline, 401 without a cookie
- [x] Frontend: sign-in page with the `oauth_failed` error, `provideAppInitializer` calling `/me`, guards, interceptor (401 → `/login`), user menu with Logout (2026-12-11)
  - Actual: the `SKIP_ERROR_HANDLING` marker (the interceptor does not handle the `/me` and `logout` requests) lives in `core/http-context.ts`, so the service and the interceptor do not import each other in a cycle. `UserMenu` sits right in the `Shell` header; `AppHeader` comes in F5. `app.spec.ts` was rewritten for the guards. The proxy was checked on port 4300 (4200 was taken by another process): browser navigations to `/api/auth/*` reach the backend. The initial bundle is 480 kB with a 500 kB warning threshold
- [x] SSO tests for both providers (spec 10.1) (2026-12-11)
  - Actual: besides the required SSO test (`auth-sso.e2e-spec.ts`, 19 tests), there are tests of the session and sign-out (`auth-session.e2e-spec.ts`), of test login turned on (`auth-test-login.e2e-spec.ts`, the flag through `vi.hoisted()`), and unit tests of the test login condition and of the profile mapping. Helpers `createTestApp()` and `createSession()` are for the F2–F5 tests. `nock` intercepts the code exchange without extra setup; the `oauth` library sends Google's token in the `access_token` query
- [x] Frontend tests: `AuthService`, guards, interceptor, sign-in page, user menu (`frontend-test-writer`) (added) (2026-12-11)
  - Actual: 18 new tests in 5 files; the sign-in page is tested through its template (link URLs, the error block), the user menu through the class logic
- [x] `security-reviewer`: no serious findings (2026-12-11)
  - Actual: no critical or high ones; by decision 2 medium and 4 low ones were fixed (`docs/plans/F1-auth.md`, section 12): `iat` no earlier than the user's `createdAt`, the test login `providerUserId` prefixed with `test-`, the backend listens on `127.0.0.1` only, 403 on state-changing requests with a foreign `Origin`, the state cookie cleared on every callback, log text sanitized, stricter checks of `FRONTEND_URL` and `NODE_ENV`. The spec was updated (3, 6, 7.1, 7.2, 11). L4 (`aud` in the JWT) and L6 (Google's token in the query) were not fixed; the reasons are in the feature plan
- [x] Manually: sign-in with real Google and GitHub, the session survives a page reload, sign-out works (2026-12-11)
  - Actual: GitHub worked the first time. Google at first returned to `/login?error=oauth_failed`, and the backend log said `TokenError: The provided client secret is invalid`: the secret in `backend/.env` was written correctly, but the Google client no longer accepted it. A new secret was issued in Google Auth Platform → Clients (Add secret), and after restarting `npm run dev` the sign-in works. The `WARN [OAuth …] Sign-in failed` line in the backend console showed the cause right away
- [x] README: Google and GitHub OAuth setup, environment variables (2026-12-11)
  - Actual: besides the provider setup and the variables, added the "Sign-in and sessions" and "Test sign-in" sections, a table of the sign-in endpoints, the 403 rule for a foreign `Origin`, what the tests cover, typical Google errors (including "client secret is invalid")
- [x] Commit (2026-12-11)
  - Actual: before the commit, `requirements-auditor`: nothing MISSING; per its findings the documents were fixed (feature plan 2.4, spec 6, README). Optional tests not added: the env check at startup and the `Secure` flag in production, the `provideAppInitializer` wiring, the `**` redirect, the test login log

### F2 — lists (spec 5, 7.3, 9.2) — done 2026-12-12, 25fd441

- [x] Plan approved: `docs/plans/F2-lists.md` (2026-12-11)
- [x] Backend: the `List` model and migration, `GET`, `POST`, `PATCH`, `DELETE /api/lists`, cascade delete (2026-12-11)
  - Actual: the cascade in F2 is only from `User` to `List`; the task cascade and the `taskCount`/`openTaskCount` counters come in F3 with the `Task` model, and until then a list is `{ id, name }`. Added `common/parse-id.pipe.ts` (path `id` 1…2147483647, otherwise 400 with `details`, spec 7.1 clarified) and `common/not-found.ts` (P2025 → 404). Checked by running against a temporary database: user isolation, validation, the cascade from the user (`better-sqlite3` turns foreign keys on by default)
- [x] Frontend: sidebar, New list, Rename, Delete with confirmation, the "no lists" empty state, `MatProgressBar` while loading, routes `/` and `/lists/:listId` (2026-12-11)
  - Actual: the sidebar is a custom `ul` of links, not `mat-nav-list` (a menu button inside a link is invalid HTML). The redirect to `/` after deleting the open list is done by `TaskListPage`, not by the panel. `/lists/:listId` is a stub in F2 (the name and "No tasks yet"). All screens moved to `loadComponent`: the initial bundle had grown to 682 kB with a 500 kB budget, and is 444 kB after
- [x] Tests: creating a list; another user's list gives 404 (2026-12-11)
  - Actual: `backend/test/lists.e2e-spec.ts`, 28 tests: besides creation and other users' lists, rename and delete, validation of the name and the path `id`, 401 without a session, the cascade on user deletion
- [x] Frontend tests: `ListsStore`, list dialog, home page, sidebar, list page (`frontend-test-writer`) (added) (2026-12-11)
  - Actual: 28 tests in 5 files. The agent found a bug in `ListDialog`: the error text under the field did not change when "empty" became "too long" (the `computed` depended on the field status, which stayed `INVALID`). Fixed by depending on the field value, test added
- [x] `security-reviewer`: list endpoints: owner in every query, 404 for another user's data, input validation (added) (2026-12-11)
  - Actual: no critical, high or medium findings; 5 low ones and one informational were fixed (`docs/plans/F2-lists.md`, section 10). The main one: the global `ValidationPipe` converted the path `id` to a number before `ParseIdPipe`, so `1e3`, `0x10`, `+1` passed; now path parameters are checked as strings (spec 7.1 clarified). L6 (invisible characters in the name, a limit on the number of lists) was not fixed
- [x] Manually: create, rename and delete a list; the empty state; reloading the page on `/lists/:id`; the address of a missing list (added) (2026-12-12)
  - Actual: all 13 check items passed, including validation in the dialog, deleting the open list without a toast, keyboard focus in the panel and the isolation of a second account
- [x] README: a section on deleting a list (2026-12-12)
  - Actual: besides the "Deleting a list" section, the list endpoints and rules (`404` for another user's data, the name, the `id` format) in the API section, F2 tests in the Tests section
- [x] Commit (2026-12-12)
  - Actual: before the commit, `requirements-auditor`: nothing MISSING; the README line about deleting tasks (from F3 on) was fixed. Optional tests not added: the error and loading in the sidebar, "Create list" on the home page, rename and highlighting in the panel, `ConfirmDialog`/`EmptyState`, duplicate names, the 401 branch in `@CurrentUser()`
- [x] `/fewer-permission-prompts`: add frequent safe commands to `allow` (CC plan 3.2) (2026-12-12)
  - Actual: based on the last 50 sessions, 8 rules added: `npm view *`, `npm ls *`, the exact `npm run lint`/`test`/`typecheck`/`build` (with arguments they were already allowed), the exact `npm audit` (without `fix`) and `mcp__claude-vscode__getDiagnostics`. Not added: interpreters and `npx` (arbitrary code), changing commands, `curl`, read-only git commands and what Claude Code allows by itself

### F3 — tasks (spec 5, 7.3, 9.3, 9.6) — done 2026-12-12, 0ea1f12

- [x] Plan approved: `docs/plans/F3-tasks.md` (2026-12-12)
- [x] Backend: the `Task` model and migration, create, edit, delete, sorting, the `taskCount` and `openTaskCount` counters in `/api/lists`, `POST /api/sample-data` (2026-12-12)
  - Actual: done together with the next step (`searchText` must be in the first `Task` migration). The counters come from one `groupBy` by (`listId`, `status`) and are also in the `POST`/`PATCH /api/lists` responses. In DTOs `null` is allowed only in `dueDate` (in `POST` too), and `dueDate` is a real calendar date; spec 7.3 clarified. The data of the earlier F2 tests was extended with the counters. Checked by running against a temporary database
- [x] Backend: the `searchText` field in the `Task` model from the first migration; the service fills it on every save (added, moved from F4) (2026-12-12)
  - Actual: `toSearchText()` joins the title and the description with a newline and applies `toLowerCase()`; when only one of the fields changes, the other comes from the current task. Checked on Cyrillic text (a mixed-case title becomes lower case)
- [x] Frontend: task list, quick status change, create and edit dialog with validation, delete with confirmation, the empty state, `MatProgressBar` while loading, server errors at the fields, the "Create sample data" button (2026-12-12)
  - Actual: tasks load through `httpResource` by the numeric list `id`; after changes, the tasks reload and `ListsStore.refresh()` runs (counters without the progress bar). 400 errors at the fields: the `INLINE_VALIDATION_ERRORS` marker (the interceptor shows no toast) and `applyServerErrors()`; error texts are a `computed` of `control.events`, and `ListDialog` from F2 was moved to the same approach. Sample data is `ListsStore.createSampleData()`. Spec 9.6 clarified. The initial bundle is 470 kB
- [x] Tests: creating a task, access to another user's tasks, the validation error format; the form test on the frontend (`frontend-test-writer`) (2026-12-12)
  - Actual: backend: `tasks.e2e-spec.ts` (the required tests of 10.1 and the error format of 10.2, sorting, counters, cascade, `searchText`), `sample-data.e2e-spec.ts` with a replaced `Clock`, unit tests of sorting, `searchText` and the date check; `createTestApp()` got optional provider overrides. Frontend: the required task form test, the task row, dates, interceptor, list page (moved to `HttpTestingController`), store, list dialog, panel, home page. Total: backend 61 unit + 160 e2e, frontend 98
- [x] `security-reviewer`: task and sample data endpoints: owner, 404, input validation, field injection (added) (2026-12-12)
  - Actual: no critical, high or medium findings. Low ones fixed: P2003 when creating a task in a deleted list → 404; body and query depth over 10 levels → 400 (previously 500 because of `class-transformer`); a second concurrent sample data request → 409; string length by `String.length`, as in the form (`@MaxTextLength()`); `listId` in the address only in decimal form. Added tests of the task `userId` in the database, `Origin`, arrays and objects in fields, 401 on form requests, a late sample data response. Spec 5, 7.2, 7.3, 9.1 clarified; details in section 10 of the F3 plan. Total: backend 74 unit + 183 e2e, frontend 106
- [x] Manually: create sample data, change statuses, edit and delete a task (2026-12-12)
  - Actual: also checked sorting and the overdue marker, errors at the fields, deleting a list with tasks (the task count in the confirmation), the addresses `/lists/01`, `/lists/abc` and reloading the list page
- [x] README: a section on sample data (2026-12-12)
  - Actual: besides the "Sample data" section, task endpoints and rules in "API", list counters, "Deleting a list" without the "from F3" notes, F3 test coverage
- [x] Commit (2026-12-12)
  - Actual: before the commit, `requirements-auditor`: everything in the F3 scope is done, no contradictions between code, spec and README. The frontend markup tests it marked as uncovered (the empty state and the progress bar of the list page, the status change in the row, the counter in the panel) were not added, by decision

### F4 — search and filters (spec 7.3, 7.4, 9.1–9.4) — done 2026-12-12, 67afaec

- [x] Plan approved: `docs/plans/F4-search-filters.md` (2026-12-12)
- [x] Backend: ~~the `searchText` field and a migration that fills it for existing tasks;~~ the `search`, `status`, `priority`, `due` parameters (2026-12-12)
  - The `searchText` field moved to F3: SQLite `lower()` lowercases only Latin letters, and an SQL migration would have broken Cyrillic search (2026-11-23)
  - Actual: done together with the next step: both queries go through one `find()` method. Prisma does not escape `%` and `_` in `contains` (`50%` found `500`), so the substring is matched in code (`searchMatcher()`), and status, priority and due date are a Prisma condition. Invalid, empty, repeated and unknown parameters give 400 (`TaskQueryDto`, spec 7.4 clarified). Checked by running against a temporary database
- [x] Backend: `GET /api/tasks`: tasks of all lists with the same filters and sorting (added) (2026-12-12)
- [x] Frontend: search with a 300 ms delay, filters, query parameters, "Reset filters", the "No tasks match" state (2026-12-12)
  - Actual: the `TaskFilters` panel; parsing the address is `task-query.ts`. Invalid filter values in the address are ignored, and a filter change replaces the history entry (spec 9.1, 9.4 clarified). Beyond the plan: while results for new filters load, the previous ones stay visible (`httpResource` resets its value when the parameters change); the search field keeps a typed space and unsent text when a filter is selected
- [x] Frontend: "All tasks": a sidebar item, the `/tasks` route, the list name on a task, a list select in the New task dialog (added) (2026-12-12)
  - Actual: `/tasks` is the same `TaskListPage` without `listId`. Without a single list New task is disabled (spec 9.6 clarified). The List field in the dialog is disabled when not shown, and `applyServerErrors()` skips disabled fields: a server error for a hidden field goes into the general text
- [x] Tests: `due` boundaries with a fixed `Clock`, Cyrillic search (2026-12-12)
  - Actual: done together with the next step: one file `test/task-filters.e2e-spec.ts` (`test-writer`), 35 tests: `due` boundaries (including across the end of a month and a year), Cyrillic search, `%` and `_` as plain characters, combined filters, 400 on invalid parameters, the order of `GET /api/tasks` across all lists. Total: backend 74 unit + 218 e2e
- [x] Test: user B's `GET /api/tasks` has none of A's tasks (added) (2026-12-12)
- [x] Frontend tests: parsing filters from the address, the search delay, "No tasks match", "All tasks", the list select in the dialog (added) (2026-12-12)
  - Actual: `frontend-test-writer`: `task-query.spec.ts`, `task-filters.spec.ts` (the real template, fake timers), `form-errors.spec.ts`; the list page: filters, "All tasks" and the empty states with the real template; the task row and the dialog. The "All tasks" link in the sidebar is not covered by a test; it is checked by hand. Total: frontend 146
- [x] `security-reviewer`: `GET /api/tasks` and query parameters: owner, 404, input validation, injection into `LIKE` (added) (2026-12-12)
  - Actual: no critical, high or medium findings, isolation holds. Fixed L1 (`/tasks?listId=` switched the page to a list: the mode now comes from the route's `data.mode`, test) and L2 (the search query is lowercased once). The rest was not fixed by decision; see section 10 of the F4 plan. Total: frontend 147
- [x] Manually: Cyrillic search, filters, reloading the page with filters, "Reset filters", "All tasks", creating a task from "All tasks" (added) (2026-12-12)
  - Actual: also checked "Back" after changing filters, resetting filters when going to another list, an invalid value in the address, the "All tasks" item in the sidebar and `/tasks?listId=`
- [x] README: search and filter parameters, `GET /api/tasks` (added) (2026-12-12)
  - Actual: a "Search and filters" subsection in "API" (parameters, due categories, 400 on invalid parameters, filters in the page address), a `GET /api/tasks` row in the table, F4 test coverage
- [x] Commit (2026-12-12)
  - Actual: before the commit, `requirements-auditor`: all F4 requirements are implemented, the CLAUDE.md rules are followed. Per its findings: the "Create a list first" hint in "All tasks" only after the lists have loaded, spec 7.4 and README clarified on empty values (an empty `search` adds no condition), an "Actual" note in the F4 plan about the `'all'` value. Tests of the "All tasks" link in the panel and of an empty and a repeated `search` were not added, by decision

### F5 — WebSocket notifications (spec 8, 9.5) — done 2026-12-13, f01f29f

- [x] Plan discussed in plan mode and approved: `docs/plans/F5-notifications.md` (2026-12-13)
  - Actual: the plan was written by the `/feature` skill into the file and discussed in the chat, without plan mode
- [x] Backend: the `NotificationAck` model, notification settings in `User`, a migration (2026-12-13)
  - Actual: migration `add_notifications`; SQLite recreates the `User` table, and the `dev.db` data was checked after the migration
- [x] Backend: the `/ws` gateway, cookie authorization (code 4401), computing notifications, sending on connect, by the timer, after `subscribe` and `ack` (2026-12-13)
  - Actual: done together with the next step. Client messages are parsed by hand, without `@SubscribeMessage`: the global guard and filter did not change, and a message cannot be handled before the connection check. `subscribed` also arrives on connect, the set after `ack` goes to every tab, `maxPayload` is 16 KB, `ack` takes up to 1000 ids (spec 8 clarified). Checked by running with a `ws` client, including a tick after 30 s
- [x] `shared/`: types of all WebSocket messages (2026-12-13)
- [x] Frontend: a WebSocket service with reconnects, the connection indicator, the bell with the panel, Mark as read and Mark all as read, type and interval settings, toasts by the rules of spec 9.5 (2026-12-13)
  - Actual: no separate `AppHeader`: the indicator and the bell are in the `Shell` header. Before the first connection the indicator shows "Connecting…", and the summary toast is only for the first set after sign-in (spec 9.2, 9.5 clarified). The panel is a `CdkConnectedOverlay` with a focus trap; the sets for toasts are an `Observable` so none gets lost
- [x] WebSocket tests from spec 10.1, user isolation included (2026-12-13)
  - Actual: `test-writer`: `test/notifications.e2e-spec.ts` (31 tests; the interval runs on fake `setInterval`/`clearInterval`, the "nothing arrived" check is a 300 ms pause), unit tests of the rules and of cookie parsing. The isolation test was verified: without the user filter it fails. Total: backend 89 unit + 249 e2e
- [x] Frontend tests: connection and reconnects, toast rules, panel, bell, indicator (added) (2026-12-13)
  - Actual: `frontend-test-writer`, 43 tests; the panel with the real template and the Material harness. The tests found a bug: `viewChild('button')` on a button with `MatIconButton` returned the component, and the panel did not close; fixed with `read: ElementRef`. Hiding the badge at zero is checked only through `count()`. Total: frontend 190
- [x] `security-reviewer`: no serious findings (2026-12-13)
  - Actual: no critical or high ones. Fixed medium M1 (a message queue per connection, more than 10 queued gives `1008`) and M2 (at most 10 connections per user, a drop at more than 1 MB in the send buffer), with tests; the limits are in spec 8.1. Low and informational ones were not fixed by decision; see section 10 of the F5 plan. Total: backend 89 unit + 252 e2e
- [x] Manually: a summary toast arrives on sign-in; after a task's due date changes a new notification arrives; a read notification does not come back after a page reload (2026-12-13)
  - Actual: also checked the panel (going to a list, Escape, an outside click), Mark all as read, settings after a page reload, two tabs, the indicator when stopping and starting the backend. On request all toasts moved to the top center (`MAT_SNACK_BAR_DEFAULT_OPTIONS`, spec 9.6 clarified). The redirect to `/login` when the page loaded before the backend was up was left as is: any `/api/auth/me` error counts as "not signed in", and the session cookie stays intact
- [x] README: a WebSocket section (message formats, rules, interval) and a section on the time zone (2026-12-13)
  - Actual: a "WebSocket notifications" section: connection and limits, rules, when the server sends the set, examples of all messages, the UI; "Time zone" extended with notifications; F5 test coverage
- [x] Commit (2026-12-13)
  - Actual: before the commit, `requirements-auditor`: the F5 requirements are met. Per its findings: `notificationSettings` was not added to `/api/auth/me`; the settings arrive only in the `subscribed` message (spec 6 and the F1 plan fixed); the 300 ms pause in tests was replaced with a probe message, and the tick goes through the connection queue; a constant error text for an extra field in `data` (L2); a limit of 400 ids in `ack` and sending in batches (L4); an error in one tab does not affect the others. Section 11 of the F5 plan. Total: backend 89 unit + 253 e2e, frontend 191

## 8. UI check in the browser and F6 (CC plan 7, spec 9) — done 2026-12-13, 491a311

- [x] Playwright MCP: `claude mcp add --scope project playwright -- npx @playwright/mcp@latest`, `.mcp.json` in git (2026-12-13)
  - Actual: on Windows without WSL, Claude Code runs MCP servers through `npx` only with a `cmd /c` wrapper, so the command is `claude mcp add --scope project playwright -- cmd /c npx @playwright/mcp@latest` (in Git Bash with `MSYS_NO_PATHCONV=1`). The browser is the installed Google Chrome. The server was approved through `/mcp`
- [x] `AUTH_TEST_LOGIN=true` in `backend/.env` for local checks (2026-12-13)
  - Actual: the flag was picked up only after restarting `npm run dev`: the backend reads the file at startup, and watch mode does not track it. Checked: `POST /api/auth/test-login` with an empty body answers 400, not 404
- [x] Agent `ui-reviewer` (CC plan 5) (2026-12-13)
  - Actual: `.claude/agents/ui-reviewer.md`; no `tools` field, so the Playwright MCP tools are available, and `disallowedTools: Edit, Write, NotebookEdit, Bash`: Bash is forbidden beyond the CC plan so the agent cannot change files through commands. Sign-in is `POST /api/auth/test-login` from the page as user `test-ui-reviewer`
- [x] `ui-reviewer` checked the 375px and 1280px widths, the list of findings received (2026-12-13)
  - Actual: five findings. Blocker: no narrow layout: the `side` panel is always open, no menu button and no cards, horizontal scrolling. Major: the notification panel at 375px goes past the left edge; focus is barely visible on icon buttons and the `mat-select` in the task row. Minor: the task load error is not centered like the empty states; the toast at 375px covers the header. Playwright MCP saves screenshots to the repository root and page snapshots to `.playwright-mcp/`: the screenshots were removed from the repository, and `.playwright-mcp/` was added to `.prettierignore` (git already ignores it)
- [x] Fixed: `MatSidenav` in `over` mode on a narrow screen, tasks as cards, hover and focus, consistent spacing, all empty and loading states (2026-12-13)
  - Actual: the panel mode is switched by `BreakpointObserver` (`width < 768px`) in `Shell`, with the same threshold in the styles through `@media`. The panel closes after following a link. On a wide screen it no longer closes on Escape: before, it could be closed that way with no means to open it again. On a narrow screen the header has no logo, the connection indicator is an icon and the user menu is the avatar; the labels are visually hidden (added to spec 9.2). Focus: `mat.strong-focus-indicators()` globally (2px, `primary`), and `mat-select` has its own outline through `:has(:focus-visible)` since Material does not cover it. The notification panel is pushed inside the window (`cdkConnectedOverlayPush`). The task load error uses `app-empty-state`. The Settings heading in the notification panel was aligned. The toast over the header at 375px was kept: spec 9.6 requires it at the top center. The list loading bar on a narrow screen is visible only in the hidden panel; decided not to change it. Screenshots of my own checks are in `.playwright-mcp/`
- ~~A second `ui-reviewer` check without findings~~ — cancelled by decision (2026-12-13): the fixes were checked by hand in the browser at 375px and 1280px
- [x] Commit (2026-12-13)
  - Actual: before the commit the frontend tests (191), lint, typecheck and build passed; the full `npm run test` was not run because the backend did not change in this section

## 9. F7 — submission (spec 12 and 14, CC plan 9) — done 2026-12-13, 6e2f7c6

- [x] Remove the temporary review comments from the code and the rule about them from `CLAUDE.md` (added) (2026-12-13)
  - Actual: 701 comments removed in 176 files (`.ts`, `.html`, `.scss`, `schema.prisma`, `shared/tsconfig.json`, the hooks in `.claude/hooks/`) by a script outside the repository: TS and JS comments were found with the TypeScript parser, strings untouched. In six places a short comment remains, because the block would otherwise be empty: `catch` blocks and a branch in `error.interceptor.ts` (`no-empty`). The rule was also removed from `.claude/rules/frontend.md` and the `test-writer` and `frontend-test-writer` agents; in its place, "comments only for non-obvious logic, short and in English". The non-Latin search test data is written with `\u…` escapes, so the source files are ASCII; in the two `searchText` recompute tests, where it did not matter, it was replaced with Latin; case-insensitive Cyrillic search stays (spec 10.2: a spec decision, not a task requirement). Total: backend 89 unit + 253 e2e, frontend 191
- [x] All text in the repository in English: `docs/` (spec, this plan, `docs/plans/`), `.claude/` (rules, agents, skills, hook messages), the "Actual:" lines and the references to them in `CLAUDE.md`. Check: no text in another language is left, test data included (added) (2026-12-13)
  - Actual: translated `docs/spec.md`, this plan and all of `docs/plans/`; in `.claude/` only the `/feature` skill needed it, the rules, agents and hook messages were already in English. Plan markers: "Actual:", "(added)", "(manual)", "Manually:", "done" in headings. Structure checked against the previous version: the same headings, table rows, code blocks and 136 steps. A duplicated line in the architecture's frontend tree was removed; examples written in another script were replaced with descriptions. Mentions of the development language were removed from the documents, and the Cyrillic search tests got neutral constant names (`MIXED_CASE_TITLE` and so on) instead of transliterated ones. The two empty `catch` blocks left in the hooks got short comments. `CLAUDE.local.md` is git-ignored and was not changed
- [x] README fully per spec 12, including the "Development with Claude Code" section (2026-12-13)
  - Actual: sections 1–12 of spec 12 were already there; removed the "work in progress" status, added commands to run one part of the tests, `.claude/` in the project structure, aligned the tables with Prettier (the README itself stays excluded from `prettier --check`). "Development with Claude Code": the documents behind the work, the workflow, the Claude Code setup (`CLAUDE.md`, rules, permissions, hooks, agents, skills, Playwright MCP) and examples of what the reviews and tests caught. The `protect-secrets` hook blocks a Bash command that only mentions `backend/.env` in its text; such edits go through Edit
- [x] `/acceptance`: all items DONE (2026-12-13)
  - Actual: `requirements-auditor` on sections 7 and 8 of the task: nothing MISSING. Two PARTIAL items were closed right away: the full `npm run test` passes (backend 89 unit + 253 e2e, frontend 191), and the WebSocket test "sends subscribed and the current set on connect" does check that `DONE` tasks, tasks without a due date and tasks due later than `D + 3` are left out (its `seed()` creates them, the comparison is strict). The remaining PARTIAL items are closed by later steps of this section: the GitLab repository (the push steps), the README being enough to run the app (the clean run), real Google and GitHub sign-in (the manual step on the clean copy). The UI flows in the browser were checked by hand in F2–F4 and at 375px and 1280px in F6
- [x] `security-reviewer` over the whole project (2026-12-13)
  - Actual: no critical, high or medium findings. Fixed: L1, logout in one tab left the WebSocket open in the other tabs: `AuthService` now posts `logout` to the `BroadcastChannel` `vk-todo-auth` and the other tabs go to `/login` (spec 6, two frontend tests, checked in the browser with two tabs); L2, an old cookie can pass the `iat >= createdAt` check after a database copy is restored: README and spec 7.1 say to change `JWT_SECRET` after a restore; I1, the dev server sends `Content-Security-Policy: frame-ancestors 'none'` and `X-Content-Type-Options: nosniff`, the backend no longer sends `X-Powered-By` (`configureApp` takes `NestExpressApplication`, an e2e test); I4, `cookies.txt` from the README `curl` example is git-ignored; I9, `NotificationToasts.stop()` closes the open toast (a frontend test). Not fixed by decision: I2 (endpoints without a body DTO accept any body), I3 (body parser errors echo input fragments), I5 (no test for `Secure` in production), I6 (passport-oauth2 quirks), I7 (no `maxAge` in JWT verify), I8 (no `prompt=select_account` for Google), I10 (localhost cookies shared across ports), I11 (Swagger always on), I12 (own WebSocket cookie parser). `npm audit fix` updated `css-what` (moderate); two low findings in `minimatch` remain, because `@nestjs/cli` 12.0.15, the latest, pins `minimatch@11.0.9`, and they affect only development tools. The agent could not check the git history: no database files or `cookies.txt` in it; the `.env` check is left to the `git ls-files` step below, because the `protect-secrets` hook blocks commands that name the file. Total: backend 89 unit + 254 e2e, frontend 194
- ~~Clean run: clone the local repository into a new folder (`git clone vk-todo-manager vk-todo-manager-check`), follow the README step by step in a new session, fix every place where guessing was needed~~ — moved below (2026-12-13): the clean copy is cloned from GitHub after the push, so it checks exactly what the reviewers get
- ~~Manually: sign-in with real Google and GitHub on the clean copy~~ — moved below, after the clean run (2026-12-13)
- ~~`npm run test`, `npm run lint`, `npm run typecheck` pass~~ — moved below, run on the clean copy (2026-12-13)
- [x] `git ls-files` and the git history show no `.env` and no database files. Moved before the commit: a secret that was pushed can only be removed by rewriting the history and changing the secret (2026-12-13)
  - Actual: the index and all 13 commits have no database files, `cookies.txt` or key files; the files to be committed are all already tracked; `backend/dev.db` and `backend/test.db` are git-ignored. The content of the working tree and of every past commit has no secret-like strings (Google and GitHub tokens, AWS keys, private keys, long values after `SECRET`, `TOKEN`, `PASSWORD`), only the placeholders in `vitest.config.e2e.ts`. The `.env` check was run by hand, because the `protect-secrets` hook blocks commands that name the file: `git ls-files` and the file names of the whole history show only `backend/.env.example`
- ~~Optional: `/export` the key sessions to `docs/sessions/`; checked that they contain no secrets~~ — skipped by decision (2026-12-13): the history of the work is in this plan and in the README section "Development with Claude Code"
- [x] Commit everything before publishing. Fixes after the clean run go as separate commits on top (2026-12-13)
  - Actual: `07635c8 chore: F7 submission preparation`, 193 changed files, no new files
- ~~Create an empty `vk-todo-manager` project in GitLab, without README and `.gitignore`, so there is no conflict with the local history (manual)~~ — replaced with GitHub (2026-12-13): the reviewers accept GitHub. This departs from the task, which asks for a GitLab repository (requirements 7)
- ~~Connect GitLab and push the code: `git remote add origin <url>`, `git push -u origin main`~~ — replaced with GitHub (2026-12-13)
- ~~Check in GitLab: the README renders, and there is no `.env` and no database files in the repository~~ — replaced with GitHub (2026-12-13)
- [x] Create an empty `vk-todo-manager` repository on GitHub, without README, `.gitignore` and license, so there is no conflict with the local history; decide whether it is public or private with access for the reviewers (added) (2026-12-13)
  - Actual: created by hand as a public repository: https://github.com/kVadim/vk-todo-manager
- [x] Connect GitHub and push the code: `git remote add origin <url>`, `git push -u origin main` (added) (2026-12-13)
  - Actual: pushed by hand; `main` on GitHub is `07635c8`, the same as the local branch
- [x] Check on GitHub: the README renders, and there is no `.env` and no database files in the repository (added) (2026-12-13)
  - Actual: the file list of `main` from the GitHub API (237 files, not truncated) is the same as `git ls-tree` of `07635c8`, so it has only `backend/.env.example` and no database files. The README on the repository page has the same headings, 11 tables and 18 code blocks as the file, and no raw Markdown outside code; checked with Playwright and screenshots
- [x] Clean run: clone the repository from GitHub into a new folder (`git clone <url> vk-todo-manager-check`), follow the README step by step in a new session; fix every place where guessing was needed, commit and push the fixes (added) (2026-12-13)
  - Actual: run on macOS in a new Claude Code session. The whole README worked after one step outside it: Node 22.22.2 was below the minimum and the Angular CLI did not start, so Node was updated to 22.24.0. `npm install`, migrations, `npm run dev`, test sign-in with `curl`, sample data, the `Origin` check, WebSocket notifications, Swagger, `npm run test` (89 + 254 + 194), lint, typecheck and build passed; `git status` stayed clean. Fixed in `6e2f7c6`: `engine-strict=true` in `.npmrc` (all 646 locked packages accept Node 22.22.3 and 24.15) and a `node -v` check in the README; `--kill-others-on-fail` in `npm run dev`, because the backend kept running after the frontend failed; README lines on trying the app without OAuth, test sign-in from the browser console, the Prisma update banner and the `npm install` warnings; the payload limit e2e test spies on the logger, so the run prints no `ERROR` line; `.env.example` points to the README OAuth sections. Playwright MCP did not start on macOS, because `.mcp.json` uses `cmd /c` for Windows; the README now gives `claude mcp add playwright -- npx @playwright/mcp@latest` for macOS and Linux. After `git pull` the clone passed again, the MCP command included
- [x] Manually: sign-in with real Google and GitHub on the clean copy. `backend/.env` is copied into it by hand; the dev servers of the main folder are stopped first, because the ports are the same (added) (2026-12-13)
- [x] `npm run test`, `npm run lint`, `npm run typecheck` pass on the clean copy (added) (2026-12-13)
  - Actual: run by hand on the clean copy after `git pull` of `6e2f7c6`
