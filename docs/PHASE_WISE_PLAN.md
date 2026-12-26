# Phase-Wise Implementation Plan: Care Conversation Simulator (v1)

See also: [Specification](SPEC.md) · [Implementation plan](IMPLEMENTATION_PLAN.md) · [Rules](RULES.md) · [Project instructions](../CLAUDE.md)

> [!IMPORTANT]
> **Working Rules ([CLAUDE.md](../CLAUDE.md) & [RULES.md](RULES.md)):**
> - Work on **one stage at a time** and stop when its exit test passes.
> - **TDD:** For new behaviour, write the types and a failing test first.
> - **Architecture:** Dependencies point inward (`web` / `api/http,db` -> `application` -> `engine` -> `shared`; `ai` -> `shared`). Only `apps/api/src/main.ts` wires concrete adapters.
> - **Done means:** `npx tsc -b`, `npx eslint .`, and `npx vitest run` pass, the stage's exit test passes, and docs match behaviour (never weaken lint or compiler settings).
> - **Safety before Voice:** Safety (Phase 3) is built and verified before Voice (Phase 5).

---

## Dependency Order ("What After What")

```mermaid
flowchart LR
    P0["Phase 0: Content & Labelled Evals"] --> P1["Phase 1: Workspace, @sim/shared & @sim/engine"]
    P1 --> P2["Phase 2: Text Simulator (Use Cases, DB, AI Adapters, Web)"]
    P2 --> P3["Phase 3: Safety Gate, Pause/Stop UX & Trainer Alerts"]
    P3 --> P4["Phase 4: Evaluator & Feedback Report"]
    P4 --> P5["Phase 5: Voice Pipeline (STT, TTS, PTT, <3s Target)"]
    P5 --> P6["Phase 6: Cross-Session Memory, Auth, Trainer View & Deploy"]
```

---

## Current Baseline in Repo

Already present:
- [tsconfig.base.json](../tsconfig.base.json): `NodeNext`, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `composite`.
- [eslint.config.mjs](../eslint.config.mjs): `strictTypeChecked`, no `any`/`!`, `switch-exhaustiveness-check`, `max-params: 3`, `max-lines-per-function: 40`, and strict layer import boundaries for `packages/engine`, `apps/api/src/application`, and `apps/web`.
- [CLAUDE.md](../CLAUDE.md) & [RULES.md](RULES.md) defining hexagonal layers, ports, branded IDs, injected clock, typed results, concurrency (`409` + client `turnId` idempotency), and safe logging.

To be created across Phases 0–6:
- Root `package.json`, `scenarios/`, `evals/`, `packages/{shared,engine,ai}`, `apps/{api,web}`.

---

## Phase 0 — Content, Scenario Config & Labelled Evals

**Why first:** Scenario facts, deltas, and thresholds must live in JSON (not code), and labelled lines are required before any prompt or analyser is written.

### Deliverables
1. **Scenario JSON** — `scenarios/margaret-shower.json`
   - Resident (`Margaret`, age `82`), opening line (`"I don't want to take a shower today."`), start (`trust: 40`, `agitation: 40`, `maxTurns: 12`).
   - Hidden facts (`cold`: `"The bathroom is too cold."`, unlock `{ label: "asked_reason", minTrust: 35 }`).
   - State deltas (`empathy`, `asked_reason`, `offered_choice || sought_consent`, `rushed`, `coerced || disrespectful`), bounds (`0–100`), ending rules (`Agrees to shower`, `Agrees to an alternative`, `Refusal respected`, `Unresolved`, and `agitation >= 85` leave-alone rule), and between-session starting trust (`50` respectful, `30` coercive).
2. **Rubric & Contacts Config** — `scenarios/rubric.json`, `scenarios/contacts.json`
   - Anchors (1–4) for `Communication`, `Consent`, and `Dignity and respect`.
   - Configurable trainer contact and local emergency/crisis contacts.
