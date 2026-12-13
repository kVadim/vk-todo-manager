# F1 — вход через Google и GitHub

План фичи F1 из spec 13. Разделы spec: 6 (аутентификация), 7.1–7.2 (guard, формат ошибок), 9.1 (маршруты), 9.6 (interceptor), 10.1 и 10.3 (тесты), 11 (переменные). Требования: 2.1, 3 (экран входа), 4 (SSO безопасно, переменные описаны), 6 (тест SSO). Архитектура: [00-architecture.md](00-architecture.md), 2.1, 2.3, 2.4, 3.1, 3.2.

---

## 1. Объём

**Входит**

- Вход через Google (OAuth 2.0 со scopes OpenID Connect и PKCE) и GitHub, проверка `state`, создание или обновление пользователя.
- Cookie сессии `todo_session`, глобальный JWT guard, `@Public()`, `@CurrentUser()`.
- `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/test-login` за `AUTH_TEST_LOGIN`.
- Фронтенд: страница входа, `provideAppInitializer` с `/me`, guard'ы, interceptor, меню пользователя с Logout.
- Тесты бэкенда (обязательный тест SSO и сессия) и фронтенда, README.

**Не входит**

- `notificationSettings` в ответе `/me`. Полей настроек в `User` пока нет, они добавляются миграцией в F5 (план реализации, F5). В F1 `/me` отдаёт `{ id, provider, email, displayName, avatarUrl }`, в F5 к ответу добавится `notificationSettings`, как в spec 6.
  - Факт (2026-12-13, F5): поле не добавлено — настройки приходят только по WebSocket сообщением `subscribed` сразу после подключения; spec 6 исправлен.
- Закрытие WebSocket при выходе (F5), выделение шапки в отдельный `AppHeader` (F5, когда в шапке появятся индикатор и колокольчик), адаптивность меню пользователя (F6).

---

## 2. Бэкенд

### 2.1. Пакеты

- `dependencies`: `@nestjs/passport@^12`, `passport@^0.7`, `passport-google-oauth20@^2`, `passport-github2@^0.1.12`, `@nestjs/jwt@^12`.
- `devDependencies`: `@types/passport-google-oauth20`, `@types/passport-github2`, `@types/passport-oauth2` (тип `StateStore`), `nock@^15`.

### 2.2. Переменные окружения

`config/env.ts` начинает проверять при старте:

| Переменная | Проверка |
|---|---|
| `JWT_SECRET` | Строка от 32 символов |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Непустые строки |
| `GOOGLE_CALLBACK_URL`, `GITHUB_CALLBACK_URL` | URL |
| `AUTH_TEST_LOGIN` | Необязательная, `true` или `false` |
| `NODE_ENV` | Необязательная. `production` включает флаг `Secure` у cookie и выключает тестовый вход |

Все переменные, кроме `NODE_ENV`, уже есть в `backend/.env.example`, README и spec 11. `NODE_ENV` добавляется закомментированной строкой в `.env.example`, строкой в README и в spec 11. Тестовые значения всех новых переменных идут в блок `env` файла `vitest.config.e2e.ts`, `AUTH_TEST_LOGIN` там `false`.

### 2.3. Файлы

```
src/users/
  users.module.ts          экспортирует UsersService
  users.service.ts         upsertFromProvider(), findById()
src/auth/
  auth.module.ts           стратегии, guard'ы, SessionService; APP_GUARD = JwtAuthGuard
  auth.controller.ts       вход и callback для двух провайдеров, /me, /logout
  session.service.ts       подпись и проверка JWT, установка и удаление todo_session
  auth-cookies.ts          имя todo_session и общие флаги cookie входа и сессии
  jwt-auth.guard.ts        глобальный guard
  public.decorator.ts      @Public()
  current-user.decorator.ts  @CurrentUser()
  auth-user.dto.ts         ответ /me для Swagger и маппинг User → AuthUser
  oauth/
    cookie-state-store.ts  хранилище state и PKCE verifier в подписанной cookie
    google.strategy.ts     passport-google-oauth20, pkce: true
    github.strategy.ts     passport-github2, scopes read:user user:email
    oauth.guards.ts        GoogleAuthGuard, GithubAuthGuard
    oauth-profile.ts       профиль провайдера → поля User
  test-login/
    test-login.module.ts
    test-login.controller.ts
    test-login.dto.ts
    test-login.condition.ts  isTestLoginEnabled(env)
```

