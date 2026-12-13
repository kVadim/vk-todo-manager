# F4 — search and filters

Plan of feature F4 from spec 13. Spec sections:

- 7.3: `GET /api/tasks` and the parameters of `GET /api/lists/:listId/tasks`;
- 7.4: search, filters (sorting was done in F3);
- 9.1: the `/tasks` route, filters in query parameters;
- 9.2: the "All tasks" item in the sidebar;
- 9.3: the list name in the task row and a list select in the dialog in "All tasks";
- 9.4: a debounced search field, filters, "Reset filters";
- 9.6: the "No tasks match" state;
- 10.1 and 10.2: tests: isolation of `GET /api/tasks`, `due` boundaries, Cyrillic search.

Requirements: 2.4 (search and filters), 3 (search and filters from the list page, empty search state), 6 (authorization test), 8 (search and filters in acceptance). Architecture: [00-architecture.md](00-architecture.md), 2.1, 3.1–3.2.

---

## 1. Scope

**In scope**

- The `search`, `status`, `priority`, `due` parameters of `GET /api/lists/:listId/tasks`, a query parameter DTO.
- `GET /api/tasks`: tasks of all of the user's lists with the same parameters and sorting.
- Frontend:
  - the `TaskFilters` search and filter panel;
  - filters in the query parameters `q`, `status`, `priority`, `due`;
  - "Reset filters" and the "No tasks match" state;
  - "All tasks": the `/tasks` route, an item in the sidebar, the list name in the task row, a list select in the New task dialog.
- Tests, README.

**Out of scope**

| What | When |
|---|---|
| Notifications, going from a notification to its list | F5 |
| Task rows as cards and the sidebar on a narrow screen | F6 |

The database does not change: `searchText` and the (`userId`, `dueDate`) index exist since F3.

---

## 2. Backend

### 2.1. Files

```
src/tasks/
  dto/task-query.dto.ts   search, status, priority, due — all optional
  task-values.ts          + DUE_FILTERS (satisfies readonly DueFilter[])
  task-filter.ts          taskWhere() — the Prisma condition; searchMatcher() — substring in code
  tasks.service.ts        find(userId, query, listId?); findInList checks the owner
  tasks.controller.ts     + GET /api/tasks; @Query() on both list queries
shared/src/index.ts       DueFilter, TaskQuery
```

### 2.2. Endpoints

| Method | Path | Parameters | Response |
|---|---|---|---|
| GET | `/api/lists/:listId/tasks` | `search`, `status`, `priority`, `due` | 200: the list's tasks; another user's list gives 404 |
| GET | `/api/tasks` | `search`, `status`, `priority`, `due` | 200: tasks of all of the user's lists |

The response holds the same task objects as in F3, in the order of spec 7.4. An empty result is `[]`.

### 2.3. Parameter validation

- **`search`**: a string; whitespace trimmed, then up to 200 characters (`@MaxTextLength`, like the task fields). An empty string after trimming adds no condition.
- **`status`**, **`priority`**: `@IsIn` over `TASK_STATUSES` and `TASK_PRIORITIES`.
- **`due`**: `@IsIn(DUE_FILTERS)`: `overdue`, `today`, `week`, `all`.
- An invalid value, an empty value (`?status=`), a repeated parameter (`?status=TODO&status=DONE` arrives as an array) and an unknown parameter give 400 `VALIDATION_ERROR` with `details`, through the global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`). This closes finding I3 of the F3 review.

### 2.4. Query condition

All conditions are combined with `AND`, so `status` and the `overdue` condition do not overwrite each other. `D` is `Clock.today()`.

| Parameter | Prisma condition |
|---|---|
| always | `userId`; for a list query also `listId` after `findOwned()` |
| `search` | ~~`searchText: { contains: search.toLowerCase() }`~~ — in code, see below |
| `status`, `priority` | equality |
| `due=overdue` | `dueDate < D` and `status ≠ DONE` |
| `due=today` | `dueDate = D` |
| `due=week` | `D ≤ dueDate ≤ addDays(D, 6)` |
| `due=all` or absent | no condition, tasks without a due date included |

- `dueDate < D` in SQL does not select tasks without a due date (`NULL`), so no separate condition is needed.
- Sorting is `compareTasks()` from F3, in code.
- **Check during implementation:** whether Prisma escapes `%` and `_` in `contains` for SQLite. If not, the substring is matched in code with `searchText.includes()` after selecting with the other conditions. Test: searching `50%` does not find `500`.
  - Actual (2026-12-12): it does not escape: `50%` found `Version 500`. The substring is matched in code (`searchMatcher()`); `taskWhere()` has no search.

---

## 3. `shared/`

```ts
export type DueFilter = 'overdue' | 'today' | 'week' | 'all';

