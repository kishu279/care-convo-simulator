# Phase 1 — Workspace Bootstrap, `@sim/shared` Contracts & `@sim/engine` Pure Domain

**Spec IDs:** `F1`, `F2`, `F3`, `F4`, `F6`, Session states (`Ready`, `Active`, `Paused`, `StoppedForSupport`, `Ended`, `ReportReady`), Engineering rules (Hexagonal layers, Ports, Branded IDs, `Result`, `Clock`, Strategy & State machine)
**Dependencies:** Phase 0 (`scenarios/margaret-shower.json` approved)

---

## Layer & Compiler Rules

- `@sim/shared` (`packages/shared`) may import schema library (`zod`) only.
- `@sim/engine` (`packages/engine`) may import `@sim/shared` and relative modules only (zero network, HTTP, DB, or LLM SDKs).
- Follow [tsconfig.base.json](../../tsconfig.base.json) and [eslint.config.mjs](../../eslint.config.mjs) (`strict`, no `any`, no `!`, `max-params: 3`, `max-lines-per-function: 40`).
- TDD ([CLAUDE.md](../../CLAUDE.md)): write types and failing tests before implementations.

---

## Interfaces & Types (Signatures Only)

```ts
// packages/shared/src/ids.ts
export type Brand<T, K extends string> = T & { readonly __brand: K };
export type SessionId = Brand<string, 'SessionId'>;
export type StudentId = Brand<string, 'StudentId'>;
export type TurnId = Brand<string, 'TurnId'>;
export type ScenarioId = Brand<string, 'ScenarioId'>;
export type AlertId = Brand<string, 'AlertId'>;

// packages/shared/src/clock.ts & result.ts & logger.ts
export interface Clock { now(): Date; }
export type Result<T, E> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };
export interface LogEntry { sessionId?: SessionId; turnId?: TurnId; latencyMs?: number; tokenCounts?: { input: number; output: number }; audioDurationMs?: number; event: string; }
export interface Logger { info(entry: LogEntry): void; warn(entry: LogEntry): void; error(entry: LogEntry): void; }

// packages/shared/src/session.ts
export type SessionOutcome = 'agrees_to_shower' | 'agrees_to_alternative' | 'refusal_respected' | 'unresolved';
export type SessionStatus =
  | { readonly kind: 'Ready' }
  | { readonly kind: 'Active' }
  | { readonly kind: 'Paused'; readonly reason: 'student' | 'safety_unsure' }
  | { readonly kind: 'StoppedForSupport'; readonly stoppedAt: string }
  | { readonly kind: 'Ended'; readonly outcome: SessionOutcome }
  | { readonly kind: 'ReportReady'; readonly outcome: SessionOutcome };

// packages/shared/src/ports.ts
export interface SafetyGate { check(text: string): Promise<'safe' | 'distress' | 'unsure'>; }
export interface TurnAnalyser { analyse(text: string, history: readonly Turn[]): Promise<TurnLabels>; }
export interface PersonaWriter { reply(ctx: PersonaContext): Promise<string>; }
export interface SpeechToText { transcribe(audio: Uint8Array): Promise<string>; }
export interface TextToSpeech { speak(text: string): Promise<Uint8Array>; }
export interface SessionRepository {
  find(id: SessionId): Promise<Session | null>;
  save(session: Session): Promise<void>;
}
export interface ScenarioLoader { load(id: ScenarioId): Promise<ScenarioConfig | null>; }

// packages/engine/src/
export type DomainEvent = { readonly kind: 'FactUnlocked'; readonly factId: string } | { readonly kind: 'LeaveAloneRequested' } | { readonly kind: 'OutcomeReached'; readonly outcome: SessionOutcome };
export type EngineInput = { readonly state: SimulationState; readonly labels: TurnLabels; readonly scenario: ScenarioConfig };
export type EngineOutput = { readonly state: SimulationState; readonly events: readonly DomainEvent[] };
export declare function applyTurn(input: EngineInput): EngineOutput;
export declare function transitionSession(status: SessionStatus, event: LifecycleEvent): Result<SessionStatus, IllegalTransitionError>;
```

---

## Ordered Tasks

1. **`P1-T1` — Bootstrap workspace & package configs**
   - **Files:** `package.json`, `tsconfig.json`, `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/engine/package.json`, `packages/engine/tsconfig.json`
   - **Scope:** Configure workspaces (`packages/*`, `apps/*`), TypeScript project references extending `tsconfig.base.json`, and scripts (`build`, `lint`, `test`).
   - **Verify:** `npx tsc -b && npx eslint .` exits `0`.

