# Krikbuzz Live

A mobile-first, real-time cricket match centre featuring an autonomous server-side ball simulator, live Socket.IO scoring with sequence-based reconnect replay, server-settled predictions, a PostgreSQL-backed leaderboard, moderated fan chat, and a grounded AI Match Assistant.

---

## Features

- **Autonomous Always-Live Demo Match (`demo`)**: Generates realistic cricket deliveries every 2 seconds on the backend using a PostgreSQL-backed leader lease (`SimulatorLease`), independent of browser sessions. Handles 0, 1, 2, 3, 4, 6, wides, no-balls, wickets, strike rotation, bowler rotation, 1st-to-2nd innings chases, and continuous cycle looping.
- **Zero-Gap Real-Time Delivery**: Events are committed atomically to PostgreSQL with a monotonic per-match `sequence` before broadcasting over Socket.IO. Reconnecting clients automatically replay all missed events via `match:subscribe` (`lastSequence`) or `GET /api/matches/demo/events?after=SEQUENCE`.
- **Interactive Predictions**: Server-issued prediction windows for **Next Delivery**, **Next Over Runs**, and **Match Winner**, locked before outcomes are known, deduplicated per user/window, and settled automatically in the same DB transaction as the ball event.
- **Live Leaderboard**: Ranks users by points in PostgreSQL, updates over WebSockets upon settlement, highlights the signed-in fan, and displays a clean empty state before points are scored.
- **Moderated Fan Chat**: Real-time match-room chat with guest read-only browsing, authenticated posting, 280-char limits, sliding-window rate limiting, XSS sanitization, idempotency-key deduplication on reconnect, and AI/keyword moderation.
- **Ask the Match AI Assistant**: Grounded Q&A backed by Gemini or Groq (`GEMINI_API_KEY` / `GROQ_API_KEY`) using a backend-computed match snapshot, with a clearly labelled deterministic match-statistics fallback when no API key is configured.
- **Broadcast Light UI**: Responsive from `360px` mobile (sticky bottom nav, swipeable match panels, compact scoreboard) to desktop multi-column broadcast layout, respecting `prefers-reduced-motion` and keyboard/screen-reader accessibility.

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

## API & WebSocket Reference

### REST Endpoints
- `GET  /health` — DB status, simulator lease state, AI provider mode, latest `demo` sequence
- `POST /api/auth/register` — Register fan account (sets HTTP-only session cookie + returns bearer token)
- `POST /api/auth/login` — Sign in with username/email + password
- `POST /api/auth/logout` — Revoke session and clear cookie
- `GET  /api/auth/me` — Current authenticated user profile & points
- `GET  /api/matches` — List matches for Match Center overview
- `GET  /api/matches/demo` — Full match snapshot (teams, innings, batters, bowlers, last 6 deliveries, recent balls, open prediction windows)
- `GET  /api/matches/demo/balls?before=SEQ&limit=30` — Paginated older ball commentary
- `GET  /api/matches/demo/events?after=SEQUENCE` — Missed event replay after a sequence number
- `GET  /api/matches/demo/predictions` — Active cycle windows & user's prediction history
- `POST /api/predictions` — Submit prediction (`windowId`, `selectedOption`, `idempotencyKey`)
- `GET  /api/leaderboard` — Ranked predictors & current user's rank
- `GET  /api/matches/demo/chat` — Recent match-room chat history
- `POST /api/matches/demo/chat` — Post moderated chat message (`content`, `idempotencyKey`)
- `POST /api/matches/demo/ask` — Ask the Match AI assistant (`question`)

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
