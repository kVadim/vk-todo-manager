# F5 — WebSocket notifications

Plan of feature F5 from spec 13. Spec sections:

- 5: `NotificationAck`, notification settings in `User`;
- 8: WebSocket: connection, rules, when the server sends the set, messages;
- 9.2: the connection indicator and the bell in the header;
- 9.5: the notification panel, settings, toasts;
- 10.1: the required WebSocket tests, user isolation included.

Requirements: 2.5 (server → client notifications, client → server messages, scheduling rules), 3 (the notification UI is visible when connected), 4 (WebSocket authorization), 6 (notification test), 7 (README: message formats and rules). Architecture: [00-architecture.md](00-architecture.md), 2.1–2.5, 3.1–3.2, 4.

---

## 1. Scope

**In scope**

- The `NotificationAck` model and the `notifyOverdue`, `notifyDueSoon`, `notifyIntervalSec` settings in `User`, in one migration.
- The `/ws` gateway: `Origin` and cookie check (code `4401`), the notification set on connect, by the timer, after `subscribe` and `ack`; an `error` message for invalid messages.
- Types of all WebSocket messages in `shared/`.
- Frontend:
  - a connection service with reconnects after 1, 2, 4 … 30 s and a redirect to `/login` on `4401`;
  - a connection indicator in the header;
  - a bell with a counter and a panel on CDK Overlay: Overdue and Due soon groups, Mark as read, Mark all as read, going to the list, type and interval settings;
  - toasts per the rules of spec 9.5.
- Tests, README.

**Out of scope**

| What | When |
|---|---|
| Recomputing notifications right after a task changes | Not planned: `TasksModule` knows nothing about the WebSocket, and the set is updated by the timer (architecture 2.2) |
| The header and the panel on a narrow screen | F6 |

---

## 2. Database

The migration `npx prisma migrate dev --name add_notifications`:

```prisma
model User {
  // ...
  notifyOverdue     Boolean @default(true)
  notifyDueSoon     Boolean @default(true)
  notifyIntervalSec Int     @default(60)

  notificationAcks NotificationAck[]
}

model Task {
  // ...
  notificationAcks NotificationAck[]
}

model NotificationAck {
  id      Int    @id @default(autoincrement())
  userId  Int
  user    User   @relation(fields: [userId], references: [id], onDelete: Cascade)
  taskId  Int
  task    Task   @relation(fields: [taskId], references: [id], onDelete: Cascade)
  // overdue or due_soon
  type    String
  // The task's due date when it was read: a new due date is a new notification.
  dueDate String

  @@unique([userId, taskId, type, dueDate])
}
```

- Existing users get the defaults from the migration.
- Deleting a task or a user deletes their acknowledgements (cascade).
- The comment in `schema.prisma` saying the settings "will be added in F5" is removed.

---

## 3. Backend

### 3.1. Files

```
src/notifications/
  notifications.module.ts      imports AuthModule (SessionService), UsersModule
  notifications.service.ts     findForUser(userId), ack(userId, ids)
  notification-rules.ts        toNotifications(tasks, today, types) — the 8.2 rules, a pure function
  notifications.gateway.ts     /ws connections, timers, subscribe and ack
  ws-messages.ts               parsing and validating client messages (class-validator DTOs)
  session-cookie.ts            the todo_session value from the Cookie header of the upgrade request
src/users/users.service.ts     + updateNotificationSettings(userId, settings)
```

### 3.2. Rules (spec 8.2)

- Query: the user's tasks (`where: { userId }`), not `DONE`, due no later than `D + 3`, together with the list name. `D` is `Clock.today()`.
- Type: `dueDate < D` is `overdue`, otherwise `due_soon` (`D ≤ dueDate ≤ D + 3`). Tasks without a due date are not included.
- Only enabled types and notifications without a `NotificationAck` record remain.
- The id is `<type>:<taskId>:<dueDate>`. The order in the set is by due date, then by `taskId`.

### 3.3. Gateway

`@WebSocketGateway({ path: '/ws' })` on `WsAdapter`, which is already set up in `configureApp()`. The global `/api` prefix does not apply to it.

- **Connect** (`handleConnection(client, request)`):
  1. the request `Origin` must equal the origin of `FRONTEND_URL`, otherwise `close(4401)`;
  2. the `todo_session` cookie from the `Cookie` header is checked by `SessionService.authenticate()`, the same check as in the HTTP guard; no user means `close(4401)`. `cookie-parser` does not run on the upgrade request, so `session-cookie.ts` parses the cookie;
  3. the connection is registered in the map "`userId` → connections", the server sends `subscribed` with the current settings, then `notifications` with `reason: "connect"` (even if empty), and starts the timer.
