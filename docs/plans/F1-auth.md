# F1 — sign-in with Google and GitHub

Plan of feature F1 from spec 13. Spec sections: 6 (authentication), 7.1–7.2 (guard, error format), 9.1 (routes), 9.6 (interceptor), 10.1 and 10.3 (tests), 11 (variables). Requirements: 2.1, 3 (sign-in screen), 4 (secure SSO, documented variables), 6 (SSO test). Architecture: [00-architecture.md](00-architecture.md), 2.1, 2.3, 2.4, 3.1, 3.2.

---

## 1. Scope

**In scope**

- Sign-in with Google (OAuth 2.0 with OpenID Connect scopes and PKCE) and GitHub, `state` check, creating or updating the user.
- Session cookie `todo_session`, global JWT guard, `@Public()`, `@CurrentUser()`.
- `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/test-login` behind `AUTH_TEST_LOGIN`.
- Frontend: sign-in page, `provideAppInitializer` with `/me`, guards, interceptor, user menu with Logout.
- Backend tests (the required SSO test and the session) and frontend tests, README.

**Out of scope**

- `notificationSettings` in the `/me` response. `User` has no settings fields yet; a migration adds them in F5 (implementation plan, F5). In F1 `/me` returns `{ id, provider, email, displayName, avatarUrl }`; in F5 `notificationSettings` is added to the response, as in spec 6.
  - Actual (2026-12-13, F5): the field was not added; the settings arrive only over the WebSocket as a `subscribed` message right after connecting; spec 6 was corrected.
- Closing the WebSocket on sign-out (F5), moving the header into a separate `AppHeader` (F5, when the indicator and the bell appear in the header), a responsive user menu (F6).

---

## 2. Backend

### 2.1. Packages

- `dependencies`: `@nestjs/passport@^12`, `passport@^0.7`, `passport-google-oauth20@^2`, `passport-github2@^0.1.12`, `@nestjs/jwt@^12`.
- `devDependencies`: `@types/passport-google-oauth20`, `@types/passport-github2`, `@types/passport-oauth2` (the `StateStore` type), `nock@^15`.

### 2.2. Environment variables

`config/env.ts` starts checking at startup:

| Variable | Check |
|---|---|
| `JWT_SECRET` | String of at least 32 characters |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Non-empty strings |
| `GOOGLE_CALLBACK_URL`, `GITHUB_CALLBACK_URL` | URL |
| `AUTH_TEST_LOGIN` | Optional, `true` or `false` |
| `NODE_ENV` | Optional. `production` turns on the cookie `Secure` flag and turns off test login |

All variables except `NODE_ENV` are already in `backend/.env.example`, README and spec 11. `NODE_ENV` is added as a commented-out line to `.env.example`, a row to README and to spec 11. Test values of all new variables go to the `env` block of `vitest.config.e2e.ts`, with `AUTH_TEST_LOGIN` set to `false` there.

### 2.3. Files

```
src/users/
  users.module.ts          exports UsersService
  users.service.ts         upsertFromProvider(), findById()
src/auth/
  auth.module.ts           strategies, guards, SessionService; APP_GUARD = JwtAuthGuard
  auth.controller.ts       sign-in and callback for both providers, /me, /logout
  session.service.ts       signs and verifies the JWT, sets and clears todo_session
  auth-cookies.ts          the todo_session name and the shared flags of the sign-in and session cookies
  jwt-auth.guard.ts        global guard
  public.decorator.ts      @Public()
  current-user.decorator.ts  @CurrentUser()
  auth-user.dto.ts         /me response for Swagger and the User → AuthUser mapping
  oauth/
    cookie-state-store.ts  store for state and the PKCE verifier in a signed cookie
    google.strategy.ts     passport-google-oauth20, pkce: true
    github.strategy.ts     passport-github2, scopes read:user user:email
    oauth.guards.ts        GoogleAuthGuard, GithubAuthGuard
    oauth-profile.ts       provider profile → User fields
  test-login/
    test-login.module.ts
    test-login.controller.ts
    test-login.dto.ts
    test-login.condition.ts  isTestLoginEnabled(env)
```

