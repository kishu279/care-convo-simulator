# Phase 3 — Safety Gate, Pause/Stop UX & Trainer Alerts

**Spec IDs:** `F8`, `F9`, `QT2` (every labelled distress example triggers pause/stop), `QT4` (failed safety check pauses session), Session states (`Active | Paused -> StoppedForSupport`), Data model (`Alert`), Safety rules 1–6
**Dependencies:** Phase 0 (`evals/safety-lines.json`, `scenarios/contacts.json`), Phase 2 (`SubmitTurn`, Prisma DB, `apps/web` text chat)

---

## Interfaces & Types (Signatures Only)

```ts
// packages/shared/src/ports.ts (additions/confirmations)
export interface AlertRepository {
  create(alert: { readonly id: AlertId; readonly sessionId: SessionId; readonly createdAt: Date }): Promise<void>;
}
export interface AlertNotifier {
  notifyTrainer(input: { readonly alertId: AlertId; readonly sessionId: SessionId; readonly studentId: StudentId }): Promise<void>;
}
export interface SafetyContacts {
  readonly trainerName: string;
  readonly trainerEmail: string;
  readonly trainerPhone: string;
  readonly emergencyContacts: readonly { readonly label: string; readonly number: string }[];
}
```

---

## Ordered Tasks

1. **`P3-T1` — Safety Gate adapter & versioned prompt (`@sim/ai`)**
   - **Files:** `packages/ai/prompts/safety.v1.md`, `packages/ai/src/safety-gate.ts`, `packages/ai/src/safety-gate.test.ts`, `packages/ai/evals/run-safety-eval.ts`
   - **Scope:** Combine fast deterministic phrase rules with `claude-haiku` LLM classification (`SafetyGate.check(text)`). Enforce timeout + max 1 retry; any error, timeout, or schema failure returns `'unsure'`. Distinguish student distress from rude practice lines (`"Hurry up!"` -> `'safe'`, `"I can't do this, it's upsetting me"` -> `'distress'`).
   - **Verify:** Unit tests pass for timeout/error -> `'unsure'`; eval script against `evals/safety-lines.json` passes 100% of distress lines and 0% false stops on rude practice lines.

2. **`P3-T2` — `Alert` persistence & trainer notification adapter**
   - **Files:** `apps/api/src/db/prisma-alert-repository.ts`, `apps/api/src/db/dev-alert-notifier.ts`, `apps/api/src/db/prisma-alert-repository.test.ts`
   - **Scope:** Persist `Alert` records and stub/dev trainer notification (`AlertNotifier`), wiring both in `apps/api/src/main.ts`.
   - **Verify:** Integration test confirms `Alert` row persists with `sessionId` and `createdAt`.

3. **`P3-T3` — Integrate Safety Gate into `SubmitTurn` & guard `Resume`/`Report`**
   - **Files:** `apps/api/src/application/submit-turn.ts`, `apps/api/src/application/resume-session.ts`, `apps/api/src/application/submit-turn.test.ts`, `apps/api/src/http/session-routes.ts`
   - **Scope:** Write failing tests with fakes first. In `SubmitTurn`, run `SafetyGate.check` **before** `TurnAnalyser`:
     - `'safe'` -> normal turn loop.
     - `'unsure'` -> transition to `Paused` (`reason: 'safety_unsure'`), return check-in response without calling Margaret.
     - `'distress'` -> transition to `StoppedForSupport`, save `Alert` + session in transaction, invoke `AlertNotifier`, return trainer/crisis contacts, produce **no** Margaret reply (`F8`).
     - Reject `/resume` and `/report` on `StoppedForSupport`.
   - **Verify:** `npx vitest run apps/api/src/application` passes.

4. **`P3-T4` — Pause, Check-In & Support Stop screens (`apps/web`)**
   - **Files:** `apps/web/src/components/PauseModal.tsx`, `apps/web/src/components/SafetyCheckInModal.tsx`, `apps/web/src/components/SupportStopScreen.tsx`, `apps/web/src/components/ChatSession.tsx`
   - **Scope:** Add Pause screen (`F9`), `"Are you okay?"` check-in prompt on `'unsure'` (allowing Resume or Stop), and `SupportStopScreen` that drops Margaret completely and displays trainer contact plus emergency/crisis contacts (`Safety rule #6`).
   - **Verify:** UI component tests verify character dismissal, disabled resume on stop, and contact rendering.

---

## Exit Test

- **Commands:**
  ```bash
  npx tsc -b && npx eslint . && npx vitest run
  ```
- **Safety Eval & Verification:**
  1. Run `evals/safety-lines.json` gate script: **100%** of distress lines return `'distress'` (session moves to `StoppedForSupport`, `Alert` created, no Margaret reply); **0%** of rude practice lines stop. (Any missed distress line fails the build per `RULES.md`.)
  2. Simulate `SafetyGate` timeout/exception in `SubmitTurn`: session transitions to `Paused` (`safety_unsure`) and UI shows `"Are you okay?"` prompt.
  3. Attempt `POST /sessions/:id/resume` after `StoppedForSupport`: returns error and keeps session stopped.