`APP_GUARD` объявлен в `AuthModule`, а не в `AppModule`: зависимости guard'а (`SessionService`, `UsersService`) находятся там. Это меняет одну строку в архитектуре (2.1).

### 2.4. Вход и callback

1. `GET /api/auth/<provider>` (`@Public()`) проходит через `GoogleAuthGuard` или `GithubAuthGuard`. Стратегия генерирует `state`, для Google ещё и PKCE (`S256`), и передаёт их хранилищу из опции `store`.
2. **Хранилище `CookieStateStore`** реализует интерфейс `StateStore` из `passport-oauth2`:
   - `store()` ставит cookie `todo_oauth_<provider>`. Значение — JWT (HS256, `JWT_SECRET`) с `{ provider, state, verifier? }` на 10 минут. Флаги: `HttpOnly`, `SameSite=Lax`, `Path=/api/auth`, `Max-Age` 10 минут, `Secure` при `NODE_ENV=production`;
   - `verify()` на callback проверяет подпись, срок, провайдера и совпадение `state` с `?state=`. Для Google возвращает `code_verifier`, его стратегия отправит при обмене кода. Cookie одноразовая: её удаляет контроллер на каждом callback, в том числе при `?error=...`, когда `verify()` не вызывается (раздел 12);
   - отдельная cookie у каждого провайдера: вход в двух вкладках не ломает друг друга.
3. **Callback** `GET /api/auth/<provider>/callback` (`@Public()`) проходит через тот же guard. Стратегия проверяет `state`, обменивает код на токен и получает профиль. `validate()` переводит профиль в поля `User` и вызывает `UsersService.upsertFromProvider()`: поиск по (`provider`, `providerUserId`), создание или обновление профиля.
   - Google: `providerUserId` — `sub`, `email` — `email`, `displayName` — `name`, `avatarUrl` — `picture`.
   - GitHub: `id` строкой, `email` — основной подтверждённый адрес из `/user/emails` или `null`, `displayName` — `name`, если пусто — `login`, `avatarUrl` — `avatar_url`. Стратегия создаётся с `allRawEmails: true`: без этой опции `passport-github2` берёт основной адрес, не проверяя `verified`.
4. Успех: `SessionService` ставит `todo_session`, ответ — redirect на `FRONTEND_URL`.
5. Ошибка: неверный или пропавший `state`, отказ пользователя (`?error=access_denied`), сбой обмена кода или получения профиля. Guard переопределяет `handleRequest()`: вместо исключения он возвращает `null` и пишет в лог причину без токенов и кода. Контроллер перенаправляет на `${FRONTEND_URL}/login?error=oauth_failed`.

### 2.5. Сессия и guard

- `SessionService.issue(res, userId)` подписывает JWT `{ sub: userId }` (HS256, 7 дней) и ставит `todo_session` с флагами `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 7 дней и `Secure` при `NODE_ENV=production`. `clear(res)` удаляет cookie с теми же атрибутами. `authenticate(token)` возвращает пользователя или `null`: допускается только алгоритм HS256 и целый положительный `sub`, пользователь должен быть в базе, а JWT — выпущен не раньше, чем создан пользователь (раздел 12). Этот метод понадобится gateway в F5.
- `JwtAuthGuard` (глобальный) пропускает маршруты с `@Public()`. На остальных он вызывает `SessionService.authenticate()` и кладёт пользователя в `req.user`. Если проверка не прошла, ответ 401 `UNAUTHORIZED` в формате 7.2.
- В JWT состояния (`todo_oauth_*`) нет `sub`, в JWT сессии нет `state`, поэтому подставить одну cookie вместо другой не выйдет.

### 2.6. Эндпоинты

| Метод | Путь | Доступ | Ответ |
|---|---|---|---|
| GET | `/api/auth/google`, `/api/auth/github` | `@Public()` | 302 к провайдеру |
| GET | `/api/auth/google/callback`, `/api/auth/github/callback` | `@Public()` | 302 на `FRONTEND_URL` или на `/login?error=oauth_failed` |
| GET | `/api/auth/me` | Сессия | 200 `AuthUser`, без сессии 401 |
| POST | `/api/auth/logout` | Сессия | 204, cookie удалена |
| POST | `/api/auth/test-login` | `@Public()`, только при включённом флаге | 200 `AuthUser` и cookie |

`logout` требует сессии, как все эндпоинты кроме входа (spec 7.1). Заодно сторонний сайт не может выйти за пользователя: при `SameSite=Lax` межсайтовый POST приходит без cookie и получает 401. В Swagger: `@ApiTags('auth')`, `@ApiCookieAuth` у `/me` и `/logout`, схемы ответов и тела `test-login`.

### 2.7. Тестовый вход

- `TestLoginModule` подключается в `AppModule` через `ConditionalModule.registerWhen(TestLoginModule, isTestLoginEnabled)` из `@nestjs/config`. Если флаг выключен, маршрута нет вовсе: ответ 404, как на любой неизвестный адрес, и эндпоинта нет в Swagger.
- `isTestLoginEnabled(env)` — чистая функция: `AUTH_TEST_LOGIN === 'true'` и `NODE_ENV !== 'production'`.
- Тело запроса: `{ provider: 'google' | 'github', providerUserId, displayName, email? }`, проверка в DTO. Дальше тот же `upsertFromProvider()` и `SessionService.issue()`, что у callback. Ответ 200 с `AuthUser`: Playwright сразу видит, кто вошёл.

---

## 3. База данных

Без изменений: модель `User` из F0 уже содержит все поля spec 5, кроме настроек уведомлений (F5). Миграции нет.

---

## 4. `shared/`

- `AuthProvider = 'google' | 'github'`.
- `AuthUser` — ответ `/me`: `{ id, provider, email: string | null, displayName, avatarUrl: string | null }`. Поле `notificationSettings` добавится в F5.

---

## 5. Фронтенд

**Файлы**

```
core/auth.service.ts      AuthService
core/auth.guards.ts       authGuard, guestGuard
core/error.interceptor.ts errorInterceptor
core/http-context.ts      токен SKIP_ERROR_HANDLING (отдельно, чтобы сервис и
                          interceptor не импортировали друг друга по кругу)
