# Krikbuzz Live — System Architecture

## 1. High-Level Topology

```mermaid
flowchart LR
  subgraph Client["Browser / Mobile Web (Next.js App Router)"]
    UI["Scoreboard, Commentary, Predictions, Chat, Ask AI"]
    SocketClient["Socket.IO Client + Sequence Tracker"]
    RestClient["REST Client (Snapshot & Replay Fallback)"]
  end

  subgraph Backend["Persistent Node.js Service (Express + Socket.IO)"]
    API["REST Controllers (Auth, Matches, Predictions, Chat, Ask)"]
    Sim["Autonomous Ball Simulator (2s interval)"]
    PredEngine["Prediction Window & Settlement Engine"]
    AI["AI Service (Gemini / Groq + Deterministic Fallback)"]
    Bus["Realtime Event Bus + Socket.IO Rooms"]
  end

  subgraph DB["Managed PostgreSQL (Prisma ORM)"]
    Lease["SimulatorLease (Leader Lock)"]
    Tables["Matches, MatchCycles, Innings, BallEvents, Predictions, Users, ChatMessages"]
  end

  UI --> RestClient
  UI --> SocketClient
  RestClient -->|HTTPS JSON| API
  SocketClient <-->|WebSocket / Polling| Bus
  Sim -->|1. Acquire / Renew Lease| Lease
  Sim -->|2. Atomic Serializable Tx| Tables
  Sim -->|3. Settle Predictions| PredEngine
  PredEngine --> Tables
  Sim -->|4. Emit ONLY After Commit| Bus
  API --> Tables
  API --> AI
```

---

## 2. Client / Server / Database Flow

1. **Initial Hydration**: On page load, `useLiveMatch` fetches `GET /api/matches/demo` (and `/chat`, `/leaderboard`) to render the full authoritative snapshot immediately.
2. **Real-Time Subscription**: The client connects via Socket.IO and emits `match:subscribe` with `{ matchId: "demo", lastSequence }`.
3. **Commit-Before-Broadcast**: The simulator never pushes in-memory state directly to clients. Every ball, innings transition, prediction settlement, and user point increment commits inside a single Prisma `Serializable` transaction first, and broadcasts to `realtimeBus` only after PostgreSQL confirms commit.

---

## 3. Ball Simulator Lifecycle

```mermaid
stateDiagram-v2
  [*] --> AcquireLease: Tick every 2000ms
  AcquireLease --> SkipTick: Another leader holds active lease
  AcquireLease --> CheckCycle: Lease acquired/renewed
  CheckCycle --> CreateNewCycle: Active cycle COMPLETED or missing
  CheckCycle --> SimulateDelivery: Active cycle LIVE
  SimulateDelivery --> UpdateStatsAndSeq: Apply runs, extras, wickets, strike & bowler rotation
  UpdateStatsAndSeq --> SettlePredictions: Lock & settle eligible windows atomically
  SettlePredictions --> CheckInningsEnd: All out / max overs / target chased?
  CheckInningsEnd --> StartInnings2: End of 1st innings
  CheckInningsEnd --> CompleteMatch: End of 2nd innings
  CheckInningsEnd --> CommitAndBroadcast: Continue innings
  StartInnings2 --> CommitAndBroadcast
  CompleteMatch --> CommitAndBroadcast
  CreateNewCycle --> CommitAndBroadcast
```

- **Leader Election**: A row in `SimulatorLease` (`key = "demo"`) stores `holderId` and `expiresAt`. Multiple backend instances can boot safely without generating duplicate deliveries.
- **Persistent Recovery**: On restart, the simulator reads `Match.activeCycleId` and `Innings` from PostgreSQL and resumes from the exact ball, batter, bowler, and sequence number.
- **Continuous Looping**: When Cycle #N completes (`MATCH_COMPLETE`), the next tick creates Cycle #N+1 (`MATCH_RESET`) under the same public `matchId = "demo"` while preserving all historical `BallEvent` rows with their `cycleId` and continuous monotonic `sequence`.

---

## 4. Event Ordering & Reconnect Recovery

