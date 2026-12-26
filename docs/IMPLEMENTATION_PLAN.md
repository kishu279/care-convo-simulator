# Implementation plan

See also: [Specification](SPEC.md) · [Rules](RULES.md)

Build in seven stages, each ending in a test you can run. Safety comes before voice, so no tester uses a version without it.

## Components

| Component | Job | Choice |
|---|---|---|
| Web client | Privacy notice, mic, playback, captions, pause/stop, report | React + TypeScript |
| API (application) | Pure use cases using ports only (`StartSession`, `SubmitTurn`, etc.) | TypeScript (`apps/api/src/application`) |
| API (delivery & root) | Express HTTP routes, auth, composition root (`main.ts`) | Node + Express |
| Speech to text | In-memory audio to transcript (no raw audio kept) | Deepgram Nova-3 |
| Safety gate | Detects distress / risk of harm; fails to `unsure` | Phrase rules + claude-haiku-5-5 |
| Turn analyser | Labels behaviour as JSON | claude-haiku-5-5 |
| State engine | Trust, agitation, unlocks, endings, lifecycle state machine | Plain TypeScript (`@sim/engine`) |
| Persona generator | Margaret's reply | claude-sonnet-5-6 |
| Text to speech | Margaret's voice | Cartesia Sonic 3 |
| Storage | Sessions, turns, summaries, reports, alerts (atomic tx) | Postgres + Prisma |
| Evaluator | Scores with quoted student evidence | claude-sonnet-5-6 |
| Trainer handoff | Alert row, email, dashboard, emergency/crisis contacts | Dashboard row + email |

The speech to text, LLM, text to speech chain gives a transcript you can check and score, at the cost of some delay. External calls use a timeout and at most one retry.

## Turn loop

1. Student holds the talk button and speaks (or submits text) with a client-made `turnId`.
2. API checks ownership, rejects a concurrent in-flight turn (`HTTP 409`), and returns prior result if `turnId` was already applied.
3. If audio, speech is transcribed in memory (never persisted).
4. Safety gate runs. On `distress` (or risk of harm), stop session, alert trainer, show contacts, and end here. On error/`unsure`, pause and ask whether the student is okay.
5. Analyser labels the turn (validated against schema; 1 retry).
6. State engine updates state, unlocks, and checks endings without mutating inputs.
7. Persona generator writes Margaret's reply.
8. Reply is spoken (if voice mode), turn and new state are saved in one transaction, and `{ sessionId, turnId, latency, tokenCounts }` are logged (never transcripts, audio, or keys).

## Layout

```
apps/web                React client (imports @sim/shared only)
apps/api/src/application Use cases (imports @sim/shared, @sim/engine only)
apps/api/src/http       Express delivery routes
apps/api/src/db         Prisma repositories & migrations
apps/api/src/main.ts    Composition root (wires concrete adapters)
packages/engine         State, unlocks, endings, lifecycle (pure)
packages/ai             Safety, analyser, persona, evaluator, STT, TTS adapters
packages/shared         Types, branded IDs, Zod schemas, ports
scenarios/              margaret-shower.json, rubric & contacts config
evals/                  Labelled student lines & sample transcripts
docs/                   SPEC.md, IMPLEMENTATION_PLAN.md, RULES.md, plans/
changes/                Plan audit & phase review tracking
```

## Stages

| Stage | Build, in order | Exit test |
|---|---|---|
| 0. Content | Scenario JSON, rubric, contacts config, 20+ labelled turn lines, distress/rude lines, sample transcripts | All JSON files parse cleanly; a trainer or mentor has reviewed and approved them |
| 1. Engine | Workspace tooling, `@sim/shared` contracts/ports/schemas, `@sim/engine` pure state/unlocks/endings/lifecycle | `npx tsc -b`, `npx eslint .`, and `npx vitest run` pass with 0 network/model calls and full boundary coverage |
| 2. Text simulator | Application use cases (tested with fakes), Prisma DB + atomic tx, `409` + `turnId` idempotency, Pause/Resume/End APIs, analyser & persona adapters, text chat UI with privacy notice | `tsc`/`eslint`/`vitest` pass; labelled turn eval passes; polite and rude text runs diverge (`F1`–`F4`), `409` and `turnId` replay pass |
| 3. Safety | Safety gate (phrase rules + LLM), `unsure`/error -> `Paused` check-in, irreversible/unscored `StoppedForSupport`, `Alert` creation & trainer handoff, pause/stop/crisis UI | `tsc`/`eslint`/`vitest` pass; 100% of distress lines stop, 0% of rude practice lines stop, failed safety check pauses session |
| 4. Evaluation | Evaluator adapter, pure quote-verification & coercion cap (`Consent <= 2`), `GET /sessions/:id/report`, report page | `tsc`/`eslint`/`vitest` pass; repeat runs vary <= 1 point/area, 100% quotes match student turns, `Refusal respected` can score 4 |
| 5. Voice | Push to talk, in-memory Deepgram STT, Cartesia TTS, captions, instant one-tap Pause stopping audio/mic (`F9`), retry & text fallback | `tsc`/`eslint`/`vitest` pass; full voice session works with 0 raw audio saved, `<= 3s` audio start on >= 95% of turns, STT/TTS failure falls back to text |
| 6. Memory and polish | `<= 100`-word summaries, starting trust `50`/`30`/`40`, auth & strict student ownership, trainer alert/report dashboard (`acknowledgedBy`), scenario approval, deploy | `tsc`/`eslint`/`vitest` pass; Session #2 recalls Session #1 and adjusts trust while scoring Session #2 only; cross-student access returns 403/404; trainer acknowledges alert in deployed app |

## Scenario file

```json
{
  "id": "margaret-shower",
  "resident": { "name": "Margaret", "age": 82 },
  "opening": "I don't want to take a shower today.",
  "start": { "trust": 40, "agitation": 40 },
  "hiddenFacts": [
    { "id": "cold", "text": "The bathroom is too cold.", "unlock": { "label": "asked_reason", "minTrust": 35 } }
  ],
  "maxTurns": 12
}
```

## Risks

| Risk | Response |
|---|---|
| Analyser mislabels tone | Grow the labelled set and rerun it on every prompt change |
| Speech to text misreads accents | Test with real student voices, show captions, allow text |
| Margaret leaves character | Short replies, only unlocked facts, output check |
| Cost & latency per session | Log `{ sessionId, turnId, latency, tokenCounts }` from stage 2 and audio duration from stage 5 (never log transcripts, audio, or keys) |
| Model or voice service outage | Timeout + 1 retry on external calls; failed safety check pauses session; failed STT/TTS lets student retry or continue in text |

## Open decisions

- Is this for a hackathon, a client or your portfolio, and by when?
- Who acts as trainer and reviews the rubric?
- Which languages come after English?
