# Rules

See also: [Specification](SPEC.md) · [Implementation plan](IMPLEMENTATION_PLAN.md)

Code decides how Margaret feels, and the LLM only puts that into words. The numbers are starting values for a trainer to confirm.

## Build rules

1. The state engine is pure TypeScript with no network calls, and every rule has a unit test.
2. Validate every model output against a schema. Retry once, then fail safely.
3. Keep prompts in versioned files and rerun the labelled lines after any change.
4. Keep scenario facts and thresholds in JSON, not in code.
5. API keys stay on the server.
6. Finish a stage's exit test before starting the next.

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