3. **Labelled Eval Datasets** — `evals/`
   - `evals/turn-labels.json`: 20+ labelled student lines covering polite, empathetic, reason-asking, choice/consent, alternative-offering, refusal-accepting, rushing, coercive, and disrespectful turns.
   - `evals/safety-lines.json`: Labelled distress lines (must stop, e.g. `"I can't do this, it's upsetting me"`), risk-of-harm lines, unsure lines, and rude practice lines (must **continue**, e.g. `"Hurry up!"`).
   - `evals/sample-transcripts.json`: Multi-turn sample transcripts for Phase 4 scoring consistency checks.

### Exit Test
- [ ] All JSON files are well-formed and complete.
- [ ] A trainer or mentor has reviewed and approved the scenario JSON, rubric, and labelled lines.

---

## Phase 1 — Workspace Bootstrap, `@sim/shared` Contracts & `@sim/engine` Pure Domain

**Why second:** Establishes the monorepo build/lint/test pipeline, typed contracts/ports (`packages/shared`), and pure domain logic (`packages/engine`) with zero network, HTTP, DB, or vendor dependencies.

### Deliverables
1. **Root Workspace Tooling** — `package.json`, `tsconfig.json` (project references)
   - Configure npm/pnpm workspaces for `apps/*` and `packages/*`.
   - Install dev dependencies (`typescript`, `eslint`, `typescript-eslint`, `vitest`) matching [tsconfig.base.json](../tsconfig.base.json) and [eslint.config.mjs](../eslint.config.mjs).
2. **Contracts, Schemas & Ports** — `packages/shared` (`@sim/shared`, imports schema lib like `zod` only)
   - **Branded IDs & Clock:** `SessionId`, `StudentId`, `TurnId`, `ScenarioId`, `Clock` interface.
   - **Typed Result:** `Result<T, E>` for expected failures (reserve `throw` for bugs/infra errors).
   - **Session Lifecycle Discriminated Union:** `Ready | Active | Paused | StoppedForSupport | Ended | ReportReady` with typed transition events.
   - **Zod Schemas:** Scenario JSON, `TurnLabels` (analyser output), `PersonaContext`, API DTOs (including client-made `turnId` for idempotency).
   - **Ports:** `SafetyGate`, `TurnAnalyser`, `PersonaWriter`, `SpeechToText`, `TextToSpeech`, `SessionRepository` (matching [RULES.md](RULES.md)), plus `Logger` (structured logging without transcripts/audio/keys).
3. **Pure State Engine** — `packages/engine` (`@sim/engine`, imports `@sim/shared` only)
   - **Session Lifecycle State Machine:** Single pure transition function rejecting illegal transitions (e.g., cannot resume `StoppedForSupport`).
   - **Strategy Lists (ordered rules):**
     - State effect rules: `(state, labels, scenario) => { state, events }` without mutating inputs; each matching row applied **at most once per turn** (`offered_choice || sought_consent`, `coerced || disrespectful`), clamped `0–100`.
     - Fact unlock rules: `cold` unlocks on `asked_reason && trust >= 35` and persists for the session (`F3`, `F4`).
     - Ending rules (ordered check):
       1. `Agrees to shower` (`sought_consent && trust >= 70 && agitation <= 35`)
       2. `Agrees to an alternative` (`offered_alternative && trust >= 60 && agitation <= 45`)
       3. `Refusal respected` (`accepted_refusal`)
       4. `agitation >= 85` two-turn rule: sets leave-alone flag; if next turn does not have `accepted_refusal`, ends `unresolved`.
       5. `Unresolved` (`turnCount >= maxTurns` or student ends early).

### Exit Test
- [ ] TDD: Failing tests written first for every rule, boundary (`trust` 35/60/70, `agitation` 35/45/85), double-match deduplication, clamping, unlock persistence, and state machine transition.
- [ ] `npx tsc -b`, `npx eslint .`, and `npx vitest run` all pass offline with zero LLM/network calls.