- **Client messages are handled by hand**, without `@SubscribeMessage`: the `message` handler is attached to the socket only after the connection check succeeds.
  - This way the global `JwtAuthGuard` and `ApiExceptionFilter`, built for HTTP, do not apply to the WebSocket and do not change. The architecture 2.5 note about a guard for `ws` is dropped.
  - A message cannot be handled before the check: there is no handler yet.
  - Broken JSON, an unknown `event`, invalid `data` and a message nested too deep give `error` with `code: "INVALID_MESSAGE"`, and the connection stays open.
  - Each handler catches its own errors, async ones included: an exception in a socket handler would crash the process. An unexpected error goes to the log and an `error` with a generic text.
  - The server `maxPayload` is 16 KB (the `ws` default is 100 MB). Check during implementation that `WsAdapter` passes the option to `WebSocketServer`.
    - Actual (2026-12-13): `WsAdapter` from `@nestjs/platform-ws` 12.6 passes the gateway options to `WebSocketServer` and sets a 1 MB limit itself; ours is 16 KB, and a larger message closes the connection with code `1009` (checked by running). The tick of all connections is the public `tickAll()`.
- **`subscribe`** `{ types, intervalSec }`: `types` is a subset of `overdue`, `due_soon` without repeats, `intervalSec` is 30, 60 or 300. The settings are saved in `User`; in every connection of the user the timer restarts, and `subscribed` and the set with `reason: "subscribe"` are sent.
- **`ack`** `{ ids }`: an array of strings, at most 1000. Only ids of the user's current set are kept from `ids`; the `NotificationAck` record is built from the found notification, not from the client's string. Then the set with `reason: "ack"` goes to **every** connection of the user, so the counter updates in other tabs too.
- **Timer:** each connection has its own `setInterval(notifyIntervalSec)`. A tick recomputes the set and sends it with `reason: "interval"` only if the set of ids changed since the last send to that connection. The tick is a separate method (spec 10.3).
- **Disconnect:** the timer stops, the connection is removed from the map.

### 3.4. Dependencies

- `ws` and `@types/ws` go to the backend `devDependencies`: the tests connect with a `ws` client, and the gateway takes the socket type from `@types/ws`. `ws` itself is already installed as a dependency of `@nestjs/platform-ws`. Installing with `npm install -D ws@8 @types/ws -w backend` needs your confirmation.
- No new environment variables.

---

## 4. `shared/`

```ts
export type NotificationType = 'overdue' | 'due_soon';
export type NotificationInterval = 30 | 60 | 300;
export type NotificationsReason = 'connect' | 'interval' | 'subscribe' | 'ack';

export interface NotificationItem {
  id: string;
  type: NotificationType;
  taskId: number;
  taskTitle: string;
  listId: number;
  listName: string;
  dueDate: string;
}

export interface NotificationSettings {
  types: NotificationType[];
  intervalSec: NotificationInterval;
}

export type ServerMessage =
  | { event: 'notifications'; data: { reason: NotificationsReason; items: NotificationItem[] } }
  | { event: 'subscribed'; data: NotificationSettings }
  | { event: 'error'; data: { code: 'INVALID_MESSAGE' | 'INTERNAL_ERROR'; message: string } };

export type ClientMessage =
  | { event: 'subscribe'; data: NotificationSettings }
  | { event: 'ack'; data: { ids: string[] } };
```

---

## 5. Frontend

### 5.1. Files

```
core/notifications-socket.ts       NotificationsSocket — connection, reconnects, signals
features/notifications/
  notification-text.ts             the "2 overdue, 3 due soon" summary, labels
  notification-toasts.ts           NotificationToasts — the 9.5 toast rules, MatSnackBar queue
  notification-bell/               button with MatBadge, panel on CdkConnectedOverlay
  notification-panel/              groups, Mark as read, Mark all as read, settings
layout/connection-status/          ConnectionStatus — Live / Reconnecting…
layout/shell/                      header: indicator and bell before the user menu;
                                   connects when created, disconnects when destroyed
```

There is no separate `AppHeader` component: the three-item header stays in `Shell` (architecture 3.1 is updated).

### 5.2. `NotificationsSocket`

