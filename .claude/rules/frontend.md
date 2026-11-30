---
paths:
  - "frontend/**"
---

# Frontend rules (Angular 22, Angular Material 22)

The global `~/.claude/CLAUDE.md` Angular rules target Angular 18 and do
not apply here. These are their Angular 22 version for this project.

## Components and state
- Standalone components; no NgModules. Generate with
  `npx ng generate component <path>` (files `name.ts`, class `Name`,
  no `.component` suffix).
- `inject()` instead of constructor injection.
- `input()`, `output()`, `model()` instead of decorators.
- State in `signal()`, `computed()`, `effect()`. Bridge RxJS with
  `toSignal()` / `toObservable()`; do not mix both in one component
  without a reason.
- The app is zoneless: values the template reads must be signals,
  including form values via `toSignal()`.
- Members used in the template are public; `private` only for the rest.
- Explicit types on public members; no `any`.
- Member order: inputs/outputs → injected services → template constants →
  writable state → derived state → constructor and lifecycle hooks →
  public methods → private methods.
- No base classes or wrapper services for hypothetical reuse.

## Routing and HTTP
- `App` holds only the router outlet. Screens after sign-in are child
  routes of the `Shell` layout; `/login` is outside it.
- Every route except `/login` uses the auth guard. When navigation
  changes, check the guards and the empty-path redirect too.
- Server errors arrive in the spec 7.2 format; check them with
  `isApiError()` (core/api-error.ts).
- Dates go to the API as `YYYY-MM-DD` built from local date parts, never
  via `toISOString()` (it shifts the day in UTC+ zones).

## Angular Material
- Use Angular Material components for UI (spec 9 names them: MatSidenav,
  MatDialog, MatSelect, MatDatepicker with `provideNativeDateAdapter()`,
  MatChip, MatSnackBar, MatBadge, MatSlideToggle, MatProgressBar). No
  other UI library.
- Import standalone Material classes (`MatIcon`, `MatButton`, …), not
  their NgModules.
- Icons: `<mat-icon>` with Material Icons ligature names. `mat-icon` is
  `aria-hidden` by default; icon-only buttons need `aria-label`.
- Customize components with `mat.<component>-overrides()` in the
  component stylesheet. Never style internal `.mat-mdc-*` classes and
  never use `::ng-deep`.
- Light theme only; no dark mode.

## Templates
- `@if`, `@for` with `track` by id, `@switch`.
- Long bindings and conditions: one attribute per line.
- Semantic elements (`header`, `nav`, `main`, `button`); `aria-label`
  only for icon-only buttons.

## Styles
- BEM; add a class only to elements that carry styles.
- `rem` for padding, margin, gap and font-size; `px` for borders and
  fixed sizes.
- Colors, typography, radii and elevation from `--mat-sys-*` tokens; no
  hard-coded colors.
- Every interactive element has visible hover and `:focus-visible` states.

## Formatting
- Lines up to 80 characters; Prettier formats the code.
- Long imports, providers, routes and objects: one item per line.
- Prefer ternaries for simple conditional values.
- Comments only for genuinely confusing logic, except the temporary
  review comments required by CLAUDE.md (Workflow) until submission.