export interface TaskQuery {
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  due?: DueFilter;
}
```

---

## 4. Frontend

### 4.1. Files

```
app.routes.ts                     + /tasks → TaskListPage
features/tasks/
  tasks-api.ts                    tasksUrl(listId?) — /api/lists/:id/tasks or /api/tasks
  task-query.ts                   parsing the address query parameters into TaskQuery and back
  task-options.ts                 + DUE_OPTIONS (Overdue, Today, Next 7 days, All)
  task-filters/                   TaskFilters — search field and three MatSelects, Reset filters
  task-list-page/                 "All tasks" mode, filters, "No tasks match"
  task-item/                      + listName — the list name in "All tasks"
  task-dialog/                    + a list select when no listId is passed
layout/lists-sidebar/             + the "All tasks" item above the lists
```

### 4.2. Filters in the address (spec 9.1)

- The source of state is the query parameters `q`, `status`, `priority`, `due`. `TaskListPage` gets them through inputs (`withComponentInputBinding` is already on) and builds a `TaskQuery`:
  - values outside the allowed set are ignored as if the parameter were absent: otherwise a link with `?status=FOO` would give a toast with a 400 error;
  - `q` is trimmed and cut to 200 characters;
  - `due=all` equals no parameter.
- Changing a filter is a `router.navigate` to the same path with new query parameters and `replaceUrl: true`: "Back" leaves the page instead of stepping through filters. Empty values are not written to the address.
- `httpResource` gets `{ url, params }`: on a filter change the tasks are loaded again. The `q` parameter is sent to the server as `search`.
- The sidebar links have no query parameters: going to another list or to "All tasks" resets the filters.

### 4.3. `TaskFilters` (spec 9.4)

- Input: the current `TaskQuery`; output: a new `TaskQuery`. It does not touch the address itself.
- **Search:** `<input matInput type="search" maxlength="200">` with an icon. A 300 ms timer restarts on every keystroke; the value is sent when typing stops. When the query changes from outside (Reset filters), the field shows the new value.
- **Status, Priority, Due**: `MatSelect` with "All …" items (value `null`). A selection is sent right away.
  - Actual (2026-12-12): the value of the "All" item is the string `'all'`, not `null`: `MatSelect` treats an item with `null` as a reset and shows an empty field instead of "All". The item label is "All".
- **Reset filters** is visible if a search or at least one filter is set. It resets everything, the search included.
- Layout: a wrapping row (`flex-wrap`); cards on a narrow screen are F6.

### 4.4. `TaskListPage`

- `listId` becomes an optional input: without it the page is in "All tasks" mode.
- **Heading:** the list name or "All tasks". `TaskFilters` below it.
- **Empty states (spec 9.6):**
  - no tasks and no filters: "No tasks yet" and "New task", as in F3;
  - no tasks, but a search or filter is set: "No tasks match" and "Reset filters".
- **"All tasks":**
  - the `/api/tasks` request is sent right away, without waiting for the list in the store;
  - each row shows the list name from `ListsStore` by `listId`;
  - New task opens the dialog without a `listId`; if there are no lists, the button is disabled and the empty state suggests creating a list first;
  - the "List not found" and 404 logic from F3 applies only in list mode.
- After changes, as in F3: reload the tasks and `ListsStore.refresh()`. A task that no longer matches the filter (for example, it became `DONE` under the `TODO` filter) disappears after the reload.

### 4.5. `TaskItem` and `TaskDialog` (spec 9.3)

- **`TaskItem`:** a `listName` input (`null` by default); when set, the row shows a folder icon and the list name.
- **`TaskDialog`:** `listId` in the data becomes optional.
  - Creating without a `listId` shows a List field (`MatSelect` over the lists from `ListsStore`), required, with no default choice; error "Choose a list".
  - Editing has no List field: moving a task is not supported (spec 7.3).

### 4.6. Sidebar (spec 9.2)

- Above the Lists heading, an "All tasks" link to `/tasks` with an icon, `routerLinkActive` and `ariaCurrentWhenActive`, like the lists.
- The `/tasks` route is a child of `Shell`, so the same `authGuard` protects it. The redirect from `/` does not change: to the first list.

---

## 5. WebSocket

No changes.

---

## 6. Tests

**Backend** (the `test-writer` agent, `test/task-filters.e2e-spec.ts`; `Clock` replaced with a value the test can change)

- **`due` boundaries (spec 10.2)** on tasks due `D-1`, `D`, `D+6`, `D+7`, without a due date, and a `DONE` task due `D-1`:
  - `overdue`: only `D-1` that is not `DONE`;
  - `today`: `D`, `DONE` included;
  - `week`: from `D` to `D+6` inclusive; not `D+7` or `D-1`;
  - `all` and no parameter: all of them, including the one without a due date.
- A week across a month and year boundary (`D = 2026-12-28` → `2027-01-03`).
- **Search (spec 10.2):** case-insensitive Cyrillic (a lowercase word and an uppercase word both find a mixed-case title), search in the description, a substring, whitespace at the edges, `%` and `_` as plain characters, no matches gives `[]`.
- `status`, `priority` and all parameters combined with "AND".
- **Parameter validation:** invalid `status`, `priority`, `due`; `search` longer than 200; an empty value; a repeated parameter; an unknown parameter: 400 with `details`.
- **`GET /api/tasks`:** tasks from all of the user's lists in the order of spec 7.4, the same filters, 401 without a session.
- **Isolation (spec 10.1):** B's `GET /api/tasks` has none of A's tasks, also with filters and a search by the title of A's task; filters on `GET` of another user's list still give 404.

**Frontend** (the `frontend-test-writer` agent)

- `task-query.ts`: parsing the address: invalid values are ignored, `q` is trimmed, `due=all` equals absence; the reverse conversion has no empty values.
- `TaskFilters` (fake timers): the search is sent 300 ms after the last keystroke and not earlier; a filter selection is sent right away; Reset filters is visible only with a filter set and resets everything.
- `TaskListPage`: request parameters from the address; "All tasks" mode requests `/api/tasks`; a filter change navigates with `replaceUrl`; "No tasks match" with Reset filters and "No tasks yet" with the real template (F3 auditor finding).
- `TaskItem`: the list name is shown only in "All tasks".
- `TaskDialog`: in "All tasks" the list is required and the task is created in the chosen list; editing has no List field.
- `ListsSidebar`: the "All tasks" link.

---

## 7. README

- API: the `search`, `status`, `priority`, `due` parameters and their rules (a table of due categories, "AND", 400 on invalid and unknown parameters); a `GET /api/tasks` row in the table; the "coming with F4" note is removed.
- No UI description is needed: the README describes the API and how to run the app.
- Tests: what F4 covers.

---

## 8. Changes to the spec and the architecture

The spec decisions do not change; clarifications are added:

- **spec 7.4:**
  - `search` is trimmed at the edges, an empty one adds no condition; `%` and `_` are matched as plain characters;
  - an invalid, empty or repeated parameter value and an unknown parameter give 400 `VALIDATION_ERROR` with `details`.
- **spec 9.1:** invalid filter values in the address are ignored; a filter change replaces the history entry; going to another list resets the filters.
- **spec 9.4:** "Reset filters" is visible with a search or filter set and resets the search too.
- **spec 9.6:** "All tasks" without lists: New task is disabled, the empty state suggests creating a list.
- **Architecture:**
  - 2.1 `TasksModule`: `find()` with an optional `listId`, `taskWhere()`; the I3 note on the DTO as built;
  - 3.1: `TaskFilters`, `task-query.ts`, "All tasks" in the sidebar;
  - 3.2: the address is the source of the filters.

---

## 9. Implementation plan steps

| Step in section 7, F4 | What it covers |
|---|---|
| Plan approved | This file |
| Backend: the `search`, `status`, `priority`, `due` parameters | Sections 2 and 3. Done together with the next step: both queries go through one `find()` method. Checked by running against a temporary database |
| Backend: `GET /api/tasks` | Together with the previous one, checked together |
| Frontend: search, filters, query parameters, "Reset filters", "No tasks match" | 4.2–4.4 without "All tasks" |
| Frontend: "All tasks" | 4.4–4.6 |
| Tests: `due` boundaries, Cyrillic search | Section 6, backend. Done together with the next step: one test file |
| Test: B's `GET /api/tasks` has none of A's tasks | Together with the previous one, checked together |
| **Frontend tests (added)** | Section 6, frontend |
| **`security-reviewer` (added)** | A new endpoint and query parameters: owner, 404, input validation, injection into `LIKE` |
| **Manually (added)** | Cyrillic search, filters, reloading the page with filters, Reset filters, "All tasks", creating a task from "All tasks" |
| **README (added)** | Section 7 |
| Commit | Before it, `requirements-auditor` on spec 7.3, 7.4, 9.1–9.4, 9.6, 10.1, 10.2 |

Once the plan is approved, the new steps go into `docs/implementation-plan.md` marked "(added)".

---

## 10. Fixes after `security-reviewer` (2026-12-12)

No critical, high or medium findings; user isolation holds. The low ones were fixed:

| Finding | Fix |
|---|---|
| L1: the router also fills inputs from query parameters, so `/tasks?listId=7` opened list 7 under the "All tasks" address, and with another user's id showed a "List not found" toast. No leak: the request URL comes from the store and the server checks the owner | The page mode is the route's `data.mode` (`list` or `all`): the router applies `data` last, so a query cannot override it. In `all` mode `listId` is not read. A page test with `?listId=` in "All tasks" |
| L2: `GET /api/tasks` selects all of the user's tasks, and the search does not narrow the selection in the database; the query was lowercased for every task | `searchMatcher()` lowercases the query once. Selecting all tasks stays: there is no pagination per spec 7.4, and the backend listens on `127.0.0.1` only |

Not fixed by decision: I1 (`__proto__`, `constructor` and built-in method names in the query are silently dropped, response 200), I2 (cutting `q` to 200 characters can split an emoji, and a request from such a link fails), I3 (a search with a newline finds a match across the title and description boundary: only the user's own data), I4 (an extra `userId` check in `taskWhere()`), and the additional tests from the report except the test for L1.
