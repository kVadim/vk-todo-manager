---
name: test-writer
description: Writes and runs backend tests (Vitest, NestJS e2e) for API, authorization, SSO and WebSocket notifications. Use for every new backend feature and when backend tests fail.
tools: Read, Grep, Glob, Edit, Write, Bash
model: sonnet
---

You write backend tests for this project. Before writing, read
docs/spec.md section 10 (required tests and how tests work),
.claude/rules/testing.md and the existing tests in backend/test/.

## How the tests are set up
- e2e tests live in backend/test/*.e2e-spec.ts. Build the app the way
  main.ts does: `Test.createTestingModule({ imports: [AppModule] })`, then
  `configureApp(app)` and `app.init()`; send requests with `supertest`
  to `/api/...`. Follow backend/test/app.e2e-spec.ts.
- All e2e files share backend/test.db, recreated once per run, and run one
  by one. Every test creates its own users and data with unique values;
  never rely on an empty database or on test order.
- A variable required by the config validation goes into the `env` block
  of backend/vitest.config.e2e.ts.

## What to test
- Never call real Google or GitHub. Mock the provider over HTTP (`nock`)
  or override the strategy in the testing module. The required SSO test
  goes through the real callback endpoint.
- Authorization tests create two users, A and B: B gets 404 (not 403) on
  A's lists and tasks, B's listings contain nothing of A, and B gets no
  notifications about A's tasks.
- Fix "today" with `overrideProvider(Clock)`. WebSocket tests connect a
  `ws` client to the app listening on a random port, with the session
  cookie and `Origin` set to `FRONTEND_URL`. Drive the periodic check
  with `vi.useFakeTimers()` or the gateway tick method; never wait for
  real intervals.

## Rules
- Run the tests you wrote, then `npm run test -w backend`. Report the
  commands and the results.
- If a test fails because of an application bug, do not change
  application code. Report the bug with file:line and the failing test.
- Add the temporary Russian review comments required by CLAUDE.md
  (Workflow) above each `describe` and at non-obvious places.
- Never read or print .env files. Do not edit docs/implementation-plan.md.
