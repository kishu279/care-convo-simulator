# Phase 4 — Evaluator & Feedback Report

**Spec IDs:** `F6`, `F7`, Session states (`Ended -> ReportReady`), API (`GET /sessions/:id/report`), Data model (`Report`), Scoring rules
**Dependencies:** Phase 0 (`scenarios/rubric.json`, `evals/sample-transcripts.json`), Phase 2 (`Turn.labels` persisted), Phase 3 (`StoppedForSupport` blocked from scoring)

---

## Interfaces & Types (Signatures Only)

```ts
// packages/shared/src/ports.ts (additions)
export interface EvaluatorInput { readonly turns: readonly Turn[]; readonly outcome: SessionOutcome; readonly rubric: RubricConfig; }
export interface Evaluator { score(input: EvaluatorInput): Promise<ReportScores>; }
export interface ReportRepository {
  findBySession(sessionId: SessionId): Promise<Report | null>;
  save(report: Report): Promise<void>;
}

// packages/engine/src/scoring.ts
export declare function validateAndNormalizeReport(input: {
  readonly raw: ReportScores;
  readonly studentTurns: readonly Turn[];
}): Result<ReportScores, ReportValidationError>;
```

---

## Ordered Tasks

1. **`P4-T1` — Pure quote verification & coercion cap in `@sim/engine`**
   - **Files:** `packages/engine/src/scoring.test.ts`, `packages/engine/src/scoring.ts`
   - **Scope:** Failing tests first for: (a) verifying every `evidence` quote appears verbatim (whitespace-normalized) in the student's current-session turns, (b) enforcing `coerced === true` in any turn caps `Consent` score at `2`, and (c) permitting `Refusal respected` to score `4` across all areas (`F6`).
   - **Verify:** `npx vitest run packages/engine/src/scoring.test.ts` passes.

2. **`P4-T2` — Evaluator adapter & versioned prompt (`@sim/ai`)**
   - **Files:** `packages/ai/prompts/evaluator.v1.md`, `packages/ai/src/evaluator.ts`, `packages/ai/src/evaluator.test.ts`, `packages/ai/evals/run-evaluator-eval.ts`
   - **Scope:** Implement `AnthropicEvaluator` (`claude-sonnet` family) scoring **current session turns only** across `Communication`, `Consent`, and `Dignity and respect` (`1–4` + quoted student evidence), with Zod validation + timeout + max 1 retry.
   - **Verify:** Repeat-run variance script on `evals/sample-transcripts.json` (3 runs each) differs by `<= 1` point per area; 100% of quotes match transcript lines.

3. **`P4-T3` — `Report` persistence, use case & HTTP endpoint (`apps/api`)**
   - **Files:** `apps/api/src/db/prisma-report-repository.ts`, `apps/api/src/application/generate-report.ts`, `apps/api/src/application/get-report.ts`, `apps/api/src/application/get-report.test.ts`, `apps/api/src/http/report-routes.ts`, `apps/api/src/main.ts`
   - **Scope:** Failing tests with fakes first. Generate and persist `Report` when session reaches `Ended` (`Ended -> ReportReady`), enforcing `validateAndNormalizeReport`, ownership check, and rejecting `StoppedForSupport` sessions. Expose `GET /sessions/:id/report`.
   - **Verify:** `npx vitest run apps/api` passes.

4. **`P4-T4` — Feedback Report page (`apps/web`)**
   - **Files:** `apps/web/src/components/ReportPage.tsx`, `apps/web/src/components/ReportPage.test.tsx`, `apps/web/src/App.tsx`
   - **Scope:** Render session outcome, 1–4 scores for `Communication`, `Consent`, and `Dignity and respect`, verbatim quoted student evidence (`F7`), and option to start a new session.
   - **Verify:** Component tests verify all 3 areas, quotes, and outcome display.

---

## Exit Test

- **Commands:**
  ```bash
  npx tsc -b && npx eslint . && npx vitest run
  ```
- **Evaluation Repeatability & Rules Check:**
  1. Run `evals/sample-transcripts.json` 3 times per transcript: scores per area vary by `<= 1` point.
  2. Assert 100% of returned quotes exist verbatim in the session's student turns.
  3. Assert a coercive transcript caps `Consent` at `<= 2`, and a respectful `Refusal respected` transcript can score `4`.
  4. `GET /sessions/:id/report` returns `ReportReady` payload for ended sessions and rejects `StoppedForSupport` sessions.