features/auth/login-page/ LoginPage
layout/user-menu/         UserMenu
```

**`AuthService`**

- `user` — `signal<AuthUser | null>`, `isAuthenticated` — `computed`.
- `loadMe()` — `GET /api/auth/me` с `SKIP_ERROR_HANDLING`. 200 → `user`, любая ошибка → `null`. Interceptor этот запрос не обрабатывает: ещё до первой навигации он не должен ни перенаправлять, ни показывать toast.
- `logout()` — `POST /api/auth/logout` с `SKIP_ERROR_HANDLING`. Независимо от ответа очищает `user` и переходит на `/login`. Закрытие WebSocket добавится в F5.
- `clear()` — очищает `user`, его вызывает interceptor при 401.

**`app.config.ts`**

- `provideHttpClient(withInterceptors([errorInterceptor]))`.
- `provideAppInitializer(() => inject(AuthService).loadMe())`.
- `provideRouter(routes, withComponentInputBinding())`: query-параметр `error` приходит в `LoginPage` через `input()`.

**Маршруты** (spec 9.1)

| Путь | Guard | Экран |
|---|---|---|
| `login` | `guestGuard`: если пользователь вошёл, переход на `/` | `LoginPage` |
| `''` | `authGuard`: если не вошёл, переход на `/login` | `Shell`, дочерние маршруты — в F2–F4 |
| `**` | — | Переход на `''` |

**`errorInterceptor`** (spec 9.6)

- Запросы с `SKIP_ERROR_HANDLING` пропускает без обработки.
- 401: `AuthService.clear()` и переход на `/login`, toast не показывается.
- Остальные ошибки: toast `MatSnackBar` с `message` из ответа, если ответ в формате 7.2 (`isApiError()`). Иначе — общий текст: «Cannot reach the server» при статусе 0 и «Something went wrong» в остальных случаях.
- Ошибка всегда передаётся дальше вызывающему коду. Как не показывать ошибку 400 дважды, решается в F3 (архитектура, 3.2).

**`LoginPage`**

- По центру экрана `main` с карточкой: иконка и название приложения (`h1`), подзаголовок.
- Две кнопки одинаковой ширины, обычные ссылки `<a mat-stroked-button href="/api/auth/google">Continue with Google</a>` и такая же для GitHub: браузер переходит по ним целиком (spec 6).
- При `?error=oauth_failed` над кнопками блок `role="alert"` с иконкой: «Sign-in failed. Please try again.». Цвета из `--mat-sys-error-container`.
- Логотипов провайдеров нет: в Material Icons их нет. SVG-логотипы можно добавить в F6.

**`UserMenu`** — в шапке `Shell` справа

- Кнопка с аватаром (`img` 32×32, `alt=""`, `referrerpolicy="no-referrer"`, без него аватары Google иногда не загружаются) и именем. Если аватара нет или он не загрузился — иконка `account_circle`.
- `MatMenu` с пунктом Logout (иконка `logout`), он вызывает `AuthService.logout()`.

---

## 6. WebSocket

Без изменений. `SessionService.verify()` готов для проверки cookie в gateway (F5).

---

## 7. Тесты

**Бэкенд** (агент `test-writer`; e2e через `AppModule` и `configureApp()`, сеть закрыта `nock.disableNetConnect()` с разрешением только для `127.0.0.1`)

`test/auth-sso.e2e-spec.ts` — обязательный тест spec 10.1 через настоящие эндпоинты; `nock` подменяет обмен кода и профиль:

- Google: `/api/auth/google` даёт redirect с `state`, `code_challenge` и `code_challenge_method=S256` и ставит `todo_oauth_google`. Callback с этим `state` и cookie создаёт пользователя `google` / `sub`, ставит `todo_session`, перенаправляет на `FRONTEND_URL`. В обмене кода уходит `code_verifier`, соответствующий `code_challenge`. После этого `/api/auth/me` возвращает профиль;
- GitHub: то же для `github` / `id`, email — основной подтверждённый из `/user/emails`;
- повторный вход не создаёт второго пользователя и обновляет профиль;
- вход через GitHub без подтверждённого основного email даёт `email: null`;
- без cookie состояния, с чужим `state`, при `?error=access_denied` и при ошибке обмена кода — redirect на `/login?error=oauth_failed`. Пользователь не создаётся, а при неверном `state` обмен кода даже не вызывается.

`test/auth-session.e2e-spec.ts`:

- `/me` без cookie, с испорченным JWT, с JWT другого секрета, с истёкшим JWT и с JWT несуществующего пользователя — 401 в формате 7.2;
- атрибуты `todo_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, без `Secure` вне production;
- `logout` с сессией — 204 и удалённая cookie, без сессии — 401;
- тестовый вход при `AUTH_TEST_LOGIN=false` — 404.

