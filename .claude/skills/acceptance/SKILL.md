---
name: acceptance
description: Audit the project against the deliverables and the acceptance checklist of docs/requirements.md with the requirements-auditor agent
argument-hint: "[extra sections of docs/requirements.md or docs/spec.md]"
context: fork
agent: requirements-auditor
---

Audit sections "7) Deliverables" and "8) Acceptance checklist" of
docs/requirements.md, plus the sections $ARGUMENTS if given.

This audit is read-only. Items that can only be confirmed by running
commands or the app (for example "Tests pass locally" or a real Google
sign-in) are reported as PARTIAL with the note "confirm with /check" or
"confirm manually", together with the code and tests that support them.