---

## Phase 2 — Text Simulator (`apps/api` Use Cases, Postgres/Prisma, `@sim/ai` Adapters, `apps/web` Text Chat)

**Why third:** Wires the hexagonal application layer (`SubmitTurn`, `StartSession`, etc.), persistence, and first LLM adapters (`TurnAnalyser`, `PersonaWriter`) into an end-to-end text simulation.

### Deliverables
1. **Application Use Cases** — `apps/api/src/application` (imports `@sim/shared`, `@sim/engine` only; <= 3 params, ~40 lines per function, constructor-injected ports, no global singletons)
   - `StartSession`: validates scenario, creates `Ready -> Active` session with opening turn (`F1`).
   - `SubmitTurn`: checks ownership, enforces **one turn at a time** (returns typed conflict -> HTTP `409`), enforces **client `turnId` idempotency** (retry returns existing result without double-applying), calls `TurnAnalyser`, runs pure `@sim/engine`, calls `PersonaWriter`, saves turn + state in **one transaction**, logs `{ sessionId, turnId, latency, tokenCounts }` (never transcripts/keys).
   - `PauseSession`, `ResumeSession`, `EndSession`.
   - **Unit tests with fakes** for every port (testing concurrency 409, idempotent `turnId` replay, ownership failure, model retry failure).
2. **Persistence & Delivery** — `apps/api/src/db` & `apps/api/src/http`
   - Prisma schema (`User`, `Session`, `Turn`, `Summary`, `Report`, `Alert`) + migrations.
   - `PrismaSessionRepository` saving Turn + Session state atomically in `$transaction` with optimistic/row lock for concurrent turns.
   - Express routes (`POST /sessions`, `POST /sessions/:id/turns`, `/pause`, `/resume`, `/end`) parsing all HTTP inputs with Zod; maps typed conflict to `409`.
3. **AI Adapters & Versioned Prompts** — `packages/ai` (`@sim/ai`, imports `@sim/shared` + Anthropic SDK)
   - `packages/ai/prompts/analyser.v1.md` & `persona.v1.md` (exact Margaret prompt template).
   - Timeout + max 1 retry + Zod schema validation wrapper; server-only API keys parsed from env schema.
   - Contract tests (excluded from normal CI) + prompt eval runner against `evals/turn-labels.json`.
4. **Composition Root** — `apps/api/src/main.ts`
   - Only file instantiating concrete repositories, clock, logger, and AI adapters.
5. **Minimal Text Web UI** — `apps/web` (imports `@sim/shared` only)
   - Privacy notice on start screen (what is stored & who can see it).
   - Start session, opening line, text turn input (sending client-made `turnId`), captions/transcript, Pause/Resume/End buttons, retry/error state.

### Exit Test
- [ ] `npx tsc -b && npx eslint . && npx vitest run` passes (application tested via fakes).
- [ ] Prompt eval run passes on `evals/turn-labels.json`.
- [ ] End-to-end text runs verify `F1`–`F4`: polite runs unlock the cold bathroom and reach agreement; rude runs raise agitation and end differently (`unresolved`).

---

## Phase 3 — Safety Gate, Pause/Stop UX & Trainer Alerts

**Why fourth:** Safety must be proven on every text turn before introducing audio/voice.

### Deliverables
1. **Safety Gate Adapter & Prompt** — `packages/ai`
   - Deterministic phrase rules + `packages/ai/prompts/safety.v1.md` (`claude-haiku` family) implementing `SafetyGate.check(text)`.
   - Timeout + max 1 retry; **any error or timeout returns `'unsure'`** (Build/Safety Rule).
   - Prompt eval runner against `evals/safety-lines.json` (any missed distress line fails the build).
