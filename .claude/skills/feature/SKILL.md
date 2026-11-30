---
name: feature
description: Run one feature (F1–F5) through the project cycle — feature plan, backend, frontend, tests, reviews, README, commit — one implementation-plan step at a time, stopping for the user's approval after each step
argument-hint: <feature id from docs/spec.md section 13, e.g. F2>
disable-model-invocation: true
---

Work on feature $ARGUMENTS from docs/spec.md, section 13.

Its steps are the `### $ARGUMENTS` subsection of docs/implementation-plan.md,
section 7. Follow CLAUDE.md (Workflow): one step at a time, in order;
after each step stop, report what was done and wait for approval; check a
step `[x]` only after approval.

1. **Read.** The feature row in docs/spec.md section 13, the spec sections
   it references, the related items of docs/requirements.md,
   docs/plans/00-architecture.md and the feature's steps in the
   implementation plan. If the first open step is manual (for example,
   creating an OAuth app), tell the user exactly what to do and wait.
2. **Feature plan.** Write docs/plans/$ARGUMENTS-<short-name>.md: scope;
   API, database and migration, UI and WebSocket changes; the tests to add,
   including the required ones from spec 10.1; README changes; which
   implementation-plan steps cover what. If the plan changes a decision,
   list the docs/spec.md changes in it. Stop and wait for approval.
3. **Implementation.** One plan step at a time: backend first, then
   frontend. Update docs/spec.md together with the code when a decision
   changes; if something contradicts the spec and the approved plan does
   not cover it, stop and ask.
4. **Tests.** Backend tests with the `test-writer` agent, frontend tests
   with the `frontend-test-writer` agent. Read what they wrote before
   reporting. Tests are required for every feature.
5. **Checks.** Before reporting a code step, `npm run lint`,
   `npm run typecheck` and `npm run test` pass. Fix failures first.
6. **Reviews.** If auth, endpoints or the WebSocket changed, run the
   `security-reviewer` agent and fix its findings (the plan has a step for
   it). Before the commit step, run the `requirements-auditor` agent on
   the feature's spec sections and report any gaps.
7. **Manual steps** ("Вручную: …") are done by the user: say exactly what
   to check, where and with which expected result, then wait.
8. **README.** Update the sections the feature affects (CLAUDE.md,
   Definition of done).
9. **Plan file.** Follow the rules at the top of
   docs/implementation-plan.md: date, "Факт:" notes for anything done
   differently, new steps marked "(добавлено)", never delete steps.
10. **Commit step.** Show `git status` and the staged files, propose a
    commit message, and commit only after the user approves.