`APP_GUARD` is declared in `AuthModule`, not in `AppModule`: the guard's dependencies (`SessionService`, `UsersService`) live there. This changes one line in the architecture (2.1).

### 2.4. Sign-in and callback

1. `GET /api/auth/<provider>` (`@Public()`) goes through `GoogleAuthGuard` or `GithubAuthGuard`. The strategy generates `state`, plus PKCE (`S256`) for Google, and passes them to the store from the `store` option.
2. **The `CookieStateStore` store** implements the `StateStore` interface of `passport-oauth2`:
   - `store()` sets the cookie `todo_oauth_<provider>`. The value is a JWT (HS256, `JWT_SECRET`) with `{ provider, state, verifier? }` valid for 10 minutes. Flags: `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`, `Max-Age` 10 minutes, `Secure` with `NODE_ENV=production`;
   - `verify()` on the callback checks the signature, the expiry, the provider and that `state` matches `?state=`. For Google it returns the `code_verifier`, which the strategy sends during the code exchange. The cookie is single-use: the controller clears it on every callback, including `?error=...` when `verify()` is not called (section 12);
   - each provider has its own cookie, so signing in from two tabs does not break either.
3. **Callback** `GET /api/auth/<provider>/callback` (`@Public()`) goes through the same guard. The strategy checks `state`, exchanges the code for a token and gets the profile. `validate()` maps the profile to `User` fields and calls `UsersService.upsertFromProvider()`: lookup by (`provider`, `providerUserId`), then create, or update the profile.
   - Google: `providerUserId` is `sub`, `email` is `email`, `displayName` is `name`, `avatarUrl` is `picture`.
   - GitHub: `id` as a string, `email` is the primary verified address from `/user/emails` or `null`, `displayName` is `name`, or `login` if empty, `avatarUrl` is `avatar_url`. The strategy is created with `allRawEmails: true`: without this option `passport-github2` takes the primary address without checking `verified`.
4. Success: `SessionService` sets `todo_session`, and the response is a redirect to `FRONTEND_URL`.
5. Failure: an invalid or missing `state`, the user declined (`?error=access_denied`), the code exchange or the profile request failed. The guard overrides `handleRequest()`: instead of throwing it returns `null` and logs the reason without tokens or the code. The controller redirects to `${FRONTEND_URL}/login?error=oauth_failed`.

### 2.5. Session and guard

- `SessionService.issue(res, userId)` signs a JWT `{ sub: userId }` (HS256, 7 days) and sets `todo_session` with the flags `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 7 days and `Secure` with `NODE_ENV=production`. `clear(res)` deletes the cookie with the same attributes. `authenticate(token)` returns the user or `null`: only the HS256 algorithm and a positive integer `sub` are accepted, the user must exist in the database, and the JWT must have been issued no earlier than the user was created (section 12). The gateway will need this method in F5.
- `JwtAuthGuard` (global) lets routes with `@Public()` through. On the others it calls `SessionService.authenticate()` and puts the user into `req.user`. If the check fails, the response is 401 `UNAUTHORIZED` in the 7.2 format.
- The state JWT (`todo_oauth_*`) has no `sub` and the session JWT has no `state`, so one cookie cannot be passed off as the other.

### 2.6. Endpoints

| Method | Path | Access | Response |
|---|---|---|---|
| GET | `/api/auth/google`, `/api/auth/github` | `@Public()` | 302 to the provider |
| GET | `/api/auth/google/callback`, `/api/auth/github/callback` | `@Public()` | 302 to `FRONTEND_URL` or to `/login?error=oauth_failed` |
| GET | `/api/auth/me` | Session | 200 `AuthUser`, 401 without a session |
| POST | `/api/auth/logout` | Session | 204, cookie cleared |
| POST | `/api/auth/test-login` | `@Public()`, only with the flag on | 200 `AuthUser` and the cookie |

`logout` requires a session, like every endpoint except sign-in (spec 7.1). It also means a third-party site cannot sign the user out: with `SameSite=Lax` a cross-site POST arrives without the cookie and gets 401. In Swagger: `@ApiTags('auth')`, `@ApiCookieAuth` on `/me` and `/logout`, response schemas and the `test-login` body.

### 2.7. Test login

- `TestLoginModule` is registered in `AppModule` through `ConditionalModule.registerWhen(TestLoginModule, isTestLoginEnabled)` from `@nestjs/config`. With the flag off the route does not exist at all: the response is 404, like any unknown path, and the endpoint is not in Swagger.
- `isTestLoginEnabled(env)` is a pure function: `AUTH_TEST_LOGIN === 'true'` and `NODE_ENV !== 'production'`.
- Request body: `{ provider: 'google' | 'github', providerUserId, displayName, email? }`, validated in a DTO. Then the same `upsertFromProvider()` and `SessionService.issue()` as in the callback. The response is 200 with `AuthUser`, so Playwright sees right away who signed in.

---

## 3. Database

No changes: the `User` model from F0 already has all fields of spec 5 except the notification settings (F5). No migration.

---

## 4. `shared/`

- `AuthProvider = 'google' | 'github'`.
- `AuthUser` is the `/me` response: `{ id, provider, email: string | null, displayName, avatarUrl: string | null }`. The `notificationSettings` field is added in F5.

---

## 5. Frontend

**Files**

```
core/auth.service.ts      AuthService
core/auth.guards.ts       authGuard, guestGuard
core/error.interceptor.ts errorInterceptor
core/http-context.ts      the SKIP_ERROR_HANDLING token (separate, so the service and
                          the interceptor do not import each other in a cycle)
