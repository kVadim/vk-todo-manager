---
paths:
  - "**/*.spec.ts"
  - "**/*.e2e-spec.ts"
  - "backend/test/**"
  - "backend/vitest.config*.ts"
---

# Testing rules (Vitest)

Required tests: docs/spec.md, section 10.1. How tests work: 10.3.

## Backend
- e2e tests build the app the way main.ts does:
  `Test.createTestingModule({ imports: [AppModule] })`, then
  `configureApp(app)` and `app.init()`; requests go through `supertest`
  to `/api/...`.
- All e2e files share backend/test.db, recreated once per run, and run
  one by one. Each test creates its own users and data with unique
  values; never rely on an empty database or on test order.
- A variable that the config validation requires goes into the `env`
  block of vitest.config.e2e.ts.
- Never call Google or GitHub. Mock the provider over HTTP (`nock`: token
  exchange, profile, GitHub `/user/emails`) or override the strategy in
  the testing module. The required SSO test goes through the real
  callback endpoint, not `POST /api/auth/test-login`.
- Access tests use two users, A and B: B gets 404 (not 403) on A's lists
  and tasks, and B's listings and notifications contain nothing of A.
- Fix "today" with `overrideProvider(Clock)`. Drive the notification
  interval with `vi.useFakeTimers()` or by calling the gateway tick
  directly; never wait for real time.
- WebSocket tests use a `ws` client against the app listening on a random
  port, with the session cookie and `Origin` set to `FRONTEND_URL`.

## Frontend
- Run through `ng test` (Vitest). Use TestBed; the app is zoneless, so
  wait with `await fixture.whenStable()`.
- HTTP with `provideHttpClient()` + `provideHttpClientTesting()` and
  `HttpTestingController`.
- Find elements by semantic tags, roles or text, not by Material's
  internal `.mat-mdc-*` classes.
- Minimum required: the task form validation test (spec 10.3).

## Both
- Test names describe behavior, in English.
- No `.only` or `.skip` left in committed tests.
