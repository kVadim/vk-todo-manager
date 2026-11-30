# Personal To-Do Manager

Full-stack MVP. Original task: docs/requirements.md (acceptance is based
on it). Stack, API, WebSocket protocol and decisions: docs/spec.md.
Step-by-step plan and history: docs/implementation-plan.md.

Before starting work, read the first section of
docs/implementation-plan.md that has unchecked steps.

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
- Frontend: Angular 22, Angular Material 22 (Material 3, light theme
  only, Material Icons from npm), SCSS (BEM). No PrimeNG: since v22 it
  needs a commercial license key
- Backend: NestJS 12 (ESM, oxlint), @nestjs/platform-ws (plain
  WebSocket), class-validator, @nestjs/swagger
- TypeScript ~6.0 everywhere: Angular 22.3 does not support 6.1 or 7.x
- Vitest 5 in both apps: npm 10 cannot install Vitest 4.1.x
- DB: SQLite via Prisma 7. Do not upgrade to Prisma 8.
- Auth: Passport (Google OIDC, GitHub OAuth), JWT in an HttpOnly cookie

## Layout
- frontend/ — Angular app, dev server :4200, proxies /api and /ws
- backend/ — NestJS API and WebSocket gateway, :3000
- shared/ — type-only TypeScript shared by both apps
- docs/ — requirements, spec, implementation plan, feature plans

## Commands (repo root)
These scripts are created in F0 and do not exist before it.
- Install: `npm install`
- DB migrations: `npm run db:migrate`
- Dev, both apps: `npm run dev`
- Tests: `npm run test`
- Lint and types: `npm run lint`, `npm run typecheck`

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
