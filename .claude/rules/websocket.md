---
paths:
  - "backend/src/notifications/**"
  - "frontend/src/app/core/notifications*"
  - "frontend/src/app/features/notifications/**"
  - "shared/**"
---

# WebSocket rules (notifications)

The protocol is docs/spec.md, section 8; the gateway design is
docs/plans/00-architecture.md, 2.5. Any change to messages updates the
spec, the types in `shared/` and the README WebSocket section together.

## Connection
- Path `/ws`, plain WebSocket through Nest `WsAdapter`. Messages both ways
  are `{ event, data }`.
- On connect check `Origin` against `FRONTEND_URL`, then the
  `todo_session` cookie (via `SessionService`) and that the user exists.
  Any failure closes the socket with code 4401.
- The client reconnects with 1, 2, 4 … 30 s delays and goes to `/login`
  on 4401.

## Notification set
- Only tasks not in `DONE`. With `D = Clock.today()`: `overdue` is
  `dueDate < D`, `due_soon` is `D ≤ dueDate ≤ D + 3`.
- Id: `<type>:<taskId>:<dueDate>`. A changed due date is a new
  notification.
- The server always sends the full current set, never a diff.
- Send on connect (`reason: "connect"`, even empty), on the interval only
  if the set of ids changed for this connection, after `subscribe` and
  after `ack`. Task changes do not push anything by themselves.

## Client messages
- `subscribe` saves the settings and applies them to all open
  connections of the user: restart their timers, send `subscribed` and
  the set.
- `ack` keeps only ids from the user's current set; other ids are
  ignored silently.
- Invalid messages get an `error` event; the connection stays open.

## Timers
- One timer per connection, stopped on disconnect. The tick is its own
  method so tests can call it directly or drive it with fake timers.