- Signals: `status` (`connecting` | `live` | `reconnecting`), `notifications` (the current set), `settings` (from `subscribed`, `null` before it). Sets with their `reason` for toasts go through an `Observable` or a callback, so `NotificationToasts` sees every set, even an identical one.
- `Shell` calls `connect()` when created and `disconnect()` when destroyed (sign-out, 401, `4401`). The URL is `ws(s)://<host>/ws` of the current page: in development the dev server proxies it.
- On a drop, reconnect after 1, 2, 4 … 30 s; after a successful connection the delay resets. After `disconnect()` there is no reconnect.
- A close with code `4401` calls `AuthService.clear()` and goes to `/login`, like a 401 in the interceptor.
- `subscribe(settings)` and `ack(ids)` send messages only while the connection is open. The panel waits for a new set from the server and does not change the list itself.

### 5.3. Connection indicator (spec 9.2)

Text and an icon, not only color: `live` is "Live", `reconnecting` is "Reconnecting…", before the first connection "Connecting…". Updates are announced to screen readers through `aria-live="polite"`.

### 5.4. Bell and panel (spec 9.5)

- An icon button with `aria-label` and a `MatBadge` with the number of notifications; at zero the badge is hidden.
- The panel is a `CdkConnectedOverlay` under the button. It closes on an outside click, `Escape` and going to a list. Inside, `role="dialog"` and focus moved into the panel.
- **Top:** a heading and "Mark all as read" (`ack` with all ids of the set).
- **Overdue and Due soon groups:** the task title is a link to `/lists/:listId`, then the list name, the due date (`formatDueDate`) and a "Mark as read" button.
- **Empty:** "You're all caught up" (spec 9.6).
- **Bottom, settings:** a `MatSlideToggle` for Overdue and Due soon, a `MatSelect` for the interval (30 s, 1 min, 5 min). A change sends `subscribe` with the full set of settings. Without a connection the settings are disabled.

### 5.5. Toasts (spec 9.5)

- `NotificationToasts` remembers the ids it has already shown, until sign-out.
- **First set after sign-in:** one summary toast if there are notifications: "2 overdue, 3 due soon". All its ids count as shown.
- **Later sets, including after a reconnect:** a toast for each notification with a new id: "Overdue: Pay rent", "Due soon: Buy gift, Dec 14". At most three in a row; the remaining new ones go into one summary.
- Queue: the next toast opens after the previous one closes. Duration 5 s, like the other toasts.

---

## 6. Tests

**Backend** (the `test-writer` agent, `test/notifications.e2e-spec.ts`): the app listens on a random port, a `ws` client with a session cookie and `Origin` = `FRONTEND_URL`, `Clock` replaced with a value the test can change.

- **Required (spec 10.1):**
  - on connect `overdue` and `due_soon` arrive; `DONE` tasks, tasks without a due date and tasks due later than `D + 3` do not, `D + 3` does;
  - the periodic check on fake timers (only `setInterval`/`clearInterval`; the sockets are real) sends a new notification; without changes nothing is sent again;
  - `subscribe` turns off the chosen type, and the settings are saved and apply on the next connection;
  - after `ack` the notification does not arrive, also after a reconnect;
  - without a cookie, with an invalid cookie and with a foreign `Origin` the connection closes with code `4401`;
  - isolation: A's notifications do not reach B's connection, and an `ack` from B with the id of A's notification changes nothing.
- `subscribed` on connect; a `subscribe` in a second tab of the same user reaches both; the set after `ack` goes to every connection of the user.
- A new due date is a new notification, even if the old one was read.
- `error` on broken JSON, an unknown event, invalid `types`, `intervalSec`, `ids` and a message nested too deep; the connection works afterwards.
- Unit test of `toNotifications()`: boundaries `D - 1`, `D`, `D + 3`, `D + 4`, `DONE`, no due date, disabled types.

**Frontend** (the `frontend-test-writer` agent)

- `NotificationsSocket` with a replaced `WebSocket`: statuses, delays of 1, 2, 4 … 30 s on fake timers and the reset after connecting, `4401` → `/login`, no reconnect after `disconnect()`, sending `subscribe` and `ack`.
- `NotificationToasts`: a summary for the first set, toasts for new ids, at most three plus a summary, no repeats of shown ones, a reconnect gives no second summary, the queue.
- Panel: groups, the empty state, Mark as read and Mark all as read send `ack`, the settings send `subscribe` and are disabled without a connection.
- Bell (the counter is hidden at zero, the panel opens and closes) and indicator (three labels).

---

## 7. README

- A "WebSocket notifications" section instead of the placeholder:
  - the URL and authorization (cookie, `Origin`, code `4401`);
  - the formats of all messages in both directions with examples;
  - the `overdue` and `due_soon` rules, the notification id, when the server sends the set, the 60 s default interval and the choice of 30 s / 1 min / 5 min;
  - client reconnects.
