# Plan Audit: `docs/IMPLEMENTATION_PLAN.md` vs `docs/SPEC.md` & `docs/RULES.md`

Audited against [SPEC.md](../docs/SPEC.md), [RULES.md](../docs/RULES.md), [CLAUDE.md](../CLAUDE.md), [tsconfig.base.json](../tsconfig.base.json), and [eslint.config.mjs](../eslint.config.mjs).

> **Missing referenced inputs:** `AGENTS.md` and `docs/plans/_TEMPLATE.md` do not exist in the repository (`CLAUDE.md` is present and was read instead). No application source files exist yet; only root `tsconfig.base.json`, `eslint.config.mjs`, `CLAUDE.md`, and `docs/*.md` exist.

---

## 1. Missing Requirements, APIs, Data Model & Rules

| # | Issue | Where | Proposed Fix | Status |
|---|---|---|---|---|
| 1 | `F9` (pause at any time, one tap stops audio and recording), `Active <-> Paused` transitions, and `POST /sessions/:id/pause` & `/resume` were only implied in Stage 3/5 and absent from Stage 2's Session API. | `docs/IMPLEMENTATION_PLAN.md` (Stages 2, 3, 5) | Assign `Ready -> Active <-> Paused -> Ended` state transitions and `/pause`, `/resume`, `/end` endpoints to Stage 2; safety pause/stop UX to Stage 3; one-tap audio/mic stop (`F9`) to Stage 5. | Applied to `IMPLEMENTATION_PLAN.md` |
| 2 | Concurrency & idempotency rules (`HTTP 409` on concurrent turn, client-made `turnId`, atomic turn+state transaction, ownership check on every read) are required by `RULES.md` but missing from the Turn loop and Stage 2. | `docs/IMPLEMENTATION_PLAN.md` (Turn loop, Stage 2) | Add client-made `turnId`, single-in-flight turn lock (`HTTP 409`), atomic repository save, and ownership check to Turn loop and Stage 2. | Applied to `IMPLEMENTATION_PLAN.md` |
| 3 | Safety Rule #6 ("If there is any risk of harm, show local emergency and crisis contacts at once") was omitted from Stage 3 and Components. | `docs/IMPLEMENTATION_PLAN.md` (Components, Stage 3) | Add emergency/crisis contact display to Stage 3 stop screen and Components. (Port return value ambiguity listed in Questions #1.) | Partially applied; see Questions #1 |
| 4 | Quality Target #4 ("If a model or voice service fails, the student can retry or continue in text. A failed safety check pauses the session.") and `RULES.md` timeout + 1 retry rule were only partially covered (Stage 5 text fallback only). | `docs/IMPLEMENTATION_PLAN.md` (Stage 2, Stage 3, Stage 5, Risks) | Add timeout + 1 retry and retry/error UI in Stage 2, failed/unsure safety check -> `Paused` in Stage 3, and voice retry/text fallback in Stage 5. | Applied to `IMPLEMENTATION_PLAN.md` |
| 5 | Privacy rules ("Tell students what is stored and who can see it", "Do not keep raw audio") were missing from the stages. | `docs/IMPLEMENTATION_PLAN.md` (Components, Stages 2, 5, 6) | Add student storage/visibility notice in Stage 2 and zero raw audio persistence in Stage 5. | Applied to `IMPLEMENTATION_PLAN.md` |
| 6 | Logging rule (`sessionId`, `turnId`, `latency`, `tokenCounts`; never log transcripts, audio, or keys) was incomplete and placed `"audio minutes"` in Stage 2. | `docs/IMPLEMENTATION_PLAN.md` (Risks) | Update Risks to log `{ sessionId, turnId, latency, tokenCounts }` from Stage 2 and audio duration from Stage 5, explicitly forbidding logging transcripts, audio, or keys. | Applied to `IMPLEMENTATION_PLAN.md` |
| 7 | `SPEC.md` `Session` table omits `unlockedFacts` and `leaveAloneRequested` state needed across turns (`F3`, `F4`, `agitation >= 85` two-turn rule). | `docs/SPEC.md` (Data model) vs `docs/RULES.md` | Persist `unlockedFacts` and `leaveAloneRequested` on `Session` (or reconstruct deterministically in `SessionRepository`) in Stage 1/2 without changing `SPEC.md` directly. | Noted in `phase-1.md` & `phase-2.md` |
| 8 | `SPEC.md` API table omits auth endpoints and Trainer endpoints (`GET` alerts, acknowledge alert `acknowledgedBy`, view flagged sessions/reports, scenario approval), which Stage 6 requires. | `docs/SPEC.md` (API) vs `docs/SPEC.md` (Users, Alert table) & `docs/IMPLEMENTATION_PLAN.md` (Stage 6) | Document Stage 6 auth and trainer routes in `IMPLEMENTATION_PLAN.md` Stage 6 and `phase-6.md`; confirm auth method in Questions #6. | Applied to `IMPLEMENTATION_PLAN.md`; see Questions #6 |