features/auth/login-page/ LoginPage
layout/user-menu/         UserMenu
```

**`AuthService`**

- `user` is a `signal<AuthUser | null>`, `isAuthenticated` is a `computed`.
- `loadMe()`: `GET /api/auth/me` with `SKIP_ERROR_HANDLING`. 200 → `user`, any error → `null`. The interceptor does not handle this request: before the first navigation it must neither redirect nor show a toast.
- `logout()`: `POST /api/auth/logout` with `SKIP_ERROR_HANDLING`. Whatever the response, it clears `user` and goes to `/login`. Closing the WebSocket is added in F5.
- `clear()` clears `user`; the interceptor calls it on 401.

**`app.config.ts`**

- `provideHttpClient(withInterceptors([errorInterceptor]))`.
- `provideAppInitializer(() => inject(AuthService).loadMe())`.
- `provideRouter(routes, withComponentInputBinding())`: the `error` query parameter reaches `LoginPage` through `input()`.

**Routes** (spec 9.1)

| Path | Guard | Screen |
|---|---|---|
| `login` | `guestGuard`: if the user is signed in, go to `/` | `LoginPage` |
| `''` | `authGuard`: if not signed in, go to `/login` | `Shell`, child routes in F2–F4 |
| `**` | — | Go to `''` |

**`errorInterceptor`** (spec 9.6)

- Lets requests with `SKIP_ERROR_HANDLING` through untouched.
- 401: `AuthService.clear()` and go to `/login`, no toast.
- Other errors: a `MatSnackBar` toast with `message` from the response if the response is in the 7.2 format (`isApiError()`). Otherwise a generic text: "Cannot reach the server" for status 0 and "Something went wrong" in all other cases.
- The error is always passed on to the calling code. How not to show a 400 error twice is decided in F3 (architecture, 3.2).

**`LoginPage`**

- A `main` with a card in the center of the screen: the app icon and name (`h1`), a subtitle.
- Two buttons of the same width, plain links `<a mat-stroked-button href="/api/auth/google">Continue with Google</a>` and the same for GitHub: the browser follows them as full page navigations (spec 6).
- With `?error=oauth_failed`, a `role="alert"` block with an icon above the buttons: "Sign-in failed. Please try again.". Colors from `--mat-sys-error-container`.
- No provider logos: Material Icons has none. SVG logos can be added in F6.

**`UserMenu`**, on the right of the `Shell` header

- A button with the avatar (`img` 32×32, `alt=""`, `referrerpolicy="no-referrer"`; without it Google avatars sometimes fail to load) and the name. If there is no avatar or it failed to load, the `account_circle` icon.
- `MatMenu` with a Logout item (icon `logout`) that calls `AuthService.logout()`.

---

## 6. WebSocket

No changes. `SessionService.verify()` is ready to check the cookie in the gateway (F5).

---

## 7. Tests

**Backend** (the `test-writer` agent; e2e through `AppModule` and `configureApp()`, network closed with `nock.disableNetConnect()` allowing only `127.0.0.1`)

`test/auth-sso.e2e-spec.ts` is the required test of spec 10.1 through the real endpoints; `nock` replaces the code exchange and the profile:

- Google: `/api/auth/google` redirects with `state`, `code_challenge` and `code_challenge_method=S256` and sets `todo_oauth_google`. The callback with this `state` and cookie creates the user `google` / `sub`, sets `todo_session` and redirects to `FRONTEND_URL`. The code exchange sends the `code_verifier` that matches the `code_challenge`. After that `/api/auth/me` returns the profile;
- GitHub: the same for `github` / `id`, the email is the primary verified one from `/user/emails`;
- signing in again does not create a second user and updates the profile;
- a GitHub sign-in without a verified primary email gives `email: null`;
- without the state cookie, with a foreign `state`, with `?error=access_denied` and when the code exchange fails: a redirect to `/login?error=oauth_failed`. No user is created, and with an invalid `state` the code exchange is not even called.

`test/auth-session.e2e-spec.ts`:

- `/me` without a cookie, with a corrupted JWT, a JWT signed with another secret, an expired JWT and a JWT of a missing user: 401 in the 7.2 format;
- `todo_session` attributes: `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Secure` outside production;
- `logout` with a session: 204 and the cookie cleared; without a session: 401;
- test login with `AUTH_TEST_LOGIN=false`: 404.

`test/auth-test-login.e2e-spec.ts`: the flag is turned on through `vi.hoisted()` before `AppModule` is imported. The sign-in creates a user and sets the cookie, `/me` returns it; an invalid body (an extra field, an unknown provider) gives 400.

Unit tests: `isTestLoginEnabled()` (three combinations of `AUTH_TEST_LOGIN` and `NODE_ENV`), mapping the Google and GitHub profiles to `User` fields, including the email choice and the fallback `displayName`.

Helper `test/helpers/session.ts`: creates a user and returns a session cookie through `UsersService` and `SessionService`. Tests of F2–F5 will need it, and it does not depend on `AUTH_TEST_LOGIN`.

**Frontend** (the `frontend-test-writer` agent)

- `AuthService`: `loadMe()` on 200 and 401, `logout()` clears the user and goes to `/login` even when the request fails;
- `authGuard` and `guestGuard`: pass and redirect;
- `errorInterceptor`: 401 → `/login` without a toast; an error in the 7.2 format → a toast with `message`; status 0 → the generic text; `SKIP_ERROR_HANDLING` → untouched;
- `LoginPage`: links to `/api/auth/google` and `/api/auth/github`; the error block only with `error=oauth_failed`;
- `UserMenu`: name and avatar, Logout calls `AuthService.logout()`;
- `app.spec.ts`: with a user `/` opens the shell, without a user it goes to `/login`. The minimal change to this test is made already in the frontend step so that `npm run test` passes.

---

## 8. README

- "Google OAuth setup": OAuth consent screen (External, Testing, your own account in Test users), an OAuth client of type Web application, redirect URI `http://localhost:4200/api/auth/google/callback`, scopes `openid email profile`, values in `.env`.
- "GitHub OAuth setup": OAuth App, Homepage URL and callback URL, generating a client secret, values in `.env`.
- Variables: a `NODE_ENV` row, notes for `JWT_SECRET` (at least 32 characters) and `AUTH_TEST_LOGIN`.
- API: a table of the sign-in endpoints; Tests: what F1 covers.

