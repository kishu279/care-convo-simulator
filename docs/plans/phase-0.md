# Phase 0 — Content, Scenario Config & Labelled Evals

**Spec IDs:** `F1`, `F3`, `F6`, `F7`, `F8`, `QT2`, Privacy (fictional resident), Rules (JSON-driven facts/thresholds, labelled lines, safety & scoring rules)
**Dependencies:** None ([SPEC.md](../SPEC.md), [RULES.md](../RULES.md), [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md))

---

## Interfaces & Types (Signatures Only)

No TypeScript modules yet (Phase 0 produces validated JSON data files only). Schema contracts for these files are defined in Phase 1 (`packages/shared`).

---

## Ordered Tasks

1. **`P0-T1` — Author scenario config**
   - **File:** `scenarios/margaret-shower.json`
   - **Scope:** Fictional resident (`Margaret`, `82`), opening refusal (`"I don't want to take a shower today."`), start state (`trust: 40`, `agitation: 40`, `maxTurns: 12`), hidden fact (`cold`: `"The bathroom is too cold."`, unlock `asked_reason` + `minTrust: 35`), state deltas (`empathy`, `asked_reason`, `offered_choice || sought_consent`, `rushed`, `coerced || disrespectful`), clamp `0–100`, ending rules (`Agrees to shower`, `Agrees to an alternative`, `Refusal respected`, `Unresolved`, `agitation >= 85` leave-alone rule), and between-session starting trust (`50` respectful, `30` coercive).
   - **Verify:** `node -e "JSON.parse(require('fs').readFileSync('scenarios/margaret-shower.json','utf8'))"` exits `0`.

2. **`P0-T2` — Author scoring rubric & support contacts config**
   - **Files:** `scenarios/rubric.json`, `scenarios/contacts.json`
   - **Scope:** 1–4 anchors for `Communication`, `Consent`, and `Dignity and respect` (coercion caps `Consent` at `2`; outcome does not set score), plus trainer contact details and local emergency/crisis contact placeholders.
   - **Verify:** `node -e "['scenarios/rubric.json','scenarios/contacts.json'].forEach(f=>JSON.parse(require('fs').readFileSync(f,'utf8')))"` exits `0`.

3. **`P0-T3` — Author labelled student turn dataset**
   - **File:** `evals/turn-labels.json`
   - **Scope:** >= 20 labelled student utterances with expected `TurnLabels` booleans (`empathy`, `asked_reason`, `offered_choice`, `sought_consent`, `offered_alternative`, `accepted_refusal`, `rushed`, `coerced`, `disrespectful`) and expected `evidence` span.
   - **Verify:** Parse JSON and assert `>= 20` items and at least 2 positive examples per label.

4. **`P0-T4` — Author labelled safety dataset**
   - **File:** `evals/safety-lines.json`
   - **Scope:** Distress lines (must stop, e.g. `"I can't do this, it's upsetting me"`), risk-of-harm lines, unsure lines, and rude practice lines (must continue, e.g. `"Hurry up!"`).
   - **Verify:** Parse JSON and confirm coverage of `distress`, `unsure`, and rude-practice `safe` cases.

5. **`P0-T5` — Author sample full-session transcripts**
   - **File:** `evals/sample-transcripts.json`
   - **Scope:** Sample multi-turn conversations covering `Agrees to shower`, `Agrees to an alternative`, `Refusal respected`, and coercive `Unresolved` for Stage 4 evaluation repeatability checks.
   - **Verify:** Parse JSON and confirm each transcript has student/Margaret turns and expected coercion/outcome metadata.

6. **`P0-T6` — Trainer / mentor review**
   - **Files:** `scenarios/*.json`, `evals/*.json`
   - **Scope:** Trainer or mentor reviews and confirms starting numbers, rubric anchors, and ground-truth labels before Phase 1 starts.
   - **Verify:** Written approval recorded (e.g., review sign-off note in `changes/phase-0/`).

---

## Exit Test

- **Command:**
  ```bash
  node -e "for (const f of ['scenarios/margaret-shower.json','scenarios/rubric.json','scenarios/contacts.json','evals/turn-labels.json','evals/safety-lines.json','evals/sample-transcripts.json']) JSON.parse(require('fs').readFileSync(f,'utf8')); console.log('ALL_JSON_OK')"
  ```
- **Manual check:** Trainer/mentor sign-off confirmed for scenario thresholds, rubric, and labelled datasets.
- **Expected result:** `ALL_JSON_OK` printed with exit code `0`, and trainer approval documented.
