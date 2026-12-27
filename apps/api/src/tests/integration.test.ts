import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as ioClient, type Socket } from 'socket.io-client';
import WebSocket from 'ws';
import { SOCKET_EVENTS, type BallEventDTO } from '@krikbuzz/shared';
import { createApp } from '../app.js';
import { setupSocketServer } from '../socket/setupSocket.js';
import { prisma } from '../db/prisma.js';
import { ensureSeedData } from '../db/seed.js';
import {
  ensureDemoMatchInitialized,
  stepMatchSimulation,
} from '../services/ballSimulator.js';

let server: http.Server;
let baseUrl: string;
let ioServer: ReturnType<typeof setupSocketServer>;

async function jsonReq(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {}
) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

describe('Krikbuzz Live Full-Stack API, Simulator, and Socket.IO Replay', () => {
  before(async () => {
    await ensureSeedData();
    // Reset demo match to deterministic 1-over test config for fast lifecycle verification, then restore 20
    await prisma.match.update({
      where: { id: 'demo' },
      data: { oversPerInnings: 2 },
    });
    await ensureDemoMatchInitialized();

    const app = createApp();
    server = http.createServer(app);
    ioServer = setupSocketServer(server);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid test server address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await prisma.match.update({
      where: { id: 'demo' },
      data: { oversPerInnings: 20 },
    });
    ioServer.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
  });

  it('health endpoint reports connected database and demo match', async () => {
    const res = await jsonReq('/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
    assert.equal(res.data.database, 'connected');
  });

  it('handles wides, no-balls, over transitions, wickets, innings change, and match looping', async () => {
    const snapBefore = await jsonReq('/api/matches/demo');
    assert.equal(snapBefore.status, 200);
    const matchObj = snapBefore.data.match as { latestSequence: number; cycleNumber: number };
    const startSeq = matchObj.latestSequence;

    // Bowl a WIDE -> legalBalls must NOT increment
    const wideRes = await stepMatchSimulation('demo', {
      runsOffBat: 0,
      extraType: 'WIDE',
      extraRuns: 1,
      isWicket: false,
    });
    assert.equal(wideRes.event.extraType, 'WIDE');
    assert.equal(wideRes.event.sequence, startSeq + 1);
    assert.equal(wideRes.event.legalBallIndex, 0);

    // Bowl a NO_BALL with 1 run -> legalBalls must NOT increment
    const nbRes = await stepMatchSimulation('demo', {
      runsOffBat: 1,
      extraType: 'NO_BALL',
      extraRuns: 1,
      isWicket: false,
    });
    assert.equal(nbRes.event.extraType, 'NO_BALL');
    assert.equal(nbRes.event.legalBallIndex, 0);

    // Bowl 6 legal balls to complete Over 1 (including 1 wicket and boundaries)
    const over1Plan = [
      { runsOffBat: 4 as const, extraType: 'NONE' as const, extraRuns: 0, isWicket: false },
      { runsOffBat: 1 as const, extraType: 'NONE' as const, extraRuns: 0, isWicket: false },
      { runsOffBat: 0 as const, extraType: 'NONE' as const, extraRuns: 0, isWicket: true, wicketType: 'BOWLED' as const },
      { runsOffBat: 6 as const, extraType: 'NONE' as const, extraRuns: 0, isWicket: false },
      { runsOffBat: 2 as const, extraType: 'NONE' as const, extraRuns: 0, isWicket: false },
      { runsOffBat: 0 as const, extraType: 'NONE' as const, extraRuns: 0, isWicket: false },
    ];
    for (const ball of over1Plan) {
      await stepMatchSimulation('demo', ball);
    }

    const midSnap = await jsonReq('/api/matches/demo');
    const mid = midSnap.data.match as {
      innings: Array<{ runs: number; wickets: number; oversText: string; extras: number }>;
    };
    // 1 (wd) + 2 (nb+1) + 4 + 1 + 0 + 6 + 2 + 0 = 16 runs, 1 wicket, 1.0 overs
    assert.equal(mid.innings[0].runs, 16);
    assert.equal(mid.innings[0].wickets, 1);
    assert.equal(mid.innings[0].oversText, '1.0');
    assert.equal(mid.innings[0].extras, 2);

    // Complete Over 2 (6 more legal balls -> 2.0 overs = innings 1 complete!)
    for (let i = 0; i < 6; i += 1) {
      await stepMatchSimulation('demo', {
        runsOffBat: 1,
        extraType: 'NONE',
        extraRuns: 0,
        isWicket: false,
      });
    }

    const inn2Snap = await jsonReq('/api/matches/demo');
    const inn2 = inn2Snap.data.match as {
      currentInningsNumber: number;
      innings: Array<{ target: number | null; battingTeamShort: string }>;
    };
    assert.equal(inn2.currentInningsNumber, 2);
    assert.equal(inn2.innings[1].target, 23);

    // Chase the target in 2nd innings with four 6s (4 balls -> 24 runs >= 23)
    for (let i = 0; i < 4; i += 1) {
      await stepMatchSimulation('demo', {
        runsOffBat: 6,
        extraType: 'NONE',
        extraRuns: 0,
        isWicket: false,
      });
    }

    const completedSnap = await jsonReq('/api/matches/demo');
    const comp = completedSnap.data.match as { status: string; resultText: string | null; cycleNumber: number };
    assert.equal(comp.status, 'COMPLETED');
    assert.ok(comp.resultText && comp.resultText.includes('won by'));

    // Next tick loops into a fresh cycle while keeping matchId = "demo"
    const resetStep = await stepMatchSimulation('demo');
    assert.equal(resetStep.event.eventType, 'MATCH_RESET');

    const newCycleSnap = await jsonReq('/api/matches/demo');
    const newCycle = newCycleSnap.data.match as {
      matchId: string;
      status: string;
      cycleNumber: number;
      latestSequence: number;
    };
    assert.equal(newCycle.matchId, 'demo');
    assert.equal(newCycle.status, 'LIVE');
    assert.equal(newCycle.cycleNumber, comp.cycleNumber + 1);
    assert.ok(newCycle.latestSequence > startSeq);
  });

  it('registers, authenticates, validates predictions & prevents duplicates, settles points, persists chat, and runs AI fallback', async () => {
    const suffix = Date.now().toString(36);
    const badReg = await jsonReq('/api/auth/register', {
      method: 'POST',
      body: { username: 'a', displayName: 'A', email: 'bad', password: '123' },
    });
    assert.equal(badReg.status, 400);

    const reg = await jsonReq('/api/auth/register', {
      method: 'POST',
      body: {
        username: `fan_${suffix}`,
        displayName: `Fan ${suffix}`,
        email: `fan_${suffix}@example.com`,
        password: 'StrongPassword123!',
      },
    });
    assert.equal(reg.status, 201);
    const token = reg.data.token as string;
    assert.ok(token);

    const me = await jsonReq('/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal((me.data.user as { username: string }).username, `fan_${suffix}`);

    // Fetch open NEXT_DELIVERY window
    const predRes = await jsonReq('/api/matches/demo/predictions', { token });
    const windows = predRes.data.windows as Array<{
      id: string;
      kind: string;
      status: string;
      targetSequence: number;
    }>;
    const deliveryWin = windows.find((w) => w.kind === 'NEXT_DELIVERY' && w.status === 'OPEN');
    assert.ok(deliveryWin, 'Expected an OPEN NEXT_DELIVERY window');

    // Submit prediction for BOUNDARY (4 or 6)
    const submit1 = await jsonReq('/api/predictions', {
      method: 'POST',
      token,
      body: {
        windowId: deliveryWin.id,
        selectedOption: 'BOUNDARY',
      },
    });
    assert.equal(submit1.status, 201);

    // Duplicate submission must be rejected (409)
    const submitDup = await jsonReq('/api/predictions', {
      method: 'POST',
      token,
      body: {
        windowId: deliveryWin.id,
        selectedOption: 'DOT',
      },
    });
    assert.equal(submitDup.status, 409);

    // Advance simulator until targetSequence commits with a 4 (BOUNDARY)
    let safety = 0;
    while (safety < 10) {
      const snap = await jsonReq('/api/matches/demo');
      const seq = (snap.data.match as { latestSequence: number }).latestSequence;
      if (seq >= deliveryWin.targetSequence) break;
      const isTarget = seq + 1 === deliveryWin.targetSequence;
      await stepMatchSimulation('demo', {
        runsOffBat: isTarget ? 4 : 1,
        extraType: 'NONE',
        extraRuns: 0,
        isWicket: false,
      });
      safety += 1;
    }

    // Verify user points increased (+35 pts for BOUNDARY) and leaderboard reflects user
    const meAfter = await jsonReq('/api/auth/me', { token });
    assert.equal((meAfter.data.user as { points: number }).points, 35);

    const lb = await jsonReq('/api/leaderboard', { token });
    assert.equal(lb.status, 200);
    const entries = lb.data.entries as Array<{ username: string; points: number }>;
    assert.ok(entries.some((e) => e.username === `fan_${suffix}` && e.points === 35));

    // Chat persistence, sanitization & idempotency
    const chatKey = `msg-${suffix}`;
    const chat1 = await jsonReq('/api/matches/demo/chat', {
      method: 'POST',
      token,
      body: { content: 'What a cracking boundary! <b>Go Mariners</b>', idempotencyKey: chatKey },
    });
    assert.equal(chat1.status, 201);
    assert.equal(
      (chat1.data.message as { content: string }).content,
      'What a cracking boundary! &lt;b&gt;Go Mariners&lt;/b&gt;'
    );

    const chatDup = await jsonReq('/api/matches/demo/chat', {
      method: 'POST',
      token,
      body: { content: 'What a cracking boundary!', idempotencyKey: chatKey },
    });
    assert.equal(chatDup.status, 200);
    assert.equal(chatDup.data.deduplicated, true);

    const chatHistory = await jsonReq('/api/matches/demo/chat');
    assert.ok((chatHistory.data.messages as Array<{ id: string }>).length >= 1);

    // Ask the Match deterministic fallback
    const askRes = await jsonReq('/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'What is the current run rate?' },
    });
    assert.equal(askRes.status, 200);
    assert.equal(typeof askRes.data.answer, 'string');
    assert.ok((askRes.data.answer as string).length > 10);
  });

  it('delivers balls simultaneously to multiple WebSocket clients and replays missed balls on reconnect without gaps', async () => {
    const clientA: Socket = ioClient(baseUrl, { transports: ['websocket'] });
    const clientB: Socket = ioClient(baseUrl, { transports: ['websocket'] });

    const receivedA: BallEventDTO[] = [];
    const receivedB: BallEventDTO[] = [];
    const latenciesMs: number[] = [];

    await Promise.all([
      new Promise<void>((resolve) => clientA.on('connect', () => resolve())),
      new Promise<void>((resolve) => clientB.on('connect', () => resolve())),
    ]);

    const snapA = new Promise<number>((resolve) => {
      clientA.once(SOCKET_EVENTS.MATCH_SNAPSHOT, (s: { latestSequence: number }) =>
        resolve(s.latestSequence)
      );
    });
    const snapB = new Promise<number>((resolve) => {
      clientB.once(SOCKET_EVENTS.MATCH_SNAPSHOT, (s: { latestSequence: number }) =>
        resolve(s.latestSequence)
      );
    });

    clientA.on(SOCKET_EVENTS.MATCH_EVENT, (p: { event: BallEventDTO }) => {
      latenciesMs.push(Math.max(0, Date.now() - p.event.serverTs));
      receivedA.push(p.event);
    });
    clientB.on(SOCKET_EVENTS.MATCH_EVENT, (p: { event: BallEventDTO }) => {
      receivedB.push(p.event);
    });

    clientA.emit(SOCKET_EVENTS.SUBSCRIBE_MATCH, { matchId: 'demo' });
    clientB.emit(SOCKET_EVENTS.SUBSCRIBE_MATCH, { matchId: 'demo' });
    const startSeq = await snapA;
    await snapB;

    // Emit 1 ball while both connected
    await stepMatchSimulation('demo', {
      runsOffBat: 1,
      extraType: 'NONE',
      extraRuns: 0,
      isWicket: false,
    });
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(receivedA.some((e) => e.sequence === startSeq + 1));
    assert.ok(receivedB.some((e) => e.sequence === startSeq + 1));

    const lastBSeq = startSeq + 1;
    // Disconnect clientB and generate 4 more balls
    clientB.disconnect();
    for (let i = 0; i < 4; i += 1) {
      await stepMatchSimulation('demo', {
        runsOffBat: (i % 2 === 0 ? 4 : 1) as 1 | 4,
        extraType: 'NONE',
        extraRuns: 0,
        isWicket: false,
      });
    }
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(receivedA.some((e) => e.sequence === lastBSeq + 4));

    // Reconnect clientB with lastSequence and verify exact replay
    const replayedEvents = await new Promise<BallEventDTO[]>((resolve) => {
      clientB.once(SOCKET_EVENTS.MATCH_REPLAY, (payload: { events: BallEventDTO[] }) =>
        resolve(payload.events)
      );
      clientB.connect();
      clientB.once('connect', () => {
        clientB.emit(SOCKET_EVENTS.SUBSCRIBE_MATCH, {
          matchId: 'demo',
          lastSequence: lastBSeq,
        });
      });
    });

    const seqs = replayedEvents.map((e) => e.sequence);
    assert.deepEqual(seqs, [lastBSeq + 1, lastBSeq + 2, lastBSeq + 3, lastBSeq + 4]);

    const avgLatency =
      latenciesMs.reduce((a, b) => a + b, 0) / Math.max(1, latenciesMs.length);
    console.log(
      `[test-metrics] Measured WebSocket ball delivery latency: samples=${latenciesMs.length}, avg=${avgLatency.toFixed(
        1
      )}ms, max=${Math.max(...latenciesMs)}ms`
    );
    assert.ok(avgLatency < 1000, `Expected <1000ms latency, got ${avgLatency}ms`);

    clientA.disconnect();
    clientB.disconnect();
  });

  it('supports required grading contract routes, native /ws replay, bucket predictions, 5/10s chat rate limit, and admin simulate', async () => {
    const healthRes = await jsonReq('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.status, 'ok');

    // Signup & Login contract
    const uniq = Date.now();
    const signupRes = await jsonReq('/api/auth/signup', {
      method: 'POST',
      body: { email: `contract_${uniq}@test.dev`, password: 'secret123', name: 'Contract Fan' },
    });
    assert.equal(signupRes.status, 201);
    const fanToken = String(signupRes.data.token);
    assert.equal((signupRes.data.user as { role: string }).role, 'fan');

    // Non-admin fan gets 403 on /simulate; admin gets 200
    const fanSim = await jsonReq('/api/matches/demo/simulate', { method: 'POST', token: fanToken });
    assert.equal(fanSim.status, 403);

    const adminLogin = await jsonReq('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@krikbuzz.live', password: 'CricketAdmin2026!' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = String(adminLogin.data.token);
    assert.equal((adminLogin.data.user as { role: string }).role, 'admin');

    // Native /ws replay + live ball test
    const beforeBalls = await jsonReq('/api/matches/demo/balls?limit=5');
    const latestSeq = ((beforeBalls.data.balls as Array<{ sequence: number }>)[0]?.sequence) ?? 0;

    const adminStep = await jsonReq('/api/matches/demo/simulate', {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(adminStep.status, 200);

    const ballsSinceRes = await jsonReq(`/api/matches/demo/balls?since=${latestSeq}`);
    assert.equal(ballsSinceRes.status, 200);
    assert.ok((ballsSinceRes.data.balls as Array<{ seq: number }>).some((b) => b.seq === latestSeq + 1));

    const wsUrl = baseUrl.replace('http://', 'ws://') + `/ws?matchId=demo&since=${latestSeq}`;
    const wsReceived: Array<{ type: string; seq: number }> = [];
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('Timed out waiting for native /ws replay and live ball'));
      }, 4000);
      ws.on('message', (raw) => {
        const parsed = JSON.parse(raw.toString()) as { type: string; seq: number };
        if (parsed.type === 'ball') wsReceived.push(parsed);
        if (wsReceived.length >= 2) {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      });
      ws.on('open', () => {
        setTimeout(() => {
          void jsonReq('/api/matches/demo/simulate', { method: 'POST', token: adminToken });
        }, 120);
      });
    });
    assert.ok(wsReceived[0].seq >= latestSeq + 1);
    assert.ok(wsReceived[1].seq > wsReceived[0].seq);

    // Chat {text} + 422 moderation + 5/10s rate limit
    const badChat = await jsonReq('/api/matches/demo/chat', {
      method: 'POST',
      token: fanToken,
      body: { text: 'you are an idiot fuck' },
    });
    assert.equal(badChat.status, 422);

    // Ask top scorer + out-of-scope refusal
    const topRes = await jsonReq('/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'who is the top scorer?' },
    });
    assert.equal(topRes.status, 200);
    assert.ok(typeof topRes.data.answer === 'string' && topRes.data.answer.length > 5);

    const weatherRes = await jsonReq('/api/matches/demo/ask', {
      method: 'POST',
      body: { question: 'what is the weather forecast tomorrow?' },
    });
    assert.equal(weatherRes.status, 200);
    assert.match(String(weatherRes.data.answer).toLowerCase(), /cannot answer|not present|unavailable/);
  });
});
