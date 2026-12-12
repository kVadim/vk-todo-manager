# F3 — задачи

План фичи F3 из spec 13. Разделы spec:

- 4, решение 4 — каскадное удаление;
- 5 — модель `Task`;
- 7.1–7.3 — эндпоинты задач, счётчики, тестовые данные;
- 7.4 — только сортировка; фильтры и поиск — F4;
- 9.3 — строка задачи, диалог, удаление;
- 9.6 — «Список без задач» и «Нет списков»: кнопка «Create sample data»;
- 10.1 и 10.2 — тесты.

Требования: 2.3 (задачи), 3 (диалог создания и редактирования, проверка формы, пустые состояния, загрузка), 4 (авторизация, проверка ввода), 5 (тестовые данные), 6 (тесты), 7 (README). Архитектура: [00-architecture.md](00-architecture.md), 2.1–2.3, 3.1–3.2.

---

## 1. Объём

**Входит**

- Модель `Task` с полем `searchText` в первой же миграции и каскадом `List → Task`.
- Эндпоинты задач:
  - `GET` и `POST /api/lists/:listId/tasks`, `PATCH` и `DELETE /api/tasks/:id`;
  - сортировка по spec 7.4.
- Счётчики `taskCount` и `openTaskCount` во всех ответах со списками.
- `POST /api/sample-data`.
- Фронтенд:
  - страница списка со строками задач, быстрая смена статуса, диалог задачи с проверкой и ошибками сервера у полей;
  - удаление с подтверждением;
  - пустое состояние, загрузка, ошибка с Retry;
  - счётчик в боковой панели, число задач в подтверждении удаления списка, кнопка «Create sample data».
- Тесты, README.

**Не входит**

| Что | Когда |
|---|---|
| Параметры `search`, `status`, `priority`, `due`; `GET /api/tasks`; маршрут `/tasks` | F4 |
| Выбор списка в диалоге (только в «All tasks»); название списка в строке задачи | F4 |
| Уведомления | F5 |
| Строки задач карточками на узком экране | F6 |

В F3 `GET /api/lists/:listId/tasks` возвращает все задачи списка в порядке spec 7.4. Параметры запроса он пока не читает.

---

## 2. База данных

Миграция `npx prisma migrate dev --name add_task`:

```prisma
model Task {
  id          Int      @id @default(autoincrement())
  listId      Int
  list        List     @relation(fields: [listId], references: [id], onDelete: Cascade)
  userId      Int
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  title       String
  description String   @default("")
  status      String   @default("TODO")
  priority    String   @default("MEDIUM")
  dueDate     String?
  searchText  String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([userId, listId])
  @@index([userId, dueDate])
}
```

- В `User` и `List` добавляется обратная связь `tasks Task[]`.
- `userId` дублирует владельца списка (spec 5). Сервис берёт его из списка, проверенного `findOwned()`, а не из запроса.
- Каскад `List → Task` работает, потому что внешние ключи в `better-sqlite3` включены (проверено в F2). Удаление списка удаляет его задачи (spec 4, решение 4).
- `searchText` — `title` и `description` через перевод строки, `toLowerCase()`. Поле `NOT NULL` с первой миграции, его заполняет сервис (spec 5). Поиск по нему — в F4.

---

## 3. Бэкенд

### 3.1. Файлы

```
src/tasks/
  tasks.module.ts         импортирует ListsModule, экспортирует TasksService
  tasks.controller.ts     /api/lists/:listId/tasks и /api/tasks/:id
  tasks.service.ts        findInList, create, update, remove; searchText
  task-order.ts           compareTasks() — сортировка spec 7.4, чистая функция
  search-text.ts          toSearchText() — значение searchText
  task-values.ts          TASK_STATUSES, TASK_PRIORITIES (satisfies readonly TaskStatus[])
  dto/create-task.dto.ts, dto/update-task.dto.ts, dto/task.dto.ts
src/sample-data/
  sample-data.module.ts, sample-data.controller.ts, sample-data.service.ts
src/common/
  is-calendar-date.ts     декоратор: строка YYYY-MM-DD и настоящая дата (2026-02-30 — нет)
  is-present.ts           условие для @ValidateIf: null проверяется, undefined — нет
  trim.ts                 функция для @Transform(trim), общая для списков и задач
src/lists/                счётчики в ответах (lists.service.ts, dto/list.dto.ts)
```

