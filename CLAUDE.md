# Project instructions

Read `docs/SPEC.md`, `docs/IMPLEMENTATION_PLAN.md` and `docs/RULES.md` before changing code.

- Work on one stage at a time and stop when its exit test passes.
- For new behaviour, write the types and a failing test first.
- Follow the layer table in `docs/RULES.md`. Do not weaken lint or compiler settings to get a pass.
- If the code and the spec disagree, or a rule blocks the task, say so and ask.
- Run `npx tsc -b`, `npx eslint .` and `npx vitest run` before calling work done.

## Workflow
- Implement only the current file in docs/plans/.
- Fix open blockers and majors in changes/phase-N/ and update their status.
- Do not start the next phase while any blocker or major is open.