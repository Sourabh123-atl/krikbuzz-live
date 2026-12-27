# Krikbuzz Live

A mobile-first, real-time cricket match centre featuring an autonomous server-side ball simulator, live Socket.IO scoring with sequence-based reconnect replay, server-settled predictions, a PostgreSQL-backed leaderboard, moderated fan chat, and a grounded AI Match Assistant.

---

## Features

- **Autonomous Always-Live Demo Match (`demo`)**: Generates realistic cricket deliveries every 2 seconds on the backend using a PostgreSQL-backed leader lease (`SimulatorLease`), independent of browser sessions. Handles 0, 1, 2, 3, 4, 6, wides, no-balls, wickets, strike rotation, bowler rotation, 1st-to-2nd innings chases, and continuous cycle looping.
- **Zero-Gap Real-Time Delivery**: Events are committed atomically to PostgreSQL with a monotonic per-match `sequence` before broadcasting over both **native WebSockets (`/ws?matchId=demo&since=SEQ`)** and **Socket.IO**. Reconnecting clients automatically replay all missed events in strict ascending order via `/ws?matchId=demo&since=SEQ`, Socket.IO `match:subscribe`, or `GET /api/matches/demo/balls?since=SEQ` / `/api/matches/demo/events?after=SEQ`.
- **Interactive Predictions**: Server-issued prediction windows for **Next Delivery**, **Next Over Runs** (including over-bucket predictions `0-5`, `6-10`, `11+` scored `10 pts` exact / `3 pts` adjacent), and **Match Winner**, locked before outcomes are known, deduplicated per user/over, and settled automatically in the same DB transaction as the ball event.
- **Live Leaderboard**: Ranks users by points in PostgreSQL, updates over WebSockets upon settlement, highlights the signed-in fan, and displays a clean empty state before points are scored.
- **Moderated Fan Chat**: Real-time match-room chat with guest read-only browsing, authenticated posting (`fan` & `admin` roles), 280-char limits, sliding-window rate limiting (`5 messages / 10 seconds`), XSS sanitization, idempotency-key deduplication on reconnect, and AI/keyword moderation returning HTTP `422` on abuse.
- **Ask the Match & Non-Blocking AI Commentary**: Grounded Q&A backed by Gemini or Groq (`GEMINI_API_KEY` / `GROQ_API_KEY`) using a backend-computed match snapshot (answering top scorer, CRR/RRR, batters, wickets, and refusing out-of-scope questions), plus optional fire-and-forget 1-line AI ball commentary enrichment that never blocks live ball delivery.
- **Broadcast Sports UI**: Dark navy broadcast theme (`#080D18`, `#111827`, `#B8F550`, `#35C8E8`) with custom stadium/crest artwork, CREX hero scoreboard, Pro Pitch Map & Wagon Wheel, interactive Game Progress & Manhattan chart, clickable player profile modal, responsive from `360px` mobile to desktop `xl` broadcast sidebar, respecting `prefers-reduced-motion` and keyboard/screen-reader accessibility.

---

## Monorepo Structure

```text
krikbuzz-live/
├── packages/
│   └── shared/          # Shared TypeScript DTOs, Zod schemas, cricket math & commentary templates
├── apps/
│   ├── api/             # Node.js + Express + Socket.IO + Prisma + Ball Simulator
│   └── web/             # Next.js (App Router) + TypeScript + Tailwind CSS frontend
├── docker-compose.yml   # Local PostgreSQL + containerized API server
├── railway.toml         # Railway deployment config for persistent API + simulator
├── render.yaml          # Render deployment blueprint for persistent API + simulator
├── README.md
├── ARCHITECTURE.md
└── INTERVIEW_GUIDE.md
```

---

## Local Setup

### Prerequisites
- Node.js `>= 20`
- PostgreSQL `>= 15` (or Docker Desktop)

### 1. Configure Environment Variables

Copy the example environment files:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env.local
```

Key variables (see `.env.example` for full list):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Strong secret for signing session JWTs |
| `ALLOWED_ORIGINS` | Yes | Comma-separated frontend origins for CORS & Socket.IO (e.g. `http://localhost:3000`) |
| `PORT` | No | API port (default `4000`) |
| `SIMULATOR_ENABLED` | No | `true` to run the autonomous simulator on startup |
| `SIMULATOR_INTERVAL_MS` | No | Ball generation interval in ms (default `2000`) |
| `SIMULATOR_OVERS_PER_INNINGS` | No | Overs per innings for match cycles (default `20`) |
| `GEMINI_API_KEY` | Optional | Server-side Google Gemini API key for **Ask the Match** & chat moderation |
| `GROQ_API_KEY` | Optional | Server-side Groq API key (used if `GEMINI_API_KEY` is not set) |
| `REDIS_URL` | Optional | Redis connection string for multi-instance Socket.IO scaling |
| `NEXT_PUBLIC_API_URL` | Yes (web) | Public URL of the Express API |
| `NEXT_PUBLIC_WS_URL` | Yes (web) | Public URL of the Socket.IO server |

