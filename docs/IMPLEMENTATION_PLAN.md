# Implementation plan

See also: [Specification](SPEC.md) · [Rules](RULES.md)

Build in seven stages, each ending in a test you can run. Safety comes before voice, so no tester uses a version without it.

## Components

| Component | Job | Choice |
|---|---|---|
| Web client | Mic, playback, captions, pause, report | React + TypeScript |
| API | Sessions, turn loop, auth | Node + Express |
| Speech to text | Audio to transcript | Deepgram Nova-3 |
| Safety gate | Detects real distress | Phrase rules + claude-haiku-5-5 |
| Turn analyser | Labels behaviour as JSON | claude-haiku-5-5 |
| State engine | Trust, agitation, facts, endings | Plain TypeScript |
| Persona generator | Margaret's reply | claude-sonnet-5-6 |
| Text to speech | Margaret's voice | Cartesia Sonic 3 |
| Storage | Sessions, turns, summaries, alerts | Postgres + Prisma |
| Evaluator | Scores with quoted evidence | claude-sonnet-5-6 |
| Trainer handoff | Alert and flagged session | Dashboard row + email |

The speech to text, LLM, text to speech chain gives a transcript you can check and score, at the cost of some delay.

## Turn loop

1. Student holds the talk button and speaks.
2. Speech is transcribed.
3. Safety gate runs. If it triggers, stop here.
4. Analyser labels the turn.
5. State engine updates state and checks endings.
6. Persona generator writes the reply.
7. Reply is spoken and the turn is saved.

## Layout

```
apps/web            React client
apps/api            Express server
packages/engine     state and ending rules (pure)
packages/ai         safety, analyser, persona, evaluator
packages/shared     types and JSON schemas
scenarios/          margaret-shower.json
evals/              labelled student lines
docs/               SPEC.md, IMPLEMENTATION_PLAN.md, RULES.md
```

## Stages

| Stage | Build, in order | Exit test |
|---|---|---|
| 0. Content | Scenario JSON, rubric, 20 labelled lines, distress and rude examples | A trainer or mentor has reviewed them |
| 1. Engine | Shared types, state updates, fact unlocks, endings, unit tests | All rules pass without calling any model |
| 2. Text simulator | Session API, database, analyser, persona, text chat page | Rude and polite runs end differently |
| 3. Safety | Safety gate, pause and stop screens, trainer alert | All distress lines stop, no rude practice line does |
| 4. Evaluation | Evaluator, schema check, report page | Repeat runs differ by at most 1 point per area, quotes are real |
| 5. Voice | Push to talk, speech to text, text to speech, captions, text fallback | A full session works by voice and meets the 3 second target |
| 6. Memory and polish | Session summaries, auth, trainer view, deployment | Margaret recalls an earlier visit, students see only their own data |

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
| Cost per session | Log tokens and audio minutes from stage 2 |

## Open decisions

- Is this for a hackathon, a client or your portfolio, and by when?
- Who acts as trainer and reviews the rubric?
- Which languages come after English?