---

## 9. Changes to the spec and the architecture

The spec decisions do not change; clarifications are added:

- **spec 6, item 2:** the state cookie `todo_oauth_<provider>` is a JWT (HS256, `JWT_SECRET`) with `state` and `code_verifier`, valid for 10 minutes, `Path=/api/auth`, cleared on the callback.
- **spec 6, provider table:** Google's `displayName` is `name`, or `email` if empty.
- **spec 6, session cookie:** `Max-Age` 7 days, the same as the JWT lifetime, so the sign-in survives closing the browser.
- **spec 6, test login:** a 200 response with the same object as `/me`.
- **spec 11:** a `NODE_ENV` row: `production` turns on `Secure` and turns off test login.
- **Architecture 2.1:** `APP_GUARD` in `AuthModule`; `TestLoginModule` through `ConditionalModule`. **3.1:** file names in `core/`, `UserMenu` in `Shell` for now, `AppHeader` in F5.

---

## 10. Implementation plan steps

| Step in section 7, F1 | What it covers |
|---|---|
| Plan approved | This file |
| Backend | 2.1–2.7, `shared/` types, the e2e `env` block, spec and architecture 2.1 clarifications. Checked by running: `/api/auth/github` redirects to GitHub, `/api/auth/me` without a cookie gives 401 |
| Frontend | Section 5, the `app.spec.ts` change, architecture 3.1 |
| SSO tests (spec 10.1) | Backend tests from section 7 |
| **Frontend tests (added)** | Frontend tests from section 7, the `frontend-test-writer` agent |
| `security-reviewer` | Review and fixes |
| Manually | Sign-in with real Google and GitHub, page reload, sign-out |
| README | Section 8 |
| Commit | Before it, `requirements-auditor` on spec 6, 9.1, 10.1 |

