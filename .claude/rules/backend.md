---
paths:
  - "backend/**"
---

# Backend rules (NestJS 12, Prisma 7)

## Data access
- Every service method for lists, tasks and acks takes `userId` as its
  first argument and puts it in every Prisma `where`. Never take an owner
  id from the request body or route params.
- A missing or another user's resource is `NotFoundException` (404),
  never 403. Check list ownership with `ListsService.findOwned(userId,
  listId)` instead of repeating the query.
- Inject `PrismaService`; never create a `PrismaClient` yourself.
- Dates are `YYYY-MM-DD` strings. "Today" comes from `Clock.today()`;
  date math uses the helpers in src/clock/dates.ts.

## Controllers and DTOs
- Body and query parameters are DTO classes with class-validator
  decorators (`@Type(() => Number)` for numbers in query strings). No
  manual validation in controllers.
- `status`, `priority` and `due` are strings checked with `@IsIn(...)`.
  The value arrays are declared with
  `satisfies readonly TaskStatus[]` (and so on) against the types from
  `@vk-todo/shared`, so the compiler keeps them in sync.
- Routes are private by default (global JWT guard). Only auth endpoints
  get `@Public()`. Read the current user with `@CurrentUser()`.
- Throw Nest HTTP exceptions; the global filter formats them. In the
  WebSocket gateway never throw: send an `error` event instead.
- Keep Swagger (`/api/docs`) accurate: `@ApiTags` on every controller,
  documented DTO fields.

## Code
- oxlint runs type-aware rules, including `no-floating-promises`: await
  or explicitly handle every promise.
- Install Prisma packages as `prisma@7` / `@prisma/client@7`; the `latest`
  tag is Prisma 8.