### 3.2. Эндпоинты

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| GET | `/api/lists/:listId/tasks` | — | 200: задачи списка в порядке spec 7.4; чужой список — 404 |
| POST | `/api/lists/:listId/tasks` | `{ title, description?, status?, priority?, dueDate? }` | 201: задача; чужой список — 404 |
| PATCH | `/api/tasks/:id` | Любое подмножество полей задачи | 200: задача; чужая — 404 |
| DELETE | `/api/tasks/:id` | — | 204; чужая — 404 |
| POST | `/api/sample-data` | — | 201: созданные списки со счётчиками; 409 `CONFLICT`, если списки уже есть |

Задача в ответе — как в примере spec 7.3: `{ id, listId, title, description, status, priority, dueDate, createdAt, updatedAt }`. Без `userId` и `searchText`.

### 3.3. Проверка ввода

- **`title`** — обрезка пробелов, затем от 1 до 200 символов.
- **`description`** — строка до 5000 символов, хранится как есть, по умолчанию `""`.
- **`status`** — `TODO`, `IN_PROGRESS` или `DONE`; **`priority`** — `LOW`, `MEDIUM` или `HIGH`. Проверка через `@IsIn(...)`, массивы сверены с типами `shared/` через `satisfies` (правило `backend.md`).
- **`dueDate`** — `YYYY-MM-DD` и настоящая дата. `2026-13-01`, `2026-02-30` и `1/12/2026` дают 400.
- **`null` в `PATCH`** (spec 7.3):
  - `dueDate: null` очищает срок;
  - `null` в `title`, `description`, `status` или `priority` даёт 400. Для этих полей вместо `@IsOptional()` (он пропускает `null`) стоит `@ValidateIf((_, v) => v !== undefined)`.
- **Лишние поля, в том числе `listId`, `userId` и `id`,** дают 400 через глобальный `ValidationPipe`. Перенос задачи в другой список не поддерживается.
- **`:listId` и `:id`** проверяет `ParseIdPipe` из F2.

### 3.4. Правила сервиса

- **Каждый запрос Prisma к задачам содержит `userId` в `where`.**
  - Для `GET` и `POST` по списку сначала вызывается `ListsService.findOwned(userId, listId)`: чужой список даёт 404.
  - `update` и `remove` работают с `where: { id, userId }`, а P2025 превращается в 404 через `orNotFound()`.
- **`searchText` пересчитывается при создании и при каждом изменении `title` или `description`.** Если меняется только одно из двух полей, второе берётся из текущей задачи: сервис сначала читает задачу владельца (404, если её нет), потом обновляет.
- **Сортировка — в коде, функцией `compareTasks()`:**
  1. сначала задачи не в `DONE`;
  2. по `dueDate` по возрастанию, задачи без срока в конце;
  3. по приоритету: `HIGH`, `MEDIUM`, `LOW`;
  4. по `createdAt`, затем по `id`.

  Статус и приоритет — строки, в базе их порядок неверный (spec 7.4).
- **Счётчики в списках.**
  - Один запрос `task.groupBy({ by: ['listId', 'status'], where: { userId } })` даёт `taskCount` (все задачи) и `openTaskCount` (не в `DONE`) сразу для всех списков пользователя.
  - Счётчики есть в `GET`, `POST` и `PATCH /api/lists`. У нового списка это `0` и `0`.
- **Тестовые данные** (spec 7.3). `SampleDataService` создаёт данные через `ListsService` и `TasksService`, не в обход проверок и `searchText`.
  - Списки Work и Personal, 10 задач.
  - Сроки от `Clock.today()` через `addDays`:
    - 2 просроченные: −3 и −1 день, обе не в `DONE`;
    - 1 на сегодня;
    - 2 в ближайшие три дня: +1 и +3;
    - 2 на неделе: +5 и +6;
    - 3 позже (+14) или без срока, одна из них в `DONE`.
  - Статусы и приоритеты разные.
  - Если у пользователя уже есть хотя бы один список — 409 `CONFLICT`.
  - Одновременные двойные запросы не блокируются: кнопка недоступна, пока идёт запрос, а дубль тестовых данных безвреден.

### 3.5. `shared/`

- `TaskStatus`, `TaskPriority`.
- `Task` — задача в ответах API.
- `CreateTaskRequest`, `UpdateTaskRequest`; в `UpdateTaskRequest` поле `dueDate` может быть `null`.
- `TaskList` получает `taskCount` и `openTaskCount`.

---

## 4. Фронтенд

### 4.1. Файлы

