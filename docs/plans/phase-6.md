# Phase 6 — Cross-Session Memory, Auth, Trainer View & Deployment

**Spec IDs:** `F5` (<= 100 word summary, trust 50/30/40), `QT3` (students see only their own data), Users (`Student`, `Trainer` scenario approval, alert receipt, report reading), Data model (`User`, `Summary`, `Alert.acknowledgedBy`), Scoring rule (current session only), Privacy rules
**Dependencies:** Phases 1–5 complete

---

## Interfaces & Types (Signatures Only)

```ts
// packages/shared/src/ports.ts (additions)
export interface SummaryRepository {
  findLatest(studentId: StudentId, scenarioId: ScenarioId): Promise<Summary | null>;
  save(summary: Summary): Promise<void>;
}
export interface SummaryWriter {
  summarize(input: { readonly turns: readonly Turn[]; readonly outcome: SessionOutcome }): Promise<string>;
}
export interface AuthUser { readonly id: UserId; readonly role: 'student' | 'trainer'; }

// packages/engine/src/memory.ts
export declare function computeNextStartingTrust(input: {
  readonly baseTrust: number;
  readonly previousOutcome: SessionOutcome | null;
  readonly hadCoercionOrDisrespect: boolean;
}): number;
```

---

## Ordered Tasks

1. **`P6-T1` — Pure starting-trust rule (`@sim/engine`) & Summarizer (`@sim/ai`)**
   - **Files:** `packages/engine/src/memory.test.ts`, `packages/engine/src/memory.ts`, `packages/ai/prompts/summarizer.v1.md`, `packages/ai/src/summary-writer.ts`
   - **Scope:** Failing unit tests first for starting trust (`50` after respectful session, `30` after coercive session, `40` on first session). Implement `AnthropicSummaryWriter` enforcing `<= 100` words covering bathroom remarks, promises made, and ending (`F5`).
   - **Verify:** `npx vitest run packages/engine packages/ai` passes.

2. **`P6-T2` — Wire cross-session memory into `StartSession` & `EndSession` (`apps/api`)**
   - **Files:** `apps/api/src/db/prisma-summary-repository.ts`, `apps/api/src/application/start-session.ts`, `apps/api/src/application/end-session.ts`, `apps/api/src/application/memory.test.ts`
   - **Scope:** Failing tests with fakes first. On `Ended` (never `StoppedForSupport`), generate & save `Summary`. On `StartSession`, load latest `Summary`, compute starting trust (`50/30/40`), pass `{summary}` to `PersonaWriter`. Confirm `Evaluator` receives current-session turns only.
   - **Verify:** `npx vitest run apps/api/src/application` passes.

3. **`P6-T3` — Authentication & strict ownership isolation (`apps/api`, `apps/web`)**
   - **Files:** `apps/api/src/http/auth-middleware.ts`, `apps/api/src/http/auth-routes.ts`, `apps/api/src/http/ownership.test.ts`, `apps/web/src/components/LoginView.tsx`
   - **Scope:** Authenticate `Student` and `Trainer` users (`User` table). Enforce student-only ownership on every session, turn, summary, and report read/write (`403`/`404` for other students; `QT3`).
   - **Verify:** Integration tests confirm Student A cannot read or mutate Student B's sessions or reports.

4. **`P6-T4` — Trainer dashboard, alert acknowledgment & email handoff (`apps/api`, `apps/web`)**
   - **Files:** `apps/api/src/application/trainer-alerts.ts`, `apps/api/src/http/trainer-routes.ts`, `apps/api/src/db/email-alert-notifier.ts`, `apps/web/src/components/TrainerDashboard.tsx`
   - **Scope:** Trainer routes & UI for listing flagged `Alert`s, acknowledging (`acknowledgedBy`), viewing student reports/flagged sessions, and viewing/confirming scenario approval status, plus real email `AlertNotifier`.
   - **Verify:** Integration + UI tests confirm alert acknowledgment persists `acknowledgedBy` and trainer email triggers on distress.

5. **`P6-T5` — Production deployment & compliance check**
   - **Files:** Deployment configs / environment templates (created in Phase 6)
   - **Scope:** Deploy `apps/web`, `apps/api`, and managed Postgres over HTTPS; verify server-only API keys, privacy notice visibility, and zero raw audio persistence.
   - **Verify:** Smoke test voice session, distress alert -> trainer ack, and Session #2 recall on live deployment.

---

## Exit Test

- **Commands:**
  ```bash
  npx tsc -b && npx eslint . && npx vitest run
  ```
- **End-to-End Verification:**
  1. Student completes Session #1 (mentions bathroom/promises or uses coercion), then starts Session #2: Margaret recalls Session #1 details (`F5`), starting trust is `50` (respectful) or `30` (coercive), and Session #2's report scores **only** Session #2.
  2. Student A requests Student B's `/sessions/:id` or `/report`: receives `403` or `404` (`QT3`).
  3. Trainer logs into dashboard, sees distress `Alert`, acknowledges it (`acknowledgedBy` populated), and opens a student report on the deployed app.
