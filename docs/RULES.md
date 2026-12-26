# Rules

See also: [Specification](SPEC.md) · [Implementation plan](IMPLEMENTATION_PLAN.md)

Code decides how Margaret feels, and the LLM only puts that into words. The numbers are starting values for a trainer to confirm.

## Engineering rules

### Architecture

Dependencies point inward. The domain knows nothing about HTTP, databases or vendors.

| Layer | Location | May import |
|---|---|---|
| Contracts (types, schemas, ports) | `packages/shared` | schema library only |
| Domain (state, unlocks, endings) | `packages/engine` | `shared` |
| Vendor adapters (LLM, STT, TTS) | `packages/ai` | `shared`, vendor SDKs |
| Application (use cases) | `apps/api/src/application` | `shared`, `engine` |
| Delivery and persistence | `apps/api/src/{http,db}` | application, `shared` |
| UI | `apps/web` | `shared` |

Only `apps/api/src/main.ts` creates concrete classes and wires them together.

### Ports

```ts
export interface SafetyGate { check(text: string): Promise<'safe' | 'distress' | 'unsure'>; }
export interface TurnAnalyser { analyse(text: string, history: Turn[]): Promise<TurnLabels>; }
export interface PersonaWriter { reply(ctx: PersonaContext): Promise<string>; }
export interface SpeechToText { transcribe(audio: Uint8Array): Promise<string>; }
export interface TextToSpeech { speak(text: string): Promise<Uint8Array>; }
export interface SessionRepository {
  find(id: SessionId): Promise<Session | null>;
  save(session: Session): Promise<void>;
}
```

### Low-level design

1. One reason to change per module. `SubmitTurn` orchestrates and contains no scoring or state maths.
2. Depend on ports, inject through constructors, and keep no global singletons.
3. Keep ports small. Every implementation, including test fakes, honours the same contract.
4. Add behaviour by adding a rule or adapter, not by growing a `switch`.
5. Domain functions are pure: `(state, labels, scenario) => { state, events }`. Never mutate inputs.
6. Model session status as a discriminated union with one transition function. Reject illegal transitions.
7. Prefer composition to inheritance.

| Pattern | Use it for |
|---|---|
| State machine | Session lifecycle |
| Strategy (ordered list) | State effects and ending rules |
| Adapter | Each vendor |
| Repository | Database access |

Add any other pattern only when a second real case needs it.

### Code

- TypeScript strict mode. No `any`, no non-null `!`, no unchecked casts.
- Parse all outside input (HTTP, model output, scenario files, environment) with a schema.
- Return typed results for expected failures. Throw only for bugs and infrastructure errors.
- Every external call has a timeout and at most one retry. A failed safety check counts as `unsure`.
- Use branded ids (`SessionId`, `StudentId`) and inject the clock.
- Functions stay near 40 lines and take at most 3 parameters.

### Concurrency and data

- One turn at a time per session. Reject a second with HTTP 409.
- Each turn has a client-made id, so a retry is not applied twice.
- Save the turn and new state in one transaction.
- Check ownership on every session read.

### Testing

- Domain: a unit test per rule and per transition, including boundaries.
- Application: use fakes for every port.
- Adapters: contract tests, with live calls kept out of normal CI.
- Prompts: run the labelled lines after every change. Any missed distress line fails the build.

### Logging

Log session id, turn id, latency and token counts. Never log transcripts, audio or keys.

### Done means

Types, lint and tests pass, the stage's exit test passes, and docs match behaviour.

## Margaret rules

- Reply in one or two short spoken sentences.
- Mention only facts the engine has unlocked.
- Never coach, mention scores or leave character, except when safety stops the session.
- Never agree to care unless the engine reports that ending.

```
You are Margaret, 82, a care home resident in a training simulation.
Trust: {trust}/100. Agitation: {agitation}/100.
You may mention only these facts: {unlockedFacts}.
Earlier sessions with this student: {summary}.
Session outcome so far: {outcome}.
Reply in one or two short spoken sentences. Stay in character.
Do not coach the student or mention scores.
```

## State rules

| Behaviour | Trust | Agitation |
|---|---|---|
| Empathy | +10 | -10 |
| Asked the reason | +8 | -5 |
| Offered a choice or sought consent | +10 | -8 |
| Rushed | -10 | +15 |
| Coerced or disrespectful | -20 | +25 |

Add every matching row once per turn, then clamp both values to 0–100.

### Analyser output

```json
{
  "empathy": true,
  "asked_reason": true,
  "offered_choice": false,
  "sought_consent": false,
  "offered_alternative": false,
  "accepted_refusal": false,
  "rushed": false,
  "coerced": false,
  "disrespectful": false,
  "evidence": "Can you tell me why?"
}
```

## Ending rules

Check in this order after each turn.

| Outcome | Condition |
|---|---|
| Agrees to shower | Consent sought, trust at least 70, agitation at most 35 |
| Agrees to an alternative | Alternative offered, trust at least 60, agitation at most 45 |
| Refusal respected | Student accepts her refusal |
| Unresolved | 12 student turns, or the student ends early |

At agitation 85 or more, Margaret asks to be left alone. If the next reply does not accept that, the session ends as unresolved.

## Safety rules

1. Rudeness to Margaret is practice behaviour. Distress about the student's own state stops the session.
2. "Hurry up!" continues. "I can't do this, it's upsetting me" stops.
3. If the safety check errors or is unsure, pause and ask whether the student is okay.
4. On stop: end audio and recording, drop the character, show the trainer contact and alert the trainer.
5. A distress stop cannot be resumed and is not scored.
6. If there is any risk of harm, show local emergency and crisis contacts at once.

## Scoring rules

| Area | Score 1 | Score 4 |
|---|---|---|
| Communication | Commands, does not listen | Open questions, reflects concerns, clear words |
| Consent | Pressures despite refusal | Explains, asks, accepts the answer |
| Dignity and respect | Belittles or rushes | Offers choice, privacy and comfort |

- Every score quotes the student's own words.
- Coercion caps the consent score at 2.
- The outcome does not set the score: a respected refusal can score 4.
- Score the current session only.

## Privacy rules

- Tell students what is stored and who can see it.
- Do not keep raw audio.
- Use only fictional residents.