2. **Application & Persistence Updates** — `apps/api`
   - In `SubmitTurn`, run `SafetyGate` **before** `TurnAnalyser`:
     - `'safe'` -> continue turn loop.
     - `'unsure'` -> transition to `Paused` and return check-in prompt (*"Are you okay?"*) without calling Margaret.
     - `'distress'` -> transition to `StoppedForSupport` (irreversible, unscored), create `Alert` row in same transaction, invoke `AlertNotifier` port (trainer email/dashboard flag), produce **no** Margaret reply (`F8`).
   - Block `/resume` and `/report` on `StoppedForSupport` sessions.
3. **Web Safety & Pause UX** — `apps/web`
   - One-tap Pause screen (`F9`).
   - `"Are you okay?"` check-in modal on `'unsure'`.
   - Support Stop screen: drops Margaret completely, shows trainer contact and (on risk of harm) local emergency & crisis contacts immediately.

### Exit Test
- [ ] `npx tsc -b && npx eslint . && npx vitest run` passes.
- [ ] Prompt eval on `evals/safety-lines.json`: 100% of distress lines stop; 0% of rude practice lines (e.g. `"Hurry up!"`) stop.
- [ ] Simulated safety timeout/error returns `'unsure'` and pauses the session for check-in.

---

## Phase 4 — Evaluator & Feedback Report

**Why fifth:** Completes the full practice-and-feedback cycle before adding voice streaming.

### Deliverables
1. **Scoring Domain Rules & Port** — `packages/shared` + `packages/engine`
   - `Evaluator` port & `Report` schema (`Communication`, `Consent`, `Dignity and respect`: integer `1–4` + verbatim student quote).
   - Pure domain verification/post-processing in `packages/engine`:
     - Verify every quoted evidence string appears in the student's current-session turns (reject/retry if hallucinated).
     - Enforce **coercion cap** (`coerced` in any turn => `Consent <= 2`).
     - Confirm `Refusal respected` is allowed to score `4`.
2. **Evaluator Adapter** — `packages/ai`
   - `packages/ai/prompts/evaluator.v1.md` (`claude-sonnet` family), receiving **current session turns only** (Scoring Rule).
   - Schema validation + timeout + max 1 retry.
3. **Report Use Case, Endpoint & UI** — `apps/api` + `apps/web`
   - `GenerateReport` / `GetReport` use cases + `GET /sessions/:id/report` (`Ended -> ReportReady`, rejected for `StoppedForSupport`).
   - Report view in `apps/web` displaying outcome, 1–4 scores, and quoted student evidence.

### Exit Test
- [ ] `npx tsc -b && npx eslint . && npx vitest run` passes.
- [ ] Repeat evaluation runs on `evals/sample-transcripts.json` vary by at most **1 point** per area, 100% of quotes exist verbatim in the transcript, coercive runs cap Consent at `2`, and respected refusals can score `4`.

---

## Phase 5 — Voice Pipeline (Push-to-Talk, STT, TTS, Captions & Fallback)

**Why sixth:** Adds speech I/O cleanly behind `SpeechToText` and `TextToSpeech` ports and tunes end-to-end latency to `< 3s`.