```
core/dates.ts                        Date ↔ YYYY-MM-DD по локальным компонентам, todayIsoDate()
core/lists.store.ts                  + refresh(): перезагрузка без полосы загрузки (счётчики),
                                     createSampleData(); create/rename с INLINE_VALIDATION_ERRORS
core/form-errors.ts                  applyServerErrors(), errorText(), validationDetails()
core/http-context.ts                 + токен INLINE_VALIDATION_ERRORS (раздел 4.4)
core/error.interceptor.ts            не показывает toast на 400 с details для запросов с этим токеном
features/tasks/tasks-api.ts          TasksApi: create, update, remove (HTTP)
features/tasks/task-options.ts       статусы и приоритеты с подписями (satisfies TaskStatus[])
features/tasks/task-list-page/       список задач (заготовка из F2 становится настоящей)
features/tasks/task-item/            строка задачи
features/tasks/task-dialog/          диалог New task и Edit task
features/lists/home-page/            + кнопка «Create sample data»
layout/lists-sidebar/                + счётчик openTaskCount, число задач в подтверждении
styles.scss                          + класс cdk-visually-hidden (миксин CDK) для скрытых подписей
```

### 4.2. `TaskListPage` (`/lists/:listId`)

- **Шапка:** `h1` с названием списка и кнопка «New task».
- **Загрузка задач** — `httpResource` (стабилен в Angular 22):
  - адрес строится только из числового `id` списка из `ListsStore` (замечание `security-reviewer` в F2, архитектура 3.2);
  - пока списка в store нет, запрос не отправляется.
- **Состояния (spec 9.6):**
  - пока идёт загрузка — `MatProgressBar` над списком задач;
  - пусто — `EmptyState` «No tasks yet» с кнопкой «New task»;
  - ошибка — текст «Tasks could not be loaded» и кнопка «Retry»; toast показывает interceptor.
- **Задачи** — `ul` из `TaskItem`.
- **После создания, изменения, смены статуса или удаления** страница перезагружает задачи (порядок снова считает сервер) и вызывает `ListsStore.refresh()` (счётчики в боковой панели).
- **Если сервер ответил 404** (список удалили в другой вкладке): `ListsStore.refresh()`, список пропадает из store, и страница уходит на `/` по правилу F2.

### 4.3. `TaskItem` (spec 9.3)

- **Название.** Выполненные задачи приглушены: цвет `--mat-sys-on-surface-variant` и зачёркивание.
- **Приоритет** — неинтерактивная метка `MatChip`.
- **Срок** — дата вида `Dec 14` или `Dec 14, 2027`, если год не текущий. Дата собирается из локальных компонентов, без `toISOString()`.
  - Просроченная (`dueDate < сегодня` и статус не `DONE`) — цвет ошибки и иконка.
  - «Сегодня» на фронтенде — локальная дата браузера. Сервер и браузер в одном поясе (spec 4, решение 7).
- **Статус** — компактный `MatSelect` в строке с `aria-label` «Status of <название>». Изменение сразу отправляет `PATCH { status }`.
- **Кнопки-иконки Edit и Delete** с `aria-label` «Edit <название>» и «Delete <название>».

### 4.4. `TaskDialog` (spec 9.3)

- **Поля:**
  - Title — обязательно, до 200 символов после обрезки;
  - Description — `textarea`, до 5000 символов;
  - Status и Priority — `MatSelect`, по умолчанию `TODO` и `MEDIUM`;
  - Due date — `MatDatepicker` с `provideNativeDateAdapter()` и кнопкой очистки в поле. Дата уходит как `YYYY-MM-DD` из локальных компонентов. Очищенная дата при редактировании отправляется как `dueDate: null`.
- **Ошибки:**
  - под полем после ухода с поля или попытки сохранить;
  - пока идёт сохранение, Save недоступна;
  - текст ошибки — `computed` от сигналов значений полей, как исправили в F2.
- **Ошибки сервера у полей (решение по архитектуре 3.2 «как не показывать 400 дважды»):**
  - запросы диалогов помечаются токеном `INLINE_VALIDATION_ERRORS`;
  - на ответ 400 `VALIDATION_ERROR` с `details` interceptor для них toast не показывает, а диалог ставит каждую ошибку у своего поля;
  - ошибку для поля, которого нет в форме, диалог показывает общим текстом над кнопками;
  - 401 и остальные ошибки обрабатываются как обычно.
  - Тот же токен получает `ListDialog` из F2.
- **Edit** открывает диалог с текущими значениями задачи и отправляет только изменённые поля.

### 4.5. Остальное

