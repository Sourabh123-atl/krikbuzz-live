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
- **How it works:** Every `BallEvent` has a strictly monotonic `sequence` per match (`@@unique([matchId, sequence])`).
- **Native WebSocket (`/ws?matchId=demo&since=<seq>`):** Upon upgrade, the socket registers a per-connection buffer queue before querying PostgreSQL for `sequence > since ORDER BY sequence ASC`. It sends every missed delivery as `{ type: "ball", seq, ... }`, drains only buffered live balls with `seq > lastSentSeq`, and then transitions to direct live fan-out. That buffer bridge closes the subtle race condition where a ball commits *during* the replay SQL query.
- **Socket.IO & REST Backfill:** Socket.IO clients emit `match:subscribe` with `{ matchId, lastSequence }`, and REST clients call `GET /api/matches/demo/balls?since=lastSeq` or `/events?after=lastSeq`.

### D. Server-Authoritative Prediction Windows & Over-Bucket Scoring (`apps/api/src/services/predictionService.ts`)
- **Preventing cheating & late picks:** `NEXT_DELIVERY` opens for `targetSequence = currentSeq + 3` and locks at `currentSeq + 2`. Over-bucket predictions (`0-5`, `6-10`, `11+`) lock as soon as any delivery for that over exists or the over begins, and award **10 pts** for an exact match and **3 pts** for an adjacent bucket (`0-5` ↔ `6-10` ↔ `11+`).
- **Preventing duplicate points:** `Prediction` has `@@unique([windowId, userId])` and `idempotencyKey @unique`, preventing race-condition double clicks or double submissions.

### E. Grounded AI Assistant (`apps/api/src/services/aiService.ts`)
- **Avoiding LLM hallucinations:** Rather than asking an LLM to calculate run rates from raw text, `computeGroundedMatchStats()` computes CRR, RRR, runs in the last 2 overs, active batter strike rates, and last wicket in TypeScript, then sends that structured JSON snapshot to Gemini or Groq with a strict grounding prompt.
- **Resilience:** If `GEMINI_API_KEY` / `GROQ_API_KEY` are unset or time out (8s `AbortController`), it cleanly falls back to `buildDeterministicAnswer()`.

### F. Cross-Origin Auth Reliability (`apps/api/src/services/authService.ts`, `apps/web/src/lib/api.ts`)
- **Problem:** When the frontend is on Vercel (`*.vercel.app`) and the backend is on Railway/Render, Safari and Chrome Incognito often block third-party cookies.
- **Solution:** Auth endpoints set an `httpOnly` cookie **and** return a signed token backed by the PostgreSQL `Session` table (`tokenHash`), which `apiFetch` sends via `Authorization: Bearer` when cookies are unavailable.

---

## 3. Common Follow-Up Questions

1. **"What breaks first at 100,000 concurrent fans, and how would you scale it?"**
   - **First bottleneck:** Single-process Node.js Socket.IO/`/ws` file descriptors, event-loop serialization on 100k `JSON.stringify` + `ws.send` calls per ball, and Postgres snapshot/replay read spikes when thousands reconnect simultaneously after a network blip.
   - **Scaling plan:** Keep one simulator leader per match (`SimulatorLease`), introduce **Redis Pub/Sub (`@socket.io/redis-adapter` + Redis channels for `/ws`)** across stateless WebSocket edge pods, pre-serialize each ball JSON buffer once per match pod, cache the latest `MatchSnapshotDTO` and last 100 balls in Redis to eliminate Postgres reconnect storms, and partition `BallEvent` by `matchId`.
2. **"Why didn't you run the simulator on Vercel?"**
   - Vercel functions are serverless and ephemeral—they freeze or terminate after returning an HTTP response and cannot hold a reliable 2-second loop or persistent WebSocket connections.
3. **"How do you stop the AI from inventing stats, and why doesn't AI commentary block the live feed?"**
   - **Anti-hallucination:** `computeGroundedMatchStats()` computes CRR, RRR, top scorer, best bowler, last wicket, and recent deliveries in TypeScript directly from PostgreSQL, passes that read-only JSON context to the LLM with a strict refusal instruction for out-of-scope questions, and uses a deterministic stats fallback when offline.
   - **Non-blocking commentary:** Every ball commits with a synchronous 1-line broadcast template so live fan-out stays `<100ms`, while `enrichBallCommentaryAsync` runs fire-and-forget after broadcast when `GEMINI_API_KEY` or `GROQ_API_KEY` is configured.