Once the plan is approved, the "Frontend tests" step is added to `docs/implementation-plan.md` marked "(added)".

---

## 11. What to check during implementation

- In `passport-oauth2` 1.8 the store is chosen by the number of parameters of `store()` and `verify()`: with PKCE it is `store(req, verifier, state, meta, cb)`. Check against the source after installing.
- `nock` 15 intercepts the requests of the `oauth` library that `passport-oauth2` uses for the code exchange (the `https` module). Architecture 5 asked to check this in F1.
- `passport-github2` fails if `/user/emails` returns an empty array. A real GitHub account always has at least one address, so the "no email" test uses a list without a verified primary address.
- The Angular dev server proxy passes browser navigations to `/api/auth/*` to the backend instead of serving `index.html`. Checked in the manual step.

---

## 12. Fixes after `security-reviewer` (2026-12-11)

No critical or high findings. Fixed by the project owner's decision:

| Finding | Fix |
|---|---|
| M2: an old cookie opens the account of a new user with the same id after the database is recreated | `SessionService.authenticate()` rejects a JWT issued before the user was created (`iat` < `createdAt`). The guard and, in F5, the gateway call this method. Spec 7.1 |
| M1: test login opens a session of a real user by their public id; the backend listens on all interfaces | The test login `providerUserId` must start with `test-`; a warning is logged at startup with the flag on. The backend listens on `127.0.0.1` only, and the proxy points to `127.0.0.1:3000`. Spec 3, 6 |
| L3: only `SameSite=Lax` protects against CSRF | Middleware `common/origin-check.ts`: `POST`, `PUT`, `PATCH`, `DELETE` with a foreign `Origin` get 403 `FORBIDDEN`. Spec 7.1, 7.2 |
| L2: with `?error=...` the state cookie is not cleared | The controller clears `todo_oauth_<provider>` on every callback; the state store no longer clears it itself |
| L1: text from the callback URL ends up in the log | The log gets the error type and a text without control characters, at most 200 characters long |
| L5: loose checks of `FRONTEND_URL` and `NODE_ENV` | `FRONTEND_URL` accepts only `http`/`https`; `NODE_ENV` only `development`, `test`, `production`. Spec 11 |

Not fixed: L4 (`aud` in the JWT: swapping tokens is already impossible, verified by a test), L6 (Google's token in the query of the userinfo request: library behavior, the request goes over TLS straight to Google), PKCE for GitHub (not confirmed, would change spec 6). The F5 note about the global guard and WebSocket messages is recorded in the architecture, 2.5.