- "Time zone": "today" for notifications is also computed in the server's time zone.
- Tests: what F5 covers.

---

## 8. Changes to the spec and the architecture

- **spec 8.3 and 8.4:** `subscribed` arrives not only after `subscribe` but also as the first message after connecting, so the panel learns the current settings. The set after `ack` goes to every connection of the user.
- **spec 8.4 and 8.5:** `error` with `INVALID_MESSAGE` both for broken JSON and for an unknown event. For an unexpected server error, `INTERNAL_ERROR`. Limits: a message size of 16 KB, at most 1000 ids in `ack`.
- **spec 8.2:** the order in the set is by due date, then by task id.
- **spec 9.2:** before the first connection the indicator shows "Connecting…".
- **spec 9.5:** the summary toast is only for the first set after sign-in; after a reconnect there are toasts for new ids, as for other sets.
- **Architecture:**
  - 2.5: messages are handled without `@SubscribeMessage`, the global guard does not change;
  - 3.1: no `AppHeader`, the files of section 5.1;
  - 4: the types of section 4.

---

## 9. Implementation plan steps

| Step in section 7, F5 | What it covers |
|---|---|
| Plan discussed and approved | This file |
| Backend: `NotificationAck` model, settings in `User`, migration | Section 2 |
| Backend: gateway `/ws` … | Section 3. Done together with the next step: the gateway cannot be written without the message types. Checked by running against a temporary database with a `ws` client |
| `shared/`: WebSocket message types | Section 4, together with the previous one, checked together |
| Frontend | Section 5 |
| WebSocket tests from spec 10.1 | Section 6, backend |
| **Frontend tests (added)** | Section 6, frontend |
| `security-reviewer` | Gateway, `Origin` and cookie check, messages, isolation |
| Manually | The summary toast on sign-in; a new notification after a due date change; a read notification does not come back after a page reload; settings; the indicator when the backend stops and starts |
| README | Section 7 |
| Commit | Before it, `requirements-auditor` on spec 5, 8, 9.2, 9.5, 9.6, 10.1 |

Once the plan is approved, the "Frontend tests" step goes into `docs/implementation-plan.md` marked "(added)".

---

## 10. Fixes after `security-reviewer` (2026-12-13)

No critical or high findings: the cookie and `Origin` checks, user isolation and error handling are done right. The medium ones were fixed:

| Finding | Fix |
|---|---|
| M1: client messages were handled in parallel and without a limit; each runs SQLite queries on the main thread, a stream of `subscribe` from one tab slowed the server down for everyone, and replies could arrive out of order | A message queue per connection (together with the first messages after connecting); more than 10 queued closes with `1008`. Tests: a stream of messages closes the connection, replies arrive in order |
| M2: there was no limit on connections per user, and the send buffer of "silent" sockets grew without bound | At most 10 connections per user (an extra one gets `1008`); more than 1 MB in the send buffer calls `terminate()`. Test: the 11th connection is closed, another user can connect, and closing a tab frees a slot. The buffer drop is not covered by a test: a `ws` client always reads |

The limits are recorded in spec 8.1.

Not fixed by decision: L1 (a connection does not recheck the session after connecting, including after the JWT expires), L3 (the frontend resets the reconnect delay on open, not after `subscribed`), L5 (no ping check of live clients), I1–I4. L2 and L4 were fixed later, per the `requirements-auditor` findings (section 11).

## 11. Fixes after `requirements-auditor` (2026-12-13)

| Finding | Fix |
|---|---|
| spec 6 and the F1 plan promised `notificationSettings` in `GET /api/auth/me` in F5; the field was not added | The field is not added: the settings arrive only as a `subscribed` message after connecting and change only over the WebSocket. Fixed spec 6, the "Actual" note in the F1 plan, the comment in `shared/` |
| The WebSocket tests had a real 300 ms pause to check "nothing arrived" | The timer tick goes through the connection queue; the check is a probe invalid message whose `error` reply must arrive next. No pauses in tests; verified that an extra set is caught |
| spec 8.4 promises that client values do not end up in an error text, but for an extra field in `data` the text contained its name (L2) | A constant text `data has unknown fields`, test |
| 1000 ids in `ack` did not fit into 16 KB (L4) | A limit of 400 ids; the frontend sends `ack` in batches of 400, test. spec 8.5 and README updated |
| A send error in one tab on `subscribe` or `ack` skipped the others | The error is caught for each tab separately |