2. **`P1-T2` — Core primitives in `@sim/shared`**
   - **Files:** `packages/shared/src/ids.ts`, `packages/shared/src/clock.ts`, `packages/shared/src/result.ts`, `packages/shared/src/logger.ts`
   - **Scope:** Branded ID constructors/parsers, `Clock`, `Result<T, E>` helpers, and metadata-only `Logger` types.
   - **Verify:** `npx tsc -b && npx eslint .` passes.

3. **`P1-T3` — Zod schemas & domain contracts in `@sim/shared`**
   - **Files:** `packages/shared/src/scenario.ts`, `packages/shared/src/turn.ts`, `packages/shared/src/session.ts`, `packages/shared/src/report.ts`, `packages/shared/src/api.ts`, `packages/shared/src/schemas.test.ts`
   - **Scope:** Write failing schema tests first, then implement Zod schemas for `ScenarioConfig`, `TurnLabels` (9 booleans + `evidence`), `Turn`, `Session` (including `unlockedFacts` and `leaveAloneRequested`), `PersonaContext`, `Report`, and API request/response DTOs (including client `turnId`).
   - **Verify:** `npx vitest run packages/shared` passes.

4. **`P1-T4` — Port interfaces in `@sim/shared`**
   - **Files:** `packages/shared/src/ports.ts`, `packages/shared/src/index.ts`
   - **Scope:** Define `SafetyGate`, `TurnAnalyser`, `PersonaWriter`, `SpeechToText`, `TextToSpeech`, `SessionRepository`, `ScenarioLoader`, `Evaluator`, `AlertRepository`, `AlertNotifier`, `ReportRepository`, `SummaryRepository`, `SummaryWriter`.
   - **Verify:** `npx tsc -b && npx eslint .` passes with zero layer violations.

5. **`P1-T5` — Session lifecycle state machine in `@sim/engine`**
   - **Files:** `packages/engine/src/lifecycle.test.ts`, `packages/engine/src/lifecycle.ts`
   - **Scope:** Write failing tests first for all transitions in `SPEC.md` (`Ready -> Active`, `Active <-> Paused`, `Active|Paused -> StoppedForSupport`, `Active -> Ended`, `Ended -> ReportReady`) and illegal transitions (e.g., resuming `StoppedForSupport`, ending `Paused` directly if disallowed). Implement pure `transitionSession` with exhaustive `switch`.
   - **Verify:** `npx vitest run packages/engine/src/lifecycle.test.ts` passes.

6. **`P1-T6` — Pure state-effect & fact-unlock strategies in `@sim/engine`**
   - **Files:** `packages/engine/src/rules.test.ts`, `packages/engine/src/rules.ts`, `packages/engine/src/unlocks.ts`
   - **Scope:** Failing tests first for each delta row, single-application deduplication (`offered_choice` + `sought_consent` applies `+10/-8` once; `coerced` + `disrespectful` applies `-20/+25` once), `0–100` clamping, immutability of inputs, and `cold` fact unlock (`asked_reason && trust >= 35`) persisting across later turns (`F2`, `F3`, `F4`).
   - **Verify:** `npx vitest run packages/engine/src/rules.test.ts` passes.

7. **`P1-T7` — Pure ending strategies & `applyTurn` reducer in `@sim/engine`**
   - **Files:** `packages/engine/src/endings.test.ts`, `packages/engine/src/endings.ts`, `packages/engine/src/apply-turn.ts`, `packages/engine/src/index.ts`
   - **Scope:** Failing tests first for priority order (`Agrees to shower` -> `Agrees to an alternative` -> `Refusal respected` -> `agitation >= 85` two-turn leave-alone check -> `maxTurns` `Unresolved`), boundary values (`trust` 35/60/70, `agitation` 35/45/85, `turnCount` 12), and a test parsing `scenarios/margaret-shower.json` with `ScenarioConfig` schema.
   - **Verify:** `npx vitest run packages/engine` passes.

---

## Exit Test

- **Command:**
  ```bash
  npx tsc -b && npx eslint . && npx vitest run
  ```
- **Expected result:**
  - Zero TypeScript errors, zero ESLint errors/warnings on `@sim/shared` and `@sim/engine`.
  - All unit tests pass offline with zero network/model calls, covering every rule, boundary, and lifecycle transition.