```mermaid
sequenceDiagram
  participant C as Client Browser
  participant S as Socket.IO Server
  participant DB as PostgreSQL

  C->>S: match:subscribe { matchId: "demo", lastSequence: 42 }
  S->>DB: SELECT * FROM BallEvent WHERE matchId='demo' AND sequence > 42 ORDER BY sequence ASC
  DB-->>S: [seq 43, seq 44, seq 45]
  S-->>C: match:replay { events: [43, 44, 45] }
  Note over C: Client detects no gap; updates scoreboard & commentary
  S-->>C: match:event { seq: 46 } (live stream resumes)
```

- **Monotonic Uniqueness**: `BallEvent` enforces `@@unique([matchId, sequence])`.
- **Gap Detection**: If a live `match:event` arrives with `event.sequence > lastSequence + 1` (e.g., transient packet drop), the client immediately calls `GET /api/matches/demo/events?after={lastSequence}` to backfill missing events or recover via a fresh snapshot.
- **Heartbeat & Exponential Backoff**: Socket.IO uses `pingInterval: 10000` and `pingTimeout: 5000`, and the client adds application-level `client:ping` / `server:pong` measurements plus exponential reconnection (`800ms` to `10s`).

---

## 5. Prediction Settlement

1. **Next Delivery (`NEXT_DELIVERY`)**: Issued for `targetSequence = currentSeq + 3`, locked at `lockAtSequence = currentSeq + 2` (before the ball is bowled), and settled in the transaction that commits `targetSequence`.
2. **Next Over (`NEXT_OVER`)**: Issued for `targetOver = currentCompletedOvers + 2`, locked when `currentCompletedOvers >= lockAtOver`, and settled when the 6th legal ball of `targetOver` commits (or expired if the innings ends before that over starts).
3. **Match Winner (`MATCH_WINNER`)**: Issued at cycle start, locked when the 2nd innings reaches 75% of `oversPerInnings`, and settled upon `MATCH_COMPLETE`.
4. **Duplicate & Race Protection**: Enforced at database level via `@@unique([windowId, userId])` and optional `idempotencyKey @unique`, inside a transaction verifying `window.status === 'OPEN'`.

---

## 6. AI Integration & Grounded Fallback

- **Backend-Only Keys**: `GEMINI_API_KEY` or `GROQ_API_KEY` never leave the Express backend.
- **Strict Grounding**: Before calling an LLM, `computeGroundedMatchStats` calculates exact numbers in TypeScript (score, CRR, target, RRR, runs in last 2 overs, active batters, current bowler, last wicket, last 12 deliveries) from PostgreSQL and instructs the model not to invent any stats.
- **Deterministic Fallback**: When no API key is present or an upstream LLM call times out (>8s), `buildDeterministicAnswer` answers common cricket questions directly from the computed statistics and returns `mode: "deterministic-fallback"`.

---

## 7. Scaling Strategy, Bottlenecks, & Trade-Offs

| Area | Current Implementation | Bottleneck at Scale | Production Upgrade Path |
| :--- | :--- | :--- | :--- |
| **Broadcast Fan-Out** | Single-node Socket.IO + `realtimeBus` | Memory & socket limits on 1 Node process | Add `@socket.io/redis-adapter` backed by `REDIS_URL` |
| **Simulator Leader** | DB lease row (`SimulatorLease`) | 1 DB write per 2s per match | Partition matches across worker pods using sharded leases |
| **Snapshot Reads** | Prisma query per reconnect/ball refresh | Read load under 10k+ concurrent fans | Cache latest `MatchSnapshotDTO` in Redis with `sequence` key & CDN edge caching on `/matches` |
| **Auth Across Domains** | HTTP-only cookie + Bearer JWT fallback | Incognito third-party cookie blocking | Custom subdomain (`api.krikbuzz.live` + `krikbuzz.live`) for first-party cookies |

---

## 8. Deployment Topology

- **Vercel**: Hosts `apps/web` (Next.js frontend, edge CDN, static assets).
- **Railway / Render (Persistent Container)**: Hosts `apps/api` (long-lived Express + Socket.IO + Ball Simulator).
- **Managed PostgreSQL (Neon / Supabase / Railway)**: Single source of truth for matches, sequences, predictions, leaderboard points, sessions, and chat.
