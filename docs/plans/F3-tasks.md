# F3 — tasks

Plan of feature F3 from spec 13. Spec sections:

- 4, decision 4: cascade deletion;
- 5: the `Task` model;
- 7.1–7.3: task endpoints, counters, sample data;
- 7.4: sorting only; filters and search are F4;
- 9.3: task row, dialog, deletion;
- 9.6: "List without tasks" and "No lists": the "Create sample data" button;
- 10.1 and 10.2: tests.

Requirements: 2.3 (tasks), 3 (create and edit dialog, form validation, empty states, loading), 4 (authorization, input validation), 5 (sample data), 6 (tests), 7 (README). Architecture: [00-architecture.md](00-architecture.md), 2.1–2.3, 3.1–3.2.

---

## 1. Scope

**In scope**

- The `Task` model with the `searchText` field in its very first migration and a `List → Task` cascade.
- Task endpoints:
  - `GET` and `POST /api/lists/:listId/tasks`, `PATCH` and `DELETE /api/tasks/:id`;
  - sorting per spec 7.4.
- `taskCount` and `openTaskCount` counters in every response with lists.
- `POST /api/sample-data`.
- Frontend:
  - a list page with task rows, quick status change, a task dialog with validation and server errors shown at the fields;
  - deletion with confirmation;
  - empty state, loading, an error with Retry;
  - a counter in the sidebar, the task count in the delete-list confirmation, a "Create sample data" button.
- Tests, README.

**Out of scope**

| What | When |
|---|---|
| The `search`, `status`, `priority`, `due` parameters; `GET /api/tasks`; the `/tasks` route | F4 |
| A list select in the dialog (only in "All tasks"); the list name in the task row | F4 |
| Notifications | F5 |
| Task rows as cards on a narrow screen | F6 |

In F3 `GET /api/lists/:listId/tasks` returns all tasks of the list in the order of spec 7.4. It does not read query parameters yet.

---

## 2. Database

The migration `npx prisma migrate dev --name add_task`:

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

- `User` and `List` get the back relation `tasks Task[]`.
- `userId` duplicates the list owner (spec 5). The service takes it from the list checked by `findOwned()`, not from the request.
- The `List → Task` cascade works because foreign keys are on in `better-sqlite3` (verified in F2). Deleting a list deletes its tasks (spec 4, decision 4).
- `searchText` is `title` and `description` joined by a newline, `toLowerCase()`. The field is `NOT NULL` from the first migration, and the service fills it (spec 5). Searching it is F4.

---

## 3. Backend

### 3.1. Files

```
src/tasks/
  tasks.module.ts         imports ListsModule, exports TasksService
  tasks.controller.ts     /api/lists/:listId/tasks and /api/tasks/:id
  tasks.service.ts        findInList, create, update, remove; searchText
  task-order.ts           compareTasks() — the spec 7.4 order, a pure function
  search-text.ts          toSearchText() — the searchText value
  task-values.ts          TASK_STATUSES, TASK_PRIORITIES (satisfies readonly TaskStatus[])
  dto/create-task.dto.ts, dto/update-task.dto.ts, dto/task.dto.ts
src/sample-data/
  sample-data.module.ts, sample-data.controller.ts, sample-data.service.ts
src/common/
  is-calendar-date.ts     decorator: a YYYY-MM-DD string and a real date (2026-02-30 is not)
  is-present.ts           condition for @ValidateIf: null is validated, undefined is not
  trim.ts                 function for @Transform(trim), shared by lists and tasks
src/lists/                counters in responses (lists.service.ts, dto/list.dto.ts)
```

