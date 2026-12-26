# Phase 5 — Voice Pipeline (Push-to-Talk, STT, TTS, Captions & Fallback)

**Spec IDs:** `F1` (opening line spoken + captioned), `F9` (one tap stops audio and recording), `QT1` (<= 3s reply start for 95% of turns), `QT4` (retry or continue in text on voice failure), API (`POST /sessions`, `POST /sessions/:id/turns` audio), Privacy rule (no raw audio stored), Logging rule (audio duration, never audio/transcripts)
**Dependencies:** Phase 3 (Safety Gate active before voice!), Phase 4 (Full text + evaluation loop working)

---

## Interfaces & Types (Signatures Only)

```ts
// packages/shared/src/ports.ts (already defined; confirm signatures)
export interface SpeechToText { transcribe(audio: Uint8Array): Promise<string>; }
export interface TextToSpeech { speak(text: string): Promise<Uint8Array>; }

// packages/shared/src/api.ts (additions for voice responses)
export interface StartSessionResponse { readonly sessionId: SessionId; readonly openingLine: string; readonly audioBase64?: string; readonly status: SessionStatus; }
export interface SubmitTurnResponse { readonly turnId: TurnId; readonly transcript: string; readonly reply?: string; readonly audioBase64?: string; readonly status: SessionStatus; readonly voiceWarning?: 'tts_unavailable'; }
```

---

## Ordered Tasks

1. **`P5-T1` — Deepgram STT & Cartesia TTS adapters (`@sim/ai`)**
   - **Files:** `packages/ai/src/stt-deepgram.ts`, `packages/ai/src/tts-cartesia.ts`, `packages/ai/src/voice-adapters.test.ts`
   - **Scope:** Implement `SpeechToText` (Deepgram Nova-3) and `TextToSpeech` (Cartesia Sonic 3) operating strictly on in-memory `Uint8Array` buffers (zero disk/DB writes), with timeout + max 1 retry and keep-alive HTTP connections.
   - **Verify:** Unit tests with mocked HTTP pass; contract tests verify live credentials outside normal CI.

2. **`P5-T2` — Voice support in `StartSession`, `SubmitTurn` & HTTP routes (`apps/api`)**
   - **Files:** `apps/api/src/application/start-session.ts`, `apps/api/src/application/submit-turn.ts`, `apps/api/src/application/voice-turn.test.ts`, `apps/api/src/http/session-routes.ts`, `apps/api/src/main.ts`
   - **Scope:** Write failing tests with fake STT/TTS first. `StartSession` speaks opening line (`F1`); `SubmitTurn` transcribes `audio` via `SpeechToText` before `SafetyGate`, skips `TextToSpeech` when paused/stopped, returns typed fallback warning if `TTS` fails (allowing captions-only continuation), and returns typed retry error if `STT` fails (`QT4`). Log `audioDurationMs` and `latencyMs` only.
   - **Verify:** `npx vitest run apps/api` passes; confirm zero audio bytes written to disk or DB.

3. **`P5-T3` — Push-to-Talk UI, Captions, Instant Pause & Text Fallback (`apps/web`)**
   - **Files:** `apps/web/src/hooks/useVoiceRecorder.ts`, `apps/web/src/hooks/useAudioPlayer.ts`, `apps/web/src/components/PushToTalkButton.tsx`, `apps/web/src/components/ChatSession.tsx`
   - **Scope:** Hold-to-talk capture (`MediaRecorder`), audio playback, student + Margaret captions, instant one-tap **Pause** (`F9` — immediately stops `MediaRecorder` stream tracks + audio playback, then calls `/pause`), and seamless retry / text-input fallback on mic, STT, or TTS failure (`QT4`).
   - **Verify:** UI tests confirm Pause halts recording & playback synchronously and fallback switches to text input.

4. **`P5-T4` — End-to-end latency benchmark & tuning**
   - **Files:** `packages/ai/evals/voice-latency-bench.ts`
   - **Scope:** Measure `PTT release -> Margaret first audio ready` across 20 voice turns; tune connection reuse, audio encoding, and prompt brevity to hit `<= 3s` for >= 95% of turns (`QT1`).
   - **Verify:** Benchmark reports p95 `<= 3000ms` (at least 19/20 turns `<= 3s`).

---

## Exit Test

- **Commands:**
  ```bash
  npx tsc -b && npx eslint . && npx vitest run
  ```
- **Voice & Latency Verification:**
  1. Complete a full voice session end-to-end (opening audio -> PTT turns -> ending -> report) and verify zero raw audio files or blobs exist in DB or filesystem.
  2. Run 20-turn latency benchmark: `>= 95%` of turns start replying within `3.0 seconds` (`QT1`).
  3. Tap Pause during active recording and during Margaret playback: audio/mic stop immediately (`F9`).
  4. Simulate STT failure and TTS failure: student can retry or continue in text (`QT4`).