- **Удаление задачи:** `ConfirmDialog` с текстом `Delete "<title>"?`.
- **Удаление списка** (spec 9.3): `Delete "Work" and its 12 tasks?`; для одной задачи — `its 1 task`; без задач — `Delete "Work"?`.
- **Счётчик в боковой панели** — `openTaskCount` справа от названия, только если он больше 0. Для экранных дикторов к числу добавляется скрытая подпись «open tasks».
- **Кнопка «Create sample data» на `HomePage`** рядом с «Create list» (spec 9.6):
  - `POST /api/sample-data`, затем `ListsStore.load()`, и главная переходит на первый список;
  - пока идёт запрос, кнопка недоступна;
  - 409 показывает toast с текстом сервера.

---

## 5. WebSocket

Без изменений. Уведомления по задачам — F5.

---

## 6. Тесты

**Бэкенд** (агент `test-writer`)

`test/tasks.e2e-spec.ts`:

- **Обязательный тест spec 10.1, вторая часть:** пользователь создаёт список, затем задачу, и задача видна в `GET /api/lists/:id/tasks` со значениями по умолчанию: `TODO`, `MEDIUM`, `""`, `dueDate: null`.
- **Изменение:**
  - `PATCH` нескольких полей;
  - `dueDate: null` очищает срок;
  - `DELETE` даёт 204, затем 404.
- **Формат ошибок валидации (spec 10.2):** 400 `VALIDATION_ERROR` с `details` для:
  - пустого `title`, `title` из пробелов, 201 символа;
  - `description` длиннее 5000;
  - неизвестных `status` и `priority`;
  - неверных `dueDate`;
  - `null` в `title`, `description`, `status`, `priority`;
  - `listId` и других лишних полей в `PATCH`.
- **Чужие задачи (spec 10.1),** пользователи A и B:
  - B получает 404 на `GET` задач списка A, на `POST` в список A, на `PATCH` и `DELETE` задачи A;
  - задачи A после этого не изменились.
- **Сортировка по spec 7.4** на наборе задач с разными статусами, сроками и приоритетами.
- **Счётчики** `taskCount` и `openTaskCount` в `GET /api/lists` и в ответе `PATCH /api/lists/:id`.
- **Каскад:** удаление списка удаляет его задачи.
- **`searchText`** заполняется и обновляется в нижнем регистре, в том числе для кириллицы (`Привет` → `привет`).

`test/sample-data.e2e-spec.ts` (`Clock` подменён, «сегодня» фиксировано):

- 201: Work и Personal со счётчиками;
- сроки задач распределены по spec 7.3 относительно подменённой даты;
- просроченные задачи не в `DONE`;
- повторный вызов и вызов при уже созданном списке дают 409 `CONFLICT`;
- без сессии — 401.

Unit-тесты: `compareTasks()`, `toSearchText()`, декоратор `IsCalendarDate`.

**Фронтенд** (агент `frontend-test-writer`; тест формы задачи — минимум spec 10.3):

- `TaskDialog`:
  - Title обязательно и до 200 символов, Description до 5000;
  - дата уходит как `YYYY-MM-DD` из локальных компонентов, очищенная дата — `null`;
  - ошибки сервера встают у полей, Save недоступна во время сохранения;
  - Edit отправляет только изменённые поля.
- `core/dates.ts`: перевод в обе стороны без сдвига дня.
- `TaskItem`: просрочка (не `DONE`, срок раньше сегодня), смена статуса.
- `TaskListPage`: загрузка задач, пустое состояние, перезагрузка задач и счётчиков после изменения.
- `errorInterceptor`: на 400 с `details` и токеном `INLINE_VALIDATION_ERRORS` toast не показывается, без токена — показывается.
- `HomePage`: «Create sample data» вызывает API и перезагружает списки.
- `ListsSidebar`: текст подтверждения с числом задач.

---

## 7. README

- Раздел «Sample data»: кнопка «Create sample data» в пустом состоянии и `POST /api/sample-data`; состав данных; 409, если списки уже есть.
- API:
  - таблица эндпоинтов задач;
  - правила: формат `dueDate`, `null` в `PATCH`, задачу нельзя перенести в другой список, порядок сортировки;
  - счётчики в ответах со списками.
- «Deleting a list»: задачи удаляются вместе со списком, подтверждение показывает их число. Пометки «с F3» убираются.
- Tests: что покрыто в F3.

---

## 8. Изменения в spec и архитектуре

Решения spec не меняются, добавляются уточнения:

- **spec 7.3:**
  - убрать пометку F2 про счётчики;
  - `dueDate` — настоящая календарная дата `YYYY-MM-DD`, иначе 400;
  - `description` хранится как есть, без обрезки.