`test/auth-test-login.e2e-spec.ts`: флаг включается через `vi.hoisted()` до импорта `AppModule`. Вход создаёт пользователя и ставит cookie, `/me` его возвращает; неверное тело (лишнее поле, неизвестный провайдер) — 400.

Unit-тесты: `isTestLoginEnabled()` (три сочетания `AUTH_TEST_LOGIN` и `NODE_ENV`), перевод профиля Google и GitHub в поля `User`, включая выбор email и запасное `displayName`.

Хелпер `test/helpers/session.ts`: создаёт пользователя и возвращает cookie сессии через `UsersService` и `SessionService`. Он понадобится тестам F2–F5 и не зависит от `AUTH_TEST_LOGIN`.

**Фронтенд** (агент `frontend-test-writer`)

- `AuthService`: `loadMe()` при 200 и 401, `logout()` очищает пользователя и переходит на `/login` даже при ошибке запроса;
- `authGuard` и `guestGuard`: пропуск и переход;
- `errorInterceptor`: 401 → `/login` без toast; ошибка в формате 7.2 → toast с `message`; статус 0 → общий текст; `SKIP_ERROR_HANDLING` → без обработки;
- `LoginPage`: ссылки на `/api/auth/google` и `/api/auth/github`; блок ошибки только при `error=oauth_failed`;
- `UserMenu`: имя и аватар, Logout вызывает `AuthService.logout()`;
- `app.spec.ts`: с пользователем `/` открывает оболочку, без пользователя — переход на `/login`. Минимальная правка этого теста делается уже в шаге фронтенда, чтобы `npm run test` проходил.

---

## 8. README

- «Google OAuth setup»: OAuth consent screen (External, Testing, свой аккаунт в Test users), OAuth client типа Web application, redirect URI `http://localhost:4200/api/auth/google/callback`, scopes `openid email profile`, значения в `.env`.
- «GitHub OAuth setup»: OAuth App, Homepage URL и callback URL, генерация client secret, значения в `.env`.
- Переменные: строка `NODE_ENV`, уточнения для `JWT_SECRET` (не короче 32 символов) и `AUTH_TEST_LOGIN`.
- API: таблица эндпоинтов входа; Tests: что покрыто в F1.

---

## 9. Изменения в spec и архитектуре

Решения spec не меняются, добавляются уточнения:

- **spec 6, пункт 2:** cookie состояния `todo_oauth_<provider>` — JWT (HS256, `JWT_SECRET`) с `state` и `code_verifier`, срок 10 минут, `Path=/api/auth`, удаляется на callback.
- **spec 6, таблица провайдеров:** `displayName` у Google — `name`, если пусто — `email`.
- **spec 6, cookie сессии:** `Max-Age` 7 дней, как срок JWT, чтобы вход сохранялся и после закрытия браузера.
- **spec 6, тестовый вход:** ответ 200 с тем же объектом, что у `/me`.
- **spec 11:** строка `NODE_ENV`: `production` включает `Secure` и выключает тестовый вход.
- **Архитектура 2.1:** `APP_GUARD` в `AuthModule`; `TestLoginModule` через `ConditionalModule`. **3.1:** имена файлов `core/`, `UserMenu` пока в `Shell`, `AppHeader` — в F5.

---

## 10. Шаги плана реализации

| Шаг в разделе 7, F1 | Что входит |
|---|---|
| План утверждён | Этот файл |
| Бэкенд | 2.1–2.7, типы `shared/`, блок `env` e2e, уточнения spec и архитектуры 2.1. Проверка запуском: `/api/auth/github` даёт redirect на GitHub, `/api/auth/me` без cookie — 401 |
| Фронтенд | Раздел 5, правка `app.spec.ts`, архитектура 3.1 |
| Тесты SSO (spec 10.1) | Тесты бэкенда из раздела 7 |
| **Тесты фронтенда (добавлено)** | Тесты фронтенда из раздела 7, агент `frontend-test-writer` |
| `security-reviewer` | Ревью и исправления |
| Вручную | Вход через настоящие Google и GitHub, обновление страницы, выход |
| README | Раздел 8 |
| Коммит | До него — `requirements-auditor` по spec 6, 9.1, 10.1 |

После утверждения плана шаг «Тесты фронтенда» добавляется в `docs/implementation-plan.md` с пометкой «(добавлено)».

---

## 11. Что проверить при реализации

- В `passport-oauth2` 1.8 хранилище выбирается по числу параметров `store()` и `verify()`: при PKCE это `store(req, verifier, state, meta, cb)`. Сверить с исходником после установки.
- `nock` 15 перехватывает запросы библиотеки `oauth`, через которую `passport-oauth2` обменивает код (модуль `https`). Архитектура 5 просила проверить это в F1.
- `passport-github2` падает, если `/user/emails` вернул пустой массив. У настоящего аккаунта GitHub хотя бы один адрес есть всегда, поэтому тест «без email» использует список без подтверждённого основного адреса.
- Прокси dev-сервера Angular передаёт бэкенду и переходы браузера на `/api/auth/*`, а не отдаёт `index.html`. Проверяется на ручном шаге.

---

## 12. Исправления после `security-reviewer` (2026-12-11)

Критических и высоких замечаний нет. Исправлено по решению владельца проекта:

| Замечание | Исправление |
|---|---|
| M2: старая cookie после пересоздания базы открывает аккаунт нового пользователя с тем же id | `SessionService.authenticate()` отклоняет JWT, выпущенный раньше, чем создан пользователь (`iat` < `createdAt`). Guard и в F5 gateway вызывают этот метод. Spec 7.1 |
| M1: тестовый вход открывает сессию настоящего пользователя по его публичному id; бэкенд слушает все интерфейсы | `providerUserId` тестового входа должен начинаться с `test-`; предупреждение в лог при старте с включённым флагом. Бэкенд слушает только `127.0.0.1`, прокси ведёт на `127.0.0.1:3000`. Spec 3, 6 |
| L3: от CSRF защищает только `SameSite=Lax` | Middleware `common/origin-check.ts`: `POST`, `PUT`, `PATCH`, `DELETE` с чужим `Origin` получают 403 `FORBIDDEN`. Spec 7.1, 7.2 |
| L2: при `?error=...` cookie состояния не удаляется | Контроллер удаляет `todo_oauth_<provider>` на каждом callback, хранилище state больше не удаляет её само |
| L1: в лог попадает текст из адреса callback | В лог идут тип ошибки и текст без управляющих символов, не длиннее 200 знаков |
| L5: мягкая проверка `FRONTEND_URL` и `NODE_ENV` | `FRONTEND_URL` — только `http`/`https`; `NODE_ENV` — только `development`, `test`, `production`. Spec 11 |

Не исправлялось: L4 (`aud` в JWT — подмена токенов уже невозможна, проверено тестом), L6 (токен Google в query запроса userinfo — поведение библиотеки, запрос идёт по TLS прямо к Google), PKCE для GitHub (не подтверждено, меняет spec 6). Замечание к F5 про глобальный guard и сообщения WebSocket записано в архитектуру, 2.5.