### 3.2. Endpoints

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/lists/:listId/tasks` | — | 200: the list's tasks in the order of spec 7.4; another user's list gives 404 |
| POST | `/api/lists/:listId/tasks` | `{ title, description?, status?, priority?, dueDate? }` | 201: the task; another user's list gives 404 |
| PATCH | `/api/tasks/:id` | Any subset of the task fields | 200: the task; another user's task gives 404 |
| DELETE | `/api/tasks/:id` | — | 204; another user's task gives 404 |
| POST | `/api/sample-data` | — | 201: the created lists with counters; 409 `CONFLICT` if the user already has lists |

A task in a response is as in the spec 7.3 example: `{ id, listId, title, description, status, priority, dueDate, createdAt, updatedAt }`. No `userId` or `searchText`.

### 3.3. Input validation

- **`title`**: whitespace trimmed, then 1 to 200 characters.
- **`description`**: a string of up to 5000 characters, stored as is, `""` by default.
- **`status`**: `TODO`, `IN_PROGRESS` or `DONE`; **`priority`**: `LOW`, `MEDIUM` or `HIGH`. Checked with `@IsIn(...)`; the arrays are matched against the `shared/` types with `satisfies` (the `backend.md` rule).
- **`dueDate`**: `YYYY-MM-DD` and a real date. `2026-13-01`, `2026-02-30` and `1/12/2026` give 400.
- **`null` in `PATCH`** (spec 7.3):
  - `dueDate: null` clears the due date;
  - `null` in `title`, `description`, `status` or `priority` gives 400. These fields use `@ValidateIf((_, v) => v !== undefined)` instead of `@IsOptional()` (which lets `null` through).
- **Extra fields, including `listId`, `userId` and `id`,** give 400 through the global `ValidationPipe`. Moving a task to another list is not supported.
- **`:listId` and `:id`** are checked by `ParseIdPipe` from F2.

### 3.4. Service rules

- **Every Prisma query on tasks has `userId` in `where`.**
  - For `GET` and `POST` on a list, `ListsService.findOwned(userId, listId)` is called first: another user's list gives 404.
  - `update` and `remove` use `where: { id, userId }`, and P2025 becomes 404 through `orNotFound()`.
- **`searchText` is recomputed on creation and on every change of `title` or `description`.** If only one of the two fields changes, the other comes from the current task: the service first reads the owner's task (404 if missing), then updates it.
- **Sorting is done in code by `compareTasks()`:**
  1. tasks not in `DONE` first;
  2. by `dueDate` ascending, tasks without a due date last;
  3. by priority: `HIGH`, `MEDIUM`, `LOW`;
  4. by `createdAt`, then by `id`.

  Status and priority are strings, so their order in the database is wrong (spec 7.4).
- **Counters in lists.**
  - One query `task.groupBy({ by: ['listId', 'status'], where: { userId } })` gives `taskCount` (all tasks) and `openTaskCount` (not in `DONE`) for all of the user's lists at once.
  - The counters are in `GET`, `POST` and `PATCH /api/lists`. A new list has `0` and `0`.
- **Sample data** (spec 7.3). `SampleDataService` creates the data through `ListsService` and `TasksService`, without bypassing the checks and `searchText`.
  - Lists Work and Personal, 10 tasks.
  - Due dates from `Clock.today()` with `addDays`:
    - 2 overdue: −3 and −1 days, neither in `DONE`;
    - 1 due today;
    - 2 in the next three days: +1 and +3;
    - 2 this week: +5 and +6;
    - 3 later (+14) or without a due date, one of them in `DONE`.
  - Different statuses and priorities.
  - If the user already has at least one list, 409 `CONFLICT`.
  - Concurrent double requests are not blocked: the button is disabled while the request runs, and duplicate sample data is harmless.

### 3.5. `shared/`

- `TaskStatus`, `TaskPriority`.
- `Task`: a task in API responses.
- `CreateTaskRequest`, `UpdateTaskRequest`; in `UpdateTaskRequest` `dueDate` can be `null`.
- `TaskList` gets `taskCount` and `openTaskCount`.

---

## 4. Frontend

### 4.1. Files

```
core/dates.ts                        Date ↔ YYYY-MM-DD from local date parts, todayIsoDate()
core/lists.store.ts                  + refresh(): reload without the progress bar (counters),
                                     createSampleData(); create/rename with INLINE_VALIDATION_ERRORS