- **spec 9.6** (закрывает вопрос архитектуры 3.2): запросы форм помечаются, что ошибки 400 с `details` они показывают у полей; interceptor для них toast не показывает. Остальные ошибки — как прежде.
- **Архитектура:**
  - 2.1 `TasksModule` и `SampleDataModule` — по факту;
  - 3.1 — новые компоненты, `TasksApi`, `ListsStore.refresh()`;
  - 3.2 — решение про ошибки 400 вместо «решается в F3».

---

## 9. Шаги плана реализации

| Шаг в разделе 7, F3 | Что входит |
|---|---|
| План утверждён | Этот файл |
| Бэкенд: модель `Task`, CRUD, сортировка, счётчики, тестовые данные | Разделы 2 и 3. Проверка запуском на временной базе с тестовым входом |
| Бэкенд: поле `searchText` | Делается в том же шаге, что и предыдущий: поле обязано быть в первой миграции `Task`, а сервис должен заполнять его с первой созданной задачи. Оба шага отмечаются вместе |
| Фронтенд | Раздел 4, уточнения spec 9.6 и архитектуры |
| Тесты | Раздел 6: бэкенд (`test-writer`) и фронтенд (`frontend-test-writer`, включая обязательный тест формы) |
| **`security-reviewer` (добавлено)** | Новые эндпоинты задач и тестовых данных: владелец, 404, ввод, подстановка полей |
| Вручную | Создать тестовые данные, поменять статусы, отредактировать и удалить задачу, удалить список с задачами |
| README | Раздел 7 |
| Коммит | До него — `requirements-auditor` по spec 5, 7.3, 7.4 (сортировка), 9.3, 9.6, 10.1, 10.2 |

После утверждения плана шаг `security-reviewer` вносится в `docs/implementation-plan.md` с пометкой «(добавлено)».

---

## 10. Исправления после `security-reviewer` (2026-12-12)

Критических, высоких и средних замечаний нет. Исправлены низкие:

| Замечание | Исправление |
|---|---|
| L1: список удалили между `findOwned` и созданием задачи — ошибка Prisma P2003 давала 500 | `orNotFound()` принимает коды Prisma; `TasksService.create` переводит P2003 в 404 `List not found`. e2e: `findOwned` возвращает уже удалённый список → 404 |
| L2: тело вроде `{"title":[[[[…]]]]}` переполняло стек `class-transformer` — 500, во всех DTO | `ApiValidationPipe` до преобразования проверяет глубину тела и query без рекурсии (`isDeeperThan()`), больше 10 уровней — 400 `VALIDATION_ERROR` без `details`. Уточнение spec 7.2, unit-тест и e2e |
| L3: два одновременных `POST /api/sample-data` оба видели «списков нет» и создавали данные дважды | `SampleDataService` хранит в памяти id пользователей, для которых данные создаются: второй запрос получает 409. Уточнение spec 7.3, детерминированный e2e (первый запрос остановлен перед созданием списков) |
| L4: правило «`Task.userId` = владелец списка» держится только на коде | Тесты: `userId` в базе у задачи и у всех тестовых задач. Составной внешний ключ не вводился: он меняет spec 5 |
| L5: `@MaxLength` считает эмодзи одним символом, а форма — двумя; через API можно было сохранить название, которое диалог не пропустит | `@MaxTextLength()` (`common/max-text-length.ts`) считает по `String.length`, для задач и списков. Уточнение spec 5, unit-тест, e2e на 100 и 101 эмодзи |
| I2: `/lists/01` и `/lists/0x1` открывали список 1 без подсветки в панели | `TaskListPage` принимает `listId` только по `/^[1-9]\d*$/`, остальное — несуществующий список. Уточнение spec 9.1 |
| I3 (для F4): эндпоинту задач нужен DTO query-параметров | Записано в архитектуру 2.1 |
| T1–T6: пробелы в тестах | e2e: чужой `Origin` на маршрутах задач и тестовых данных → 403; массивы и объекты в полях, лишние `searchText`, `createdAt`, `updatedAt` → 400. Фронтенд: 401 у запроса с `INLINE_VALIDATION_ERRORS` ведёт на `/login`; поздний ответ тестовых данных после `reset()` игнорируется; для `listId` вида `../sample-data` запроса нет |

Не исправлялось: I1 (ключи `__proto__` и `constructor` в теле молча отбрасываются) и I4 (тестовые данные считают списки прямым запросом с фильтром по владельцу) — вреда нет.
