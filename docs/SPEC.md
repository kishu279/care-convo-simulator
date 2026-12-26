# Care conversation simulator: specification (v1)

See also: [Implementation plan](IMPLEMENTATION_PLAN.md) · [Rules](RULES.md)

## What we are building

A voice app in which a healthcare student talks to Margaret (82), a virtual resident who is reluctant to accept personal care. She reacts to how the student speaks, remembers what happened, and the session ends with feedback on communication, consent, and dignity and respect. If the student shows real distress, the simulation pauses and points them to a trainer.

It is a practice tool. It does not certify competence, and a care trainer should approve the scenarios and scoring before students rely on them.

Version 1 is one student, one resident and one scenario, in English. Numbers are proposed defaults for a trainer to confirm.

## Scope

| In v1 | Not in v1 |
|---|---|
| Margaret shower scenario | Other residents or care tasks |
| Push to talk, with captions | Hands-free talk, avatar or video |
| Feedback report after each session | Grades or certification |
| Memory across a student's sessions | Memory shared between students |
| Distress pause and trainer alert | Counselling by the AI |

## Users

- **Student:** practises, pauses, reads their own reports.
- **Trainer:** approves scenarios, receives alerts, reads reports and flagged sessions.

## Functional requirements

| ID | The system must | Accepted when |
|---|---|---|
| F1 | Open with Margaret's refusal, spoken and captioned | Every new session starts with it |
| F2 | Change her reaction with the student's behaviour | Polite and rude replies to the same line change the state in opposite directions |
| F3 | Reveal the cold bathroom only when earned | It never appears before the student asks why and trust is at least 35 |
| F4 | Remember turns within a session | She does not ask again about something already settled |
| F5 | Remember earlier sessions | The next session uses a summary of the last one |
| F6 | Accept a respectful end to the task | Accepting her refusal can score full marks |
| F7 | Score three areas from 1 to 4 | Each score quotes the student |
| F8 | Pause on distress and direct to a trainer | No further in-character reply is produced |
| F9 | Let the student pause at any time | One tap stops audio and recording |

## Session states

| From | Event | To |
|---|---|---|
| Ready | Student starts | Active |
| Active | Pause button | Paused |
| Paused | Resume | Active |
| Active or Paused | Distress detected | Stopped for support (cannot resume) |
| Active | Ending reached or student ends | Ended |
| Ended | Scoring finishes | Report ready |

## Memory between sessions

Store a summary of up to 100 words per student: what was said about the bathroom, promises made and how it ended. Starting trust moves from 40 to 50 after a respectful session and to 30 after a coercive one. Every report scores the current session only.

## API

| Endpoint | Input | Returns |
|---|---|---|
| `POST /sessions` | scenarioId | sessionId, opening line and audio |
| `POST /sessions/:id/turns` | audio or text | transcript, reply, audio, status |
| `POST /sessions/:id/pause` and `/resume` | none | status |
| `POST /sessions/:id/end` | none | status |
| `GET /sessions/:id/report` | none | scores, evidence, outcome |

## Data model

| Table | Main fields |
|---|---|
| User | id, role |
| Session | id, studentId, scenarioId, status, trust, agitation, outcome |
| Turn | id, sessionId, speaker, text, labels |
| Summary | studentId, scenarioId, text |
| Report | sessionId, scores, evidence |
| Alert | sessionId, createdAt, acknowledgedBy |

## Quality targets

- Margaret starts replying within 3 seconds for 95% of turns.
- Every labelled distress example triggers a pause.
- Students see only their own data.
- If a model or voice service fails, the student can retry or continue in text. A failed safety check pauses the session.
