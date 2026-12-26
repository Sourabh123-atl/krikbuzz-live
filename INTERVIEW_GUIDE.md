# Krikbuzz Live — Interview Preparation Guide

Use this guide to walk through the architecture, code structure, and engineering trade-offs cleanly in a technical interview.

---

## 1. Elevator Pitch (30 Seconds)
"Krikbuzz Live is a real-time cricket match centre built as a TypeScript monorepo with Next.js on the frontend, Express + Socket.IO on the backend, and PostgreSQL with Prisma as the source of truth. A persistent server-side simulator generates a delivery every 2 seconds under a database lease lock, commits the score, ball event, and prediction settlements in a single atomic transaction, and broadcasts sequence-numbered events so reconnecting clients never miss a ball."

---

## 2. Key Engineering Decisions & Where They Live in Code

### A. Why PostgreSQL is the Single Source of Truth (`apps/api/src/services/ballSimulator.ts`)
- **Problem:** If a real-time app mutates scores in memory and writes to the DB asynchronously, a crash or reconnect leaves clients out of sync with persisted history.
- **Solution:** `stepMatchSimulation()` runs inside `prisma.$transaction(..., { isolationLevel: 'Serializable' })`. It updates `Innings`, `InningsPlayerStat`, `Match.latestSequence`, inserts `BallEvent` (`@@unique([matchId, sequence])`), and locks/settles `PredictionWindow` rows together. `realtimeBus.emitMatchUpdate()` is only invoked **after** the transaction commits.

### B. Preventing Duplicate Simulator Runs (`SimulatorLease`)
- **Problem:** Deploying two backend containers or restarting during rolling deploys could cause two timers to bowl conflicting balls at the same time.
- **Solution:** `BallSimulator.tryAcquireLease()` performs an atomic conditional update on `SimulatorLease` (`key = "demo"`). Only the instance holding a non-expired lease can step the simulation.

### C. Zero-Gap Reconnect & Replay (`apps/api/src/socket/setupSocket.ts`, `apps/web/src/components/useLiveMatch.ts`)
- **How it works:** Every `BallEvent` has a strictly monotonic `sequence` per match.
- The frontend stores `lastSequenceRef.current`. When Socket.IO reconnects, it emits `match:subscribe` with `{ matchId, lastSequence }`.
- The server queries `BallEvent` where `sequence > lastSequence` and emits `match:replay`.
- Additionally, if a live `match:event` arrives with a sequence gap (`seq > lastSeq + 1`), the frontend calls `GET /api/matches/demo/events?after=lastSeq` to backfill missed balls.

### D. Server-Authoritative Prediction Windows (`apps/api/src/services/predictionService.ts`)
- **Preventing cheating & late picks:** `NEXT_DELIVERY` opens for `targetSequence = currentSeq + 3` and locks at `currentSeq + 2` (before the delivery is generated). `NEXT_OVER` locks at the end of the preceding over.
- **Preventing duplicate points:** `Prediction` has `@@unique([windowId, userId])` and `idempotencyKey @unique`, preventing race-condition double clicks from awarding double points.

### E. Grounded AI Assistant (`apps/api/src/services/aiService.ts`)
- **Avoiding LLM hallucinations:** Rather than asking an LLM to calculate run rates from raw text, `computeGroundedMatchStats()` computes CRR, RRR, runs in the last 2 overs, active batter strike rates, and last wicket in TypeScript, then sends that structured JSON snapshot to Gemini or Groq with a strict grounding prompt.
- **Resilience:** If `GEMINI_API_KEY` / `GROQ_API_KEY` are unset or time out (8s `AbortController`), it cleanly falls back to `buildDeterministicAnswer()`.

### F. Cross-Origin Auth Reliability (`apps/api/src/services/authService.ts`, `apps/web/src/lib/api.ts`)
- **Problem:** When the frontend is on Vercel (`*.vercel.app`) and the backend is on Railway/Render, Safari and Chrome Incognito often block third-party cookies.
- **Solution:** Auth endpoints set an `httpOnly` cookie **and** return a signed token backed by the PostgreSQL `Session` table (`tokenHash`), which `apiFetch` sends via `Authorization: Bearer` when cookies are unavailable.

---

## 3. Common Follow-Up Questions

1. **"How would you scale this to 100,000 concurrent fans?"**
   - Keep one simulator leader per match (sharded lease), add Redis with `@socket.io/redis-adapter` so multiple Node WebSocket pods fan out `match:event` across pods, and cache the latest `MatchSnapshotDTO` in Redis to offload `GET /api/matches/demo` snapshot reads from PostgreSQL.
2. **"Why didn't you run the simulator on Vercel?"**
   - Vercel functions are serverless and ephemeral—they freeze or terminate after returning an HTTP response and cannot hold a reliable 2-second loop or persistent Socket.IO connections.
3. **"Why deterministic commentary templates instead of calling Gemini on every ball?"**
   - A 2-second cadence is 30 balls/minute; calling an external LLM per ball adds 500–1500ms latency variance, rate-limit risk, and cost. Templates keep delivery latency consistently well under 100ms, while reserving LLM calls for `Ask the Match` and optional chat moderation.