> **Enabling Real LLM Integration:** Set `GEMINI_API_KEY` (from Google AI Studio) or `GROQ_API_KEY` on the **backend** service only. Never expose AI keys via `NEXT_PUBLIC_*`. When unset, `/api/matches/demo/ask` uses the clearly labelled `deterministic-fallback` mode.

### 2. Install Dependencies, Migrate, & Seed

```bash
npm install
npm run build --workspace=@krikbuzz/shared
npm run db:generate --workspace=@krikbuzz/api
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
npm run db:seed --workspace=@krikbuzz/api
```

### 3. Run Both Apps in Development

```bash
npm run dev
```

- Frontend: `http://localhost:3000`
- Backend API & Socket.IO: `http://localhost:4000`
- Health Check: `http://localhost:4000/health`

### Optional: Run Backend + Postgres via Docker Compose

```bash
docker compose up --build
```

---

## Demo Account

Guests can watch the live match, inspect commentary/scorecards, view the leaderboard, read fan chat, and ask the AI Match Assistant without signing in.

To test predictions and fan chat immediately, use the **One-Click Demo Fan Sign In** in the Sign In modal or these credentials:
- **Email / Username:** `fan@krikbuzz.live` / `demo_fan`
- **Password:** `CricketDemo2026!`

---

## Testing

Run unit tests (`@krikbuzz/shared`) and full PostgreSQL + Express + Socket.IO integration & replay tests (`@krikbuzz/api`):

```bash
npm run build --workspace=@krikbuzz/shared
npm run build --workspace=@krikbuzz/api
npm test
```

What the automated suite verifies:
- Cricket overs formatting, CRR/RRR math, and commentary generation
- Wides & no-balls (do not consume legal balls), strike rotation, wicket replacement, innings transitions, chase wins, and continuous cycle resets on `"demo"`
- User registration, login, session validation, and input validation
- Prediction window locking, settlement, points updates, and duplicate submission prevention (`409 Conflict`)
- Chat persistence, HTML sanitization, and reconnect `idempotencyKey` deduplication
- Multi-client simultaneous Socket.IO delivery, client disconnect + 4-ball advance + reconnect replay without missing a single delivery, and real delivery latency measurement

### Observed Test & Latency Results
- `@krikbuzz/shared`: `4/4` unit tests passing (`node --test dist/**/*.test.js`)
- `@krikbuzz/api`: `4/4` PostgreSQL + Express + Socket.IO integration tests passing (`node --test dist/tests/*.test.js`)
- Measured WebSocket ball delivery latency (`serverTs` at DB commit to Socket.IO client receipt):
  - Integration harness (`5` samples): `avg = 26.6 ms`, `max = 31 ms`
  - Live running simulator (`localhost:4000`, `2` consecutive 2-second ticks): `226 ms` and `398 ms` (well below the `< 1000 ms` target)

---

## Live URLs
- **Frontend (Vercel):** `https://krikbuzz-live-tawny.vercel.app` (with `/api/*` rewrites to the persistent backend)
- **Unified Full-Stack Origin (Render — UI + REST API + Native `/ws` + Socket.IO):** `https://krikbuzz-live-7mvw.onrender.com`
- **Health Endpoint:** `https://krikbuzz-live-7mvw.onrender.com/api/health`

## API & WebSocket Reference

### REST Endpoints
- `GET  /health` & `GET /api/health` — Returns `{ status: "ok", database: "connected", demoMatch, simulatorLease, aiProvider }`
- `POST /api/auth/signup` — Register `fan` account (`{ email, password, name }`) -> returns `{ token, user }` (`Bearer` token + HTTP-only cookie)
- `POST /api/auth/register` — Register fan account (`{ username, displayName, email, password }`)
- `POST /api/auth/login` — Sign in (`{ email, password }` or `{ identifier, password }`) -> returns `{ token, user }`
- `POST /api/auth/logout` — Revoke session and clear cookie
- `GET  /api/auth/me` — Current authenticated user profile, role (`fan` | `admin`), & points
- `GET  /api/matches` — List matches for Match Center overview
- `GET  /api/matches/:id` — Full match snapshot (teams, innings, batters, bowlers, last 6 deliveries, recent balls, open prediction windows)
- `GET  /api/matches/:id/balls?since=SEQ` — Replay all deliveries strictly after `SEQ` in ascending order (`{ balls: [...] }`); also supports `?before=SEQ&limit=30` descending pagination
- `GET  /api/matches/:id/events?after=SEQUENCE` — Missed event replay after a sequence number
- `GET  /api/matches/:id/predictions` — Active cycle windows & user's prediction history
- `POST /api/matches/:id/predictions` — Submit over-bucket prediction (`{ innings, over, bucket: "0-5" | "6-10" | "11+" }`); locks when over starts; 1 per fan per over; scored `10` pts exact / `3` pts adjacent
- `POST /api/predictions` — Submit delivery/over/winner window pick (`windowId`, `selectedOption`, `idempotencyKey`)
- `GET  /api/leaderboard` & `GET /api/matches/:id/leaderboard` — Ranked predictors & current user's rank
- `GET  /api/matches/:id/chat` — Recent match-room chat history
- `POST /api/matches/:id/chat` — Post moderated chat message (`{ text }` or `{ content, idempotencyKey }`; 5 msgs/10s rate limit; HTTP `422` on abusive content)
- `POST /api/matches/:id/ask` — Ask the Match AI assistant (`{ question }` -> `{ answer, mode, computedStats }`)
- `POST /api/matches/:id/simulate` — Admin-only (`role === "admin"`, `403` otherwise) manual simulation step returning the newly persisted ball event