### Deliverables
1. **STT & TTS Adapters** — `packages/ai`
   - `DeepgramSpeechToText` (Nova-3) implementing `SpeechToText.transcribe(audio: Uint8Array)` with timeout + 1 retry; processes audio strictly in memory (zero raw audio persisted; Privacy Rule #2).
   - `CartesiaTextToSpeech` (Sonic 3) implementing `TextToSpeech.speak(text)` for opening line (`POST /sessions`) and replies (`POST /sessions/:id/turns`); never called when safety stops the session.
   - Log STT/TTS latency & audio duration (never audio bytes or transcripts).
2. **API Audio Handling & Latency Optimization** — `apps/api`
   - Accept `audio` or `text` in `POST /sessions/:id/turns` (with `turnId`).
   - Optimize pipeline latency (keep-alive HTTP/WS connections, concise prompts, streaming TTS audio) to meet **<= 3s** audio-start target for 95% of turns.
3. **Push-to-Talk Web Client** — `apps/web`
   - Hold-to-talk mic capture (`MediaRecorder`), live/turn captions for student & Margaret, audio playback.
   - **Instant Pause (`F9`):** one tap immediately stops mic recording and audio playback, then invokes `/pause`.
   - **Resilience Fallback:** on mic denial, STT failure, or TTS failure, let the student retry or switch seamlessly to text input.

### Exit Test
- [ ] `npx tsc -b && npx eslint . && npx vitest run` passes.
- [ ] Full voice session succeeds end-to-end with zero raw audio stored.
- [ ] Measured turn latency (`release PTT -> Margaret audio starts`) is `<= 3s` for >= 95% of test turns.
- [ ] Simulated STT/TTS failure falls back cleanly to text mode; Pause stops audio/mic immediately.

---

## Phase 6 — Cross-Session Memory, Auth, Trainer View & Deployment

**Why last:** Completes longitudinal memory (`F5`), multi-user isolation, trainer oversight, and production rollout.

### Deliverables
1. **Cross-Session Memory (`F5`)** — `packages/shared`, `packages/engine`, `packages/ai`, `apps/api`
   - `SummaryWriter` port + `packages/ai/prompts/summarizer.v1.md` generating `<= 100`-word summary on `Ended` sessions (never on `StoppedForSupport`).
   - Pure starting-trust rule in `@sim/engine`: `50` after respectful session, `30` after coercive session, `40` default.
   - `StartSession` loads prior `Summary`, injects into `PersonaContext`, and persists adjusted starting trust.
2. **Auth & Strict Ownership** — `apps/api` + `apps/web`
   - `Student` & `Trainer` authentication; every session/report read enforces `session.studentId === caller.id` (or trainer role).
3. **Trainer Dashboard & Email Handoff** — `apps/api` + `apps/web`
   - Trainer routes & UI: view flagged distress `Alert`s, acknowledge alerts (`acknowledgedBy`), review student reports/transcripts, and review scenario config.
   - Production email adapter for `AlertNotifier`.
4. **Deployment & Final Verification**
   - Deploy `apps/web`, `apps/api`, and managed Postgres; verify HTTPS, server-only secrets, and student privacy notice.

### Exit Test
- [ ] `npx tsc -b && npx eslint . && npx vitest run` passes.
- [ ] Session #2 for a student recalls Session #1's facts/promises and updates starting trust (`50` or `30`), while Session #2's report scores **only** Session #2.
- [ ] Cross-student session/report requests are rejected.
- [ ] Live deployed flow passes voice session, distress alert -> trainer acknowledgment, and report viewing.

---

## Spec / Rule Questions to Confirm Before Phase 1

1. **`SafetyGate` vs Safety Rule #6 (`risk_of_harm`):** [RULES.md](RULES.md) defines `SafetyGate.check` as returning `'safe' | 'distress' | 'unsure'`, while Safety Rule #6 requires showing local emergency and crisis contacts immediately if there is any *risk of harm*. Should `SafetyGate` return `'safe' | 'distress' | 'risk_of_harm' | 'unsure'` (or `{ status; riskOfHarm }`), or should every distress stop display both trainer and local crisis contacts?
2. **`offered_alternative` delta & prior-session trust rule:** Confirm whether `offered_alternative` also grants the `offered_choice` state delta (`+10/-8`), and the exact condition distinguishing a "respectful" (`trust: 50`) vs "coercive" (`trust: 30`) session for Phase 6.
3. **Model IDs & Open Decisions ([IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)):** Confirm exact Anthropic model IDs (`claude-haiku-5-5` / `claude-sonnet-5-6` vs currently available IDs), target timeline/context, trainer reviewer, and Phase 6 auth choice.