---

## 2. Layer Table & Architecture Alignment

| # | Issue | Where | Proposed Fix | Status |
|---|---|---|---|---|
| 9 | `IMPLEMENTATION_PLAN.md` Components and Layout did not distinguish `apps/api/src/application`, `apps/api/src/{http,db}`, and `apps/api/src/main.ts` as required by `RULES.md` and `eslint.config.mjs`. | `docs/IMPLEMENTATION_PLAN.md` (Components, Layout) | Update Layout and Components to reflect `application` (ports only), `{http,db}` (delivery/persistence), and `main.ts` (composition root), plus `docs/plans/` and `changes/`. | Applied to `IMPLEMENTATION_PLAN.md` |
| 10 | `RULES.md` Ports omits ports needed by Stages 3, 4, and 6 (`Evaluator`, `SummaryWriter`, `SummaryRepository`, `ReportRepository`, `AlertRepository`, `AlertNotifier`, `ScenarioLoader`, `Clock`) while forbidding `application` from importing `@sim/ai` or `db`. | `docs/RULES.md` (Ports) vs `docs/IMPLEMENTATION_PLAN.md` (Stages 3, 4, 6) | Keep `RULES.md` untouched; define those additional port interfaces in `packages/shared` during Stages 1–6 so `apps/api/src/application` strictly obeys `eslint.config.mjs`. | Planned in `phase-1.md`..`phase-6.md` |

---

## 3. Ordering & Dependency Issues

| # | Issue | Where | Proposed Fix | Status |
|---|---|---|---|---|
| 11 | `IMPLEMENTATION_PLAN.md` Risks stated `"Log tokens and audio minutes from stage 2"`, but audio/STT/TTS is not built until Stage 5. | `docs/IMPLEMENTATION_PLAN.md` (Risks) | Log tokens and latency from Stage 2; log audio duration from Stage 5. | Applied to `IMPLEMENTATION_PLAN.md` |
| 12 | Stage 4's coercion cap (`Consent <= 2`) and Stage 2's ownership checks require `Turn.labels` persistence and a `StudentId` caller context in Stage 2 (before Stage 6 full auth). | `docs/IMPLEMENTATION_PLAN.md` (Stage 2) | Ensure Stage 2 persists `Turn.labels` in the same transaction and validates a caller `StudentId` on every session read/write, later backed by real auth in Stage 6. | Applied to `IMPLEMENTATION_PLAN.md` |

---

## 4. Untestable or Ambiguous Exit Tests

| # | Issue | Where | Proposed Fix | Status |
|---|---|---|---|---|
| 13 | Stages 0–6 exit tests lacked exact commands (`npx tsc -b`, `npx eslint .`, `npx vitest run`), concrete pass/fail thresholds, and checks for safety fallback, quote verification, 95% 3s latency, zero raw audio, and cross-student isolation. | `docs/IMPLEMENTATION_PLAN.md` (Stages table) & `CLAUDE.md` | Tighten every stage exit test in `IMPLEMENTATION_PLAN.md` and write exact commands/steps + expected results in `docs/plans/phase-0.md`..`phase-6.md`. | Applied to `IMPLEMENTATION_PLAN.md` and `phase-*.md` |

