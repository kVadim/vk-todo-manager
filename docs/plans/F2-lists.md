# F2 — lists

Plan of feature F2 from spec 13. Spec sections: 5 (the `List` model), 7.1–7.3 (API rules, errors, list endpoints), 9.1 (routes `/` and `/lists/:listId`), 9.2 (sidebar), 9.3 (delete confirmation dialog), 9.6 ("no lists" and loading states), 10.1 (tests of creation and access to another user's data). Requirements: 2.2 (lists), 3 (left panel, empty states, loading), 4 (authorization of every operation, input validation), 6 (tests), 7 (README: deleting a list). Architecture: [00-architecture.md](00-architecture.md), 2.1–2.3, 3.1–3.2.

---

## 1. Scope

**In scope**

- The `List` model and a migration.
- `GET`, `POST`, `PATCH`, `DELETE` for `/api/lists` filtered by owner; another user's or a missing list gives 404.
- Frontend:
  - `ListsStore`;
  - a sidebar with the lists, a "New list" button and a Rename and Delete menu for each list;
  - a dialog for creating and renaming;
  - delete confirmation;
  - home page: go to the first list or show the empty state;
  - list page `/lists/:listId`: only the name and the empty state for now, F3 adds the tasks.
- Tests, README.

**Out of scope**

| What | When | Why |
|---|---|---|
| `taskCount` and `openTaskCount` counters in responses | F3 | There is no `Task` table yet. The implementation plan puts the counters in F3 |
| Deleting the tasks together with the list (cascade) | F3 | The `Task.listId` relation with `onDelete: Cascade` appears in the `Task` migration. In F2 the only cascade is from `User` to `List` |
| The task count in the delete confirmation | F3 | In F2 the text is `Delete "Work"?` |
| A "Create sample data" button in the empty state | F3 | The `POST /api/sample-data` endpoint is F3 |
| The "All tasks" item in the sidebar | F4 | |
| `MatSidenav` in `over` mode on a narrow screen | F6 | |

In F2 a list in API responses is `{ id, name }`. F3 adds `taskCount` and `openTaskCount`, as in spec 7.3.

---

## 2. Database

The model (spec 5) and the migration `npx prisma migrate dev --name add_list`:

```prisma
model List {
  id        Int      @id @default(autoincrement())
  userId    Int
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  name      String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([userId])
}
```

`User` gets the back relation `lists List[]`. The migration only adds a table; existing data does not change.

---

## 3. Backend

### 3.1. Files

```
src/lists/
  lists.module.ts       exports ListsService (TasksModule needs findOwned in F3)
  lists.controller.ts   /api/lists, @ApiTags('lists'), @ApiCookieAuth
  lists.service.ts      findAll, create, rename, remove, findOwned
  dto/list-name.dto.ts  POST and PATCH body: { name }
  dto/list.dto.ts       response for Swagger and the List → TaskList mapping
src/common/
  parse-id.pipe.ts      path id: integer 1…2147483647, otherwise 400
  not-found.ts          orNotFound(): Prisma error P2025 → 404 (tasks need it too in F3)
```

### 3.2. Endpoints

All are protected by the global guard: 401 without a session. State-changing requests go through the `Origin` check (spec 7.1).

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/lists` | — | 200: the user's `[{ id, name }]` in creation order (by `id`) |
| POST | `/api/lists` | `{ name }` | 201: the created list |
| PATCH | `/api/lists/:id` | `{ name }` | 200: the changed list |
| DELETE | `/api/lists/:id` | — | 204 |

### 3.3. Rules

- **Owner.** Every `ListsService` method takes `userId` from `@CurrentUser()` as its first argument and puts it into the `where` of every Prisma query.
  - `rename` and `remove` use `update` and `delete` with `where: { id, userId }`: Prisma 7 allows extra fields in a unique `where`.
  - If there is no record (Prisma error P2025), a `NotFoundException` is thrown. Another user's list and a missing list are indistinguishable: both give 404.
- **`findOwned(userId, listId)`** returns the list or throws 404. Tasks call it in F3, architecture 2.3.
- **`name`:**
  - whitespace trimmed with `@Transform`;
  - then `@IsString()`, `@IsNotEmpty()`, `@MaxLength(100)` (spec 5: 1–100 characters after trimming);
  - extra fields give 400, handled by the global `ValidationPipe`;
  - duplicate names are allowed; the spec does not forbid them.
- **Path `id`.** `ParseIdPipe` accepts an integer from 1 to 2147483647, otherwise 400 `VALIDATION_ERROR` with `details: [{ field: 'id', … }]`. Without it `abc` would give a 400 without `details`, and a number that is too large a Prisma error, that is 500. Tasks will use the pipe too in F3.

### 3.4. `shared/`

- `TaskList`: a list in API responses, `{ id, name }`. F3 adds `taskCount` and `openTaskCount`.
- `ListNameRequest`: POST and PATCH body, `{ name }`.

---

## 4. Frontend

### 4.1. Files

```
core/lists.store.ts                  ListsStore — the only source of lists
layout/lists-sidebar/                ListsSidebar — lists, New list, Rename / Delete menu
layout/list-dialog/                  ListDialog — create and rename (MatDialog)
shared/ui/confirm-dialog/            ConfirmDialog — confirmation (MatDialog)
shared/ui/empty-state/               EmptyState — icon, title, text, buttons through ng-content
features/lists/home-page/            HomePage — route `/`
features/tasks/task-list-page/       TaskListPage — route `/lists/:listId`, only the name in F2
```

### 4.2. `ListsStore` (`providedIn: 'root'`, signals)

- **State:** `lists`, `loading`, `loaded` (the first load has finished; `HomePage` needs it to tell "not loaded yet" from "no lists") and `error`.
- **Methods:**
  - `load()`;
  - `create(name)` appends the list;
  - `rename(id, name)` replaces the list;
  - `remove(id)` removes the list.

  The state changes only after the server responds, without reloading all lists. In F3 the store will be reloaded after task changes for the counters.
- **`reset()`** clears the state. The store lives for the whole app lifetime, while `Shell` loads the lists when created and calls `reset()` when destroyed. This way, after signing out and in as another user, the old lists do not flash.

### 4.3. Routes (spec 9.1)

```
{ path: '', component: Shell, canActivate: [authGuard], children: [
    { path: '', pathMatch: 'full', component: HomePage },
    { path: 'lists/:listId', component: TaskListPage },
] }
```

`/login` and `**` are unchanged. All screens are loaded lazily (`loadComponent`): otherwise from F2 on the initial bundle goes over the build budget (500 kB).

### 4.4. Screens

- **`ListsSidebar`**, inside the `nav` of the `Shell` sidebar:
  - a `MatProgressBar` at the top while loading (spec 9.6);
  - the lists are a custom `ul` of `routerLink` links to `/lists/:id`, the current one highlighted (`routerLinkActive`, `aria-current`). Not `mat-nav-list`: a menu button inside a link is invalid HTML;
  - each list has an icon button `more_vert` with `aria-label="Actions for <name>"`; it opens a `MatMenu` with Rename and Delete;
  - a "New list" button;
  - on a load error, the text "Lists could not be loaded" and a "Retry" button. The interceptor shows a toast with the error text. Together this is the "Toast and Retry button" of spec 9.6.
- **`ListDialog`** (MatDialog, one for New list and Rename):
  - a Name field, a `MatFormField`, required, up to 100 characters after trimming;
  - errors under the field appear after leaving the field or trying to save;
  - Save is disabled while saving;
  - Enter saves;
  - after creating, the app goes to the new list.
  - Showing a 400 error twice (toast and field) is solved in F3. In F2 the client check matches the server check, so a 400 from this dialog will not happen in practice.
- **`ConfirmDialog`**: a title, a text, Cancel and Delete buttons; returns `true` or `false`. For a list in F2 the text is `Delete "Work"?`; F3 adds the task count.
  - After the current list is deleted, the app goes to `/`. `TaskListPage` does this itself: the list disappeared from the store after it had been shown, so it navigates without a message.
- **`HomePage`** (`/`):
  - when the lists are loaded and not empty, goes to the first one with `replaceUrl`;
  - with no lists, an `EmptyState` "No lists yet" with a "Create list" button that opens `ListDialog`. The "Create sample data" button appears in F3.
- **`TaskListPage`** (`/lists/:listId`, a stub in F2):
  - an `h1` heading with the list name from `ListsStore`;
  - an `EmptyState` "No tasks yet"; the "New task" button comes in F3;
  - if there is no list with this id after loading, a "List not found" toast and a redirect to `/` (spec 9.1);
  - deleting the current list from the sidebar does not cause this toast: the check runs only when `listId` changes.

### 4.5. Look

`--mat-sys-*` tokens, spacing in `rem`, BEM. List items, buttons and links have visible hover and `:focus-visible`. The full responsiveness check is F6.

---

## 5. WebSocket

No changes.

---

## 6. Tests

**Backend** (the `test-writer` agent; `createTestApp()` and `createSession()` from F1), file `test/lists.e2e-spec.ts`:

- **Creation.** The list part of the required test of spec 10.1: `POST /api/lists` gives 201 and `{ id, name }` with trimmed whitespace, and `GET /api/lists` returns it; the order is the creation order.
- **Rename and delete:**
  - `PATCH` gives 200, and the new name is visible in `GET`;
  - `DELETE` gives 204, the list is gone from `GET`, a second `DELETE` gives 404.
- **Validation, 400 `VALIDATION_ERROR` with `details`:** an empty name, a name of spaces only, longer than 100 characters, no `name`, an extra field, `id` = `abc`, `0` and `99999999999`.
- **Without a session** all four endpoints answer 401.
- **Another user's data** (spec 10.1), users A and B:
  - B gets 404 on `PATCH` and `DELETE` of A's list;
  - B's `GET` has none of A's lists;
  - after B's attempts A's list has not changed.
- **Cascade from the user:** after the user is deleted through Prisma, their lists are gone.

**Frontend** (the `frontend-test-writer` agent):

- `ListsStore`: loading, a load error (`error` and `loaded`), `create`, `rename`, `remove` and `reset`;
- `ListDialog`: required field, the 100-character limit, whitespace trimming, Save disabled while saving;
- `HomePage`: going to the first list; the empty state when there are no lists;
- `ListsSidebar`: Delete asks for confirmation and deletes only after "Delete";
- `TaskListPage`: an unknown `listId` gives a toast and a redirect to `/`; deleting the shown list redirects to `/` without a toast.

---

## 7. README

- A "Deleting a list" section: deleting a list deletes its tasks (cascade, spec 4, decision 4), and the app asks for confirmation first. From F3 on the confirmation shows the task count.
- API: a table of the list endpoints, the rule for the path `id`.
- Tests: what F2 covers.

---

## 8. Changes to the spec and the architecture

The spec decisions do not change; clarifications are added:

- **spec 7.1:** the path `id` is an integer from 1 to 2147483647, otherwise 400 `VALIDATION_ERROR` with `details`.
- **spec 7.3:** a note that `taskCount` and `openTaskCount` appear in F3 together with the `Task` model; until then a list is `{ id, name }`.
- **Architecture 3.1:**
  - `TaskListPage` is created in F2 as a stub;
  - `Shell` loads and resets `ListsStore`;
  - `ConfirmDialog` and `EmptyState` live in `shared/ui/`.

---

## 9. Implementation plan steps

| Step in section 7, F2 | What it covers |
|---|---|
| Plan approved | This file |
| Backend | Sections 2 and 3, spec 7.1 and 7.3 clarifications. Checked by running: create, rename and delete a list with `curl` and test login |
| Frontend | Section 4, architecture 3.1 |
| Tests | Backend tests from section 6 (`test-writer`) |
| **Frontend tests (added)** | Frontend tests from section 6 (`frontend-test-writer`) |
| **`security-reviewer` (added)** | The skill requires a review for new endpoints: owner in every query, 404, input validation |
| **Manually (added)** | Create, rename and delete a list in the browser; the empty state; reloading the page on `/lists/:id`; the address of another user's or a missing list |
| README | Section 7 |
| Commit | Before it, `requirements-auditor` on spec 5, 7.3, 9.1, 9.2, 10.1 |
| `/fewer-permission-prompts` | Unchanged: after the commit |

Once the plan is approved, the three steps marked "(added)" go into `docs/implementation-plan.md`.

---

## 10. Fixes after `security-reviewer` (2026-12-11)

No critical, high or medium findings. The low ones were fixed:

| Finding | Fix |
|---|---|
| L1: `ParseIdPipe` already received a number: the global `ValidationPipe` with `transform: true` did `+value`, so `1e3`, `0x10`, `+1`, ` 1` passed | `ApiValidationPipe` in `common/validation.ts` does not convert path parameters to numbers. `ParseIdPipe` checks the string: decimal digits only, no sign, no leading zeros. Spec 7.1 clarified, tests for these forms |
| L2: `create`, `rename`, `remove` in `ListsStore` did not check the generation number | All changes go through `updateLists()` with a generation check; test "late create response after reset" |
| L3: after a 401 an open dialog stayed on top of `/login` | `Shell` calls `MatDialog.closeAll()` when destroyed; test in `shell.spec.ts` |
| L4 (for F3): a route parameter must not be put into an API URL | Recorded in architecture 3.2: the URL is built only from the numeric `id` |
| L5: gaps in tests | e2e: `userId` and `id` in the body → 400; a foreign `Origin` on `POST`/`PATCH`/`DELETE` → 403; `id` formats. Frontend: `Shell` resets the store and closes dialogs |
| I1: `userId: undefined` in a Prisma `where` silently drops out | `@CurrentUser()` throws 401 if the request has no user |

Not fixed: L6, invisible characters in the name and no limit on the number of lists. A user sees only their own names, the app is local, and a limit would need a new rule in spec 7.3. I2 (ids auto-incremented across users) follows from spec 5.