### Native WebSocket (`/ws`)
- Connect to `wss://<host>/ws?matchId=demo&since=<seq>` (or `ws://localhost:4000/ws?matchId=demo&since=<seq>`).
- When `since` is supplied, the server immediately replays all persisted deliveries with `sequence > since` in ascending order before streaming live deliveries.
- Every ball message is JSON with `"type": "ball"` and monotonically increasing integer `"seq"` (plus full `BallEventDTO` fields). Any live delivery committed during replay is buffered and flushed without gaps or duplicates.

### Socket.IO Events
- Client emits `match:subscribe` (`{ matchId, lastSequence }`) -> Server joins `match:{matchId}` room and emits `match:replay` (if `lastSequence > 0` and within window) or `match:snapshot`.
- Server emits `match:event` (`{ event, openWindows, serverTs }`) after every committed transaction.
- Server emits `prediction:update`, `leaderboard:update`, and `chat:message` to room subscribers.
- Client emits `client:ping` -> Server emits `server:pong` for real-time latency measurement.

---

## Deployment & Continuous Availability Guide

> **Important:** Never run the continuous ball simulator inside Vercel Serverless Functions (which terminate after each HTTP response). Host the Next.js frontend on **Vercel**, and host the persistent Node.js API + Simulator on **Railway** or **Render** alongside a managed **PostgreSQL** database.

### 1. Provision Managed PostgreSQL
- Use **Neon** (free tier), **Supabase Postgres** (free tier), or **Railway Postgres**.
- Copy the connection string into `DATABASE_URL`.

### 2. Deploy Persistent Backend (Railway or Render)
- Connect the GitHub repository; Railway uses `railway.toml` and Render uses `render.yaml` (`apps/api/Dockerfile`).
- Set environment variables: `DATABASE_URL`, `JWT_SECRET`, `ALLOWED_ORIGINS=https://your-app.vercel.app`, `SIMULATOR_ENABLED=true`, `SIMULATOR_INTERVAL_MS=2000`, and optionally `GEMINI_API_KEY` or `GROQ_API_KEY`.
- **Important for cross-origin cookies:** If frontend and backend are on different domains (e.g. `.vercel.app` and `.onrender.com`), the frontend also stores and sends the `Authorization: Bearer <token>` header automatically alongside `credentials: 'include'`, so auth works seamlessly even when browsers block third-party cookies in incognito mode!
- Run seed once after initial deploy:
  ```bash
  npm run db:seed --workspace=@krikbuzz/api
  ```

### 3. Deploy Frontend (Vercel)
- Create a Vercel project with Root Directory set to `apps/web` (Vercel auto-installs monorepo workspaces when Root Directory is `apps/web` and Build Command is `cd ../.. && npm run build --workspace=@krikbuzz/shared && npm run build --workspace=@krikbuzz/web`).
- Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to your Railway/Render backend HTTPS URL.

### Hosting Sleep Limits & Keeping Demo Online Until 31 January
- **Render Free Web Services** spin down after **15 minutes of inactivity**, which pauses the ball simulator and causes cold-start delays. Either use **Render Starter** (\$7/mo, always-on), **Railway** (free trial / Hobby \$5/mo always-on), or configure an external uptime monitor (e.g. UptimeRobot / Better Stack pinging `GET /health` every 5 minutes — note that Render Free allows 750 free instance-hours/month, enough for 1 always-awake service per calendar month if kept pinged, though a paid Hobby/Starter tier avoids spin-down entirely).
- **Neon / Supabase Free Postgres** projects remain active through January as long as the simulator queries PostgreSQL every 2 seconds (keeping compute active; monitor monthly compute-hour quotas on Neon free tier or use Railway/Render Postgres).

---

## Known Limitations
- Single-instance Socket.IO uses an in-memory event bus (`realtimeBus`); horizontal multi-replica scaling requires enabling the documented Redis adapter (`REDIS_URL`).
- Commentary uses deterministic broadcast templates rather than per-ball LLM calls to avoid latency spikes and API costs at 2-second delivery intervals.
- Match fixtures and players are seeded fictional T20 squads rather than a paid live cricket data feed.