core/form-errors.ts                  applyServerErrors(), errorText(), validationDetails()
core/http-context.ts                 + the INLINE_VALIDATION_ERRORS token (section 4.4)
core/error.interceptor.ts            shows no toast on a 400 with details for requests with this token
features/tasks/tasks-api.ts          TasksApi: create, update, remove (HTTP)
features/tasks/task-options.ts       statuses and priorities with labels (satisfies TaskStatus[])
features/tasks/task-list-page/       task list (the F2 stub becomes real)
features/tasks/task-item/            task row
features/tasks/task-dialog/          New task and Edit task dialog
features/lists/home-page/            + the "Create sample data" button
layout/lists-sidebar/                + the openTaskCount counter, the task count in the confirmation
styles.scss                          + the cdk-visually-hidden class (CDK mixin) for hidden labels
```

### 4.2. `TaskListPage` (`/lists/:listId`)

- **Header:** an `h1` with the list name and a "New task" button.
- **Loading tasks** with `httpResource` (stable in Angular 22):
  - the URL is built only from the numeric list `id` from `ListsStore` (`security-reviewer` finding in F2, architecture 3.2);
  - while the list is not in the store, no request is sent.
- **States (spec 9.6):**
  - while loading, a `MatProgressBar` above the task list;
  - empty: an `EmptyState` "No tasks yet" with a "New task" button;
  - error: the text "Tasks could not be loaded" and a "Retry" button; the interceptor shows a toast.
- **Tasks** are a `ul` of `TaskItem`.
- **After creating, changing, changing the status of or deleting a task** the page reloads the tasks (the server computes the order again) and calls `ListsStore.refresh()` (the sidebar counters).
- **If the server answers 404** (the list was deleted in another tab): `ListsStore.refresh()`, the list disappears from the store, and the page goes to `/` by the F2 rule.

### 4.3. `TaskItem` (spec 9.3)

- **Title.** Completed tasks are muted: color `--mat-sys-on-surface-variant` and strikethrough.
- **Priority**: a non-interactive `MatChip` label.
- **Due date**: a date like `Dec 14`, or `Dec 14, 2027` if the year is not the current one. The date is built from local date parts, without `toISOString()`.
  - Overdue (`dueDate < today` and the status is not `DONE`): error color and an icon.
  - "Today" on the frontend is the browser's local date. The server and the browser are in the same time zone (spec 4, decision 7).
- **Status**: a compact `MatSelect` in the row with `aria-label` "Status of <title>". A change sends `PATCH { status }` right away.
- **Edit and Delete icon buttons** with `aria-label` "Edit <title>" and "Delete <title>".

### 4.4. `TaskDialog` (spec 9.3)

- **Fields:**
  - Title: required, up to 200 characters after trimming;
  - Description: a `textarea`, up to 5000 characters;
  - Status and Priority: `MatSelect`, `TODO` and `MEDIUM` by default;
  - Due date: `MatDatepicker` with `provideNativeDateAdapter()` and a clear button in the field. The date is sent as `YYYY-MM-DD` built from local date parts. A cleared date is sent as `dueDate: null` when editing.
- **Errors:**
  - under the field after leaving the field or trying to save;
  - Save is disabled while saving;
  - the error text is a `computed` of the field value signals, as fixed in F2.
- **Server errors at the fields (the decision on architecture 3.2, "how not to show a 400 twice"):**
  - dialog requests are marked with the `INLINE_VALIDATION_ERRORS` token;
  - on a 400 `VALIDATION_ERROR` response with `details` the interceptor shows no toast for them, and the dialog puts each error at its field;
  - an error for a field that is not in the form is shown by the dialog as a general text above the buttons;
  - 401 and other errors are handled as usual.
  - `ListDialog` from F2 gets the same token.
- **Edit** opens the dialog with the task's current values and sends only the changed fields.

### 4.5. Other

- **Deleting a task:** a `ConfirmDialog` with the text `Delete "<title>"?`.
- **Deleting a list** (spec 9.3): `Delete "Work" and its 12 tasks?`; for one task, `its 1 task`; without tasks, `Delete "Work"?`.
- **The sidebar counter**: `openTaskCount` to the right of the name, only if it is greater than 0. For screen readers a hidden label "open tasks" is added to the number.
- **The "Create sample data" button on `HomePage`**, next to "Create list" (spec 9.6):
  - `POST /api/sample-data`, then `ListsStore.load()`, and the home page goes to the first list;
  - the button is disabled while the request runs;
  - 409 shows a toast with the server's text.

---

## 5. WebSocket

No changes. Task notifications are F5.

---

## 6. Tests

**Backend** (the `test-writer` agent)

`test/tasks.e2e-spec.ts`:

- **The required test of spec 10.1, second part:** a user creates a list, then a task, and the task appears in `GET /api/lists/:id/tasks` with the defaults `TODO`, `MEDIUM`, `""`, `dueDate: null`.
- **Changes:**
  - `PATCH` of several fields;
  - `dueDate: null` clears the due date;
  - `DELETE` gives 204, then 404.
- **Validation error format (spec 10.2):** 400 `VALIDATION_ERROR` with `details` for:
  - an empty `title`, a `title` of spaces, 201 characters;
  - a `description` longer than 5000;
  - unknown `status` and `priority`;
  - invalid `dueDate` values;
  - `null` in `title`, `description`, `status`, `priority`;
  - `listId` and other extra fields in `PATCH`.
- **Another user's tasks (spec 10.1),** users A and B:
  - B gets 404 on `GET` of A's list tasks, on `POST` to A's list, on `PATCH` and `DELETE` of A's task;
  - A's tasks are unchanged afterwards.
- **Sorting per spec 7.4** on a set of tasks with different statuses, due dates and priorities.
- **Counters** `taskCount` and `openTaskCount` in `GET /api/lists` and in the `PATCH /api/lists/:id` response.
- **Cascade:** deleting a list deletes its tasks.
- **`searchText`** is filled and updated in lower case, Cyrillic included.

`test/sample-data.e2e-spec.ts` (`Clock` replaced, "today" fixed):

- 201: Work and Personal with counters;
- the due dates are spread per spec 7.3 relative to the replaced date;
- overdue tasks are not in `DONE`;
- a second call and a call when a list already exists give 409 `CONFLICT`;
- without a session, 401.

Unit tests: `compareTasks()`, `toSearchText()`, the `IsCalendarDate` decorator.

**Frontend** (the `frontend-test-writer` agent; the task form test is the minimum of spec 10.3):

- `TaskDialog`:
  - Title required and up to 200 characters, Description up to 5000;
  - the date is sent as `YYYY-MM-DD` from local date parts, a cleared date as `null`;
  - server errors appear at the fields, Save is disabled while saving;
  - Edit sends only the changed fields.
- `core/dates.ts`: conversion both ways without shifting the day.
- `TaskItem`: overdue (not `DONE`, due date before today), status change.
- `TaskListPage`: loading tasks, the empty state, reloading the tasks and the counters after a change.
- `errorInterceptor`: on a 400 with `details` and the `INLINE_VALIDATION_ERRORS` token no toast is shown; without the token it is.
- `HomePage`: "Create sample data" calls the API and reloads the lists.
- `ListsSidebar`: the confirmation text with the task count.

---

## 7. README

- A "Sample data" section: the "Create sample data" button in the empty state and `POST /api/sample-data`; what the data contains; 409 if the user already has lists.
- API:
  - a table of the task endpoints;
  - rules: the `dueDate` format, `null` in `PATCH`, a task cannot be moved to another list, the sort order;
  - counters in responses with lists.
- "Deleting a list": tasks are deleted together with the list, and the confirmation shows their number. The "from F3 on" notes are removed.
- Tests: what F3 covers.

---

## 8. Changes to the spec and the architecture

The spec decisions do not change; clarifications are added:

- **spec 7.3:**
  - remove the F2 note about the counters;
  - `dueDate` is a real calendar date `YYYY-MM-DD`, otherwise 400;
  - `description` is stored as is, without trimming.
- **spec 9.6** (closes the architecture 3.2 question): form requests are marked to say they show 400 errors with `details` at their fields; the interceptor shows no toast for them. Other errors are handled as before.
- **Architecture:**
  - 2.1: `TasksModule` and `SampleDataModule` as built;
  - 3.1: the new components, `TasksApi`, `ListsStore.refresh()`;
  - 3.2: the decision on 400 errors instead of "decided in F3".

---

## 9. Implementation plan steps

| Step in section 7, F3 | What it covers |
|---|---|
| Plan approved | This file |
| Backend: `Task` model, CRUD, sorting, counters, sample data | Sections 2 and 3. Checked by running against a temporary database with test login |
| Backend: the `searchText` field | Done in the same step as the previous one: the field must be in the first `Task` migration, and the service must fill it from the first created task. Both steps are checked together |
| Frontend | Section 4, spec 9.6 and architecture clarifications |
| Tests | Section 6: backend (`test-writer`) and frontend (`frontend-test-writer`, including the required form test) |
| **`security-reviewer` (added)** | New task and sample data endpoints: owner, 404, input, field injection |
| Manually | Create sample data, change statuses, edit and delete a task, delete a list with tasks |
| README | Section 7 |
| Commit | Before it, `requirements-auditor` on spec 5, 7.3, 7.4 (sorting), 9.3, 9.6, 10.1, 10.2 |

Once the plan is approved, the `security-reviewer` step goes into `docs/implementation-plan.md` marked "(added)".

---

## 10. Fixes after `security-reviewer` (2026-12-12)

No critical, high or medium findings. The low ones were fixed:

| Finding | Fix |
|---|---|
| L1: the list was deleted between `findOwned` and the task insert, and Prisma error P2003 gave 500 | `orNotFound()` takes Prisma codes; `TasksService.create` turns P2003 into 404 `List not found`. e2e: `findOwned` returns an already deleted list → 404 |
| L2: a body like `{"title":[[[[…]]]]}` overflowed the `class-transformer` stack, 500, in every DTO | Before transformation `ApiValidationPipe` checks the depth of the body and query without recursion (`isDeeperThan()`); more than 10 levels gives 400 `VALIDATION_ERROR` without `details`. Spec 7.2 clarified, a unit test and an e2e test |
| L3: two concurrent `POST /api/sample-data` both saw "no lists" and created the data twice | `SampleDataService` keeps in memory the ids of users whose data is being created: the second request gets 409. Spec 7.3 clarified, a deterministic e2e test (the first request is paused before creating the lists) |
| L4: the rule "`Task.userId` = list owner" rests only on code | Tests: `userId` in the database for a task and for every sample task. No composite foreign key was added: it would change spec 5 |
| L5: `@MaxLength` counts an emoji as one character and the form as two; through the API one could save a name the dialog would not accept | `@MaxTextLength()` (`common/max-text-length.ts`) counts by `String.length`, for tasks and lists. Spec 5 clarified, a unit test, e2e tests with 100 and 101 emoji |
| I2: `/lists/01` and `/lists/0x1` opened list 1 without highlighting it in the panel | `TaskListPage` accepts `listId` only by `/^[1-9]\d*$/`; anything else is a missing list. Spec 9.1 clarified |
| I3 (for F4): the task endpoint needs a query parameter DTO | Recorded in architecture 2.1 |
| T1–T6: gaps in tests | e2e: a foreign `Origin` on task and sample data routes → 403; arrays and objects in fields, extra `searchText`, `createdAt`, `updatedAt` → 400. Frontend: a 401 on a request with `INLINE_VALIDATION_ERRORS` leads to `/login`; a late sample data response after `reset()` is ignored; no request for a `listId` like `../sample-data` |

Not fixed: I1 (`__proto__` and `constructor` keys in the body are silently dropped) and I4 (sample data counts the lists with a direct query filtered by owner): no harm.
