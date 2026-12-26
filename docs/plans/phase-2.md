# Phase 2 — Text Simulator (Use Cases, DB, AI Adapters & Web Text Chat)

**Spec IDs:** `F1`, `F2`, `F3`, `F4`, `F9` (text Pause/Resume), `QT4` (model retry/failure handling), API (`POST /sessions`, `POST /sessions/:id/turns`, `POST /sessions/:id/pause`, `/resume`, `/end`), Data model (`User`, `Session`, `Turn`, `Summary`, `Report`, `Alert`), Engineering & Privacy rules (`409`, `turnId` idempotency, atomic transaction, ownership, safe logging, storage/visibility notice)
**Dependencies:** Phase 0 (`evals/turn-labels.json`, `scenarios/margaret-shower.json`), Phase 1 (`@sim/shared`, `@sim/engine`)

---

## Interfaces & Types (Signatures Only)

```ts
// apps/api/src/application/
export interface StartSessionInput { readonly studentId: StudentId; readonly scenarioId: ScenarioId; }
export interface SubmitTurnInput { readonly sessionId: SessionId; readonly studentId: StudentId; readonly turnId: TurnId; readonly text?: string; readonly audio?: Uint8Array; }
export interface SessionCommandInput { readonly sessionId: SessionId; readonly studentId: StudentId; }

export declare class StartSession {
  constructor(deps: { repo: SessionRepository; scenarios: ScenarioLoader; clock: Clock; logger: Logger });
  execute(input: StartSessionInput): Promise<Result<StartSessionOutput, AppError>>;
}
export declare class SubmitTurn {
  constructor(deps: { repo: SessionRepository; scenarios: ScenarioLoader; analyser: TurnAnalyser; persona: PersonaWriter; clock: Clock; logger: Logger });
  execute(input: SubmitTurnInput): Promise<Result<SubmitTurnOutput, AppError>>;
}
```

---

## Ordered Tasks

1. **`P2-T1` — Prisma schema & Postgres setup**
   - **Files:** `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/seed.ts`
   - **Scope:** Define `User`, `Session` (including `unlockedFacts`, `leaveAloneRequested`, `inFlightTurn` lock flag/version), `Turn` (client `id` + `labels` JSON), `Summary`, `Report`, and `Alert` tables matching `SPEC.md`. Seed dev `Student` and `Trainer` users.
   - **Verify:** `npx prisma validate && npx prisma migrate dev` succeeds.

2. **`P2-T2` — Persistence repositories & transaction locking**
   - **Files:** `apps/api/src/db/prisma-session-repository.ts`, `apps/api/src/db/json-scenario-loader.ts`, `apps/api/src/db/prisma-session-repository.test.ts`
   - **Scope:** Implement `SessionRepository` saving Turn + updated Session state in one Prisma `$transaction`, enforcing single-in-flight turn lock (`ConflictError` -> HTTP `409`) and returning existing Turn on duplicate `turnId`.
   - **Verify:** Integration test against test Postgres verifies atomic save, `turnId` idempotency, and concurrent lock rejection.

3. **`P2-T3` — Application use cases (tested with fakes)**
   - **Files:** `apps/api/src/application/start-session.ts`, `submit-turn.ts`, `pause-session.ts`, `resume-session.ts`, `end-session.ts`, plus `*.test.ts`
   - **Scope:** Write failing unit tests with in-memory fakes first. Implement use cases importing ONLY `@sim/shared` and `@sim/engine`, checking ownership on every read, enforcing `409` concurrency and `turnId` idempotency, calling `TurnAnalyser -> applyTurn -> PersonaWriter`, and logging `{ sessionId, turnId, latencyMs, tokenCounts }` (never transcripts/keys).
   - **Verify:** `npx vitest run apps/api/src/application` passes 100% with fakes.

4. **`P2-T4` — AI adapters & versioned prompts (`@sim/ai`)**
   - **Files:** `packages/ai/package.json`, `packages/ai/tsconfig.json`, `packages/ai/prompts/analyser.v1.md`, `packages/ai/prompts/persona.v1.md`, `packages/ai/src/env.ts`, `packages/ai/src/resilient-call.ts`, `packages/ai/src/turn-analyser.ts`, `packages/ai/src/persona-writer.ts`, `packages/ai/evals/run-turn-eval.ts`
   - **Scope:** Zod-validated server env (API keys never exposed to client), timeout + max-1-retry + Zod output validation wrapper, `AnthropicTurnAnalyser`, and `AnthropicPersonaWriter` (using exact Margaret template, unlocked facts, outcome, and session history for `F4`).
   - **Verify:** Unit tests with mocked SDK pass; live eval script against `evals/turn-labels.json` meets target label accuracy.

5. **`P2-T5` — Express HTTP routes & composition root (`main.ts`)**
   - **Files:** `apps/api/src/http/session-routes.ts`, `apps/api/src/http/error-mapper.ts`, `apps/api/src/http/session-routes.test.ts`, `apps/api/src/main.ts`
   - **Scope:** Parse all HTTP inputs with Zod (`POST /sessions`, `POST /sessions/:id/turns`, `/pause`, `/resume`, `/end`), extract dev `StudentId` header/context, map `ConflictError -> 409`, `Forbidden -> 403`, `NotFound -> 404`. Wire concrete classes ONLY in `apps/api/src/main.ts`.
   - **Verify:** `npx vitest run apps/api/src/http` passes.

6. **`P2-T6` — Minimal text web client (`apps/web`)**
   - **Files:** `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/src/App.tsx`, `apps/web/src/api-client.ts`, `apps/web/src/components/PrivacyNotice.tsx`, `apps/web/src/components/ChatSession.tsx`
   - **Scope:** Imports `@sim/shared` only. Shows privacy notice (what is stored & who can see it), starts session with opening refusal (`F1`), sends text turns with client-generated `turnId`, displays transcript captions, Pause/Resume/End buttons, and retry UI on model error (`QT4`).
   - **Verify:** `npx tsc -b && npx eslint .` passes; polite and rude manual/e2e text runs produce opposite trust/agitation outcomes.

---

## Exit Test

- **Commands:**
  ```bash
  npx tsc -b && npx eslint . && npx vitest run
  ```
- **Eval & E2E verification:**
  1. Run `evals/turn-labels.json` prompt eval: labelled behaviour accuracy meets threshold.
  2. Run two text sessions against running `apps/api` + `apps/web`:
     - **Polite/consent run:** unlocks `"The bathroom is too cold."` only after `asked_reason && trust >= 35` (`F3`), remembers settled facts (`F4`), reaches agreement.
     - **Rude/coercive run:** trust drops, agitation hits `>= 85`, ends `unresolved`.
  3. Replay a `turnId` -> returns same reply without double-applying state deltas; send concurrent turn -> returns `HTTP 409`.