---

## 5. Contradictions & Decisions Needed ("Questions")

1. **`SafetyGate` port vs. Safety Rule #6 (`risk_of_harm`):**
   - `RULES.md` defines `SafetyGate.check(text: string): Promise<'safe' | 'distress' | 'unsure'>`, whereas Safety Rule #6 says *"If there is any risk of harm, show local emergency and crisis contacts at once."*
   - **Decision needed:** Should `SafetyGate` return `'safe' | 'distress' | 'risk_of_harm' | 'unsure'` (or `{ status, riskOfHarm }`), or should every `'distress'` stop show both the trainer contact and local emergency/crisis contacts?
2. **State & Ending rule interactions (`RULES.md`):**
   - `RULES.md` State rules list *"Offered a choice or sought consent"* (`+10` trust / `-8` agitation), while Analyser JSON also has `offered_alternative: boolean` (used for `"Agrees to an alternative"`). Should `offered_alternative: true` also apply the `+10 / -8` delta, or only `offered_choice || sought_consent`?
   - `RULES.md` Ending rules: *"At agitation 85 or more, Margaret asks to be left alone. If the next reply does not accept that, the session ends as unresolved."* If `agitation >= 85` on turn $N$ and turn $N+1$ has `accepted_refusal: true`, does it end as `Refusal respected` (even if `Agrees to shower`/`alternative` thresholds were somehow met)? And if `agitation >= 85` occurs on turn 12 (`maxTurns`), does turn 12 end immediately as `Unresolved`?
3. **Prior-session starting trust classification (`SPEC.md`):**
   - `SPEC.md` states *"Starting trust moves from 40 to 50 after a respectful session and to 30 after a coercive one."*
   - **Decision needed:** What exact rule classifies a session as respectful (`50`), coercive (`30`), or neutral (`40`) (e.g., any `coerced` turn -> `30`; non-unresolved ending with zero `coerced`/`disrespectful` turns -> `50`; `StoppedForSupport` -> unchanged `40`)?
4. **Intra-session memory (`F4`) in `PersonaContext` (`RULES.md`):**
   - `RULES.md` `PersonaWriter.reply(ctx: PersonaContext)` template shows `{trust}`, `{agitation}`, `{unlockedFacts}`, `{summary}`, `{outcome}`, without explicitly showing conversation `history`.
   - **Decision needed:** Confirm `PersonaContext` should include current-session `turns` / `history` so Margaret does not re-ask settled questions (`F4`).
5. **Voice streaming vs. `Uint8Array` port signatures (`SPEC.md` vs `RULES.md`):**
   - `RULES.md` defines `SpeechToText.transcribe(audio: Uint8Array)` and `TextToSpeech.speak(text: string): Promise<Uint8Array>`, while `SPEC.md` requires `< 3s` response start for 95% of turns.
   - **Decision needed:** Confirm whether buffered `Uint8Array` meets the 3s target in testing or if streaming variants (`AsyncIterable<Uint8Array>`) may be added to those ports if Stage 5 latency profiling requires it.
6. **Model IDs, Open Decisions & Auth (`IMPLEMENTATION_PLAN.md` vs `SPEC.md`):**
   - Confirm exact Anthropic API model IDs (`claude-haiku-5-5` and `claude-sonnet-5-6` in `IMPLEMENTATION_PLAN.md`), target timeline/context, trainer reviewer for Stage 0, and Stage 6 auth mechanism (`Student` / `Trainer` login).
   - Also note `IMPLEMENTATION_PLAN.md` asks *"Which languages come after English?"*, while `SPEC.md` fixes v1 to English only.
7. **Client `turnId` in `SPEC.md` API / Data Model:**
   - `SPEC.md` API table lists `POST /sessions/:id/turns` with `audio or text`, whereas `RULES.md` requires a client-made turn id for idempotency. Confirm adding required `turnId` to `POST /sessions/:id/turns` (stored as `Turn.id`).
