---
name: check
description: Run all project checks (lint, typecheck, tests, build) from the repository root and summarize the result without fixing anything
allowed-tools: Bash(npm run *)
---

Run from the repository root, in this order. Run every check even if an
earlier one fails:

1. `npm run lint`
2. `npm run typecheck`
3. `npm run test`
4. `npm run build`

Do not fix anything.

Report a table:

| Check | Result | First error (file:line and message) |

Then one line with the overall result: all passed, or which checks
failed.
