import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { WebSocketServer, WebSocket } from 'ws';
import { SOCKET_EVENTS, type BallEventDTO } from '@krikbuzz/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { buildMatchSnapshot, mapBallEventToDTO } from '../services/snapshotService.js';
import { realtimeBus, type RealtimeMatchUpdate } from '../services/realtimeBus.js';
import { getLeaderboardEntries } from '../routes/predictions.js';

function formatWsBallMessage(event: BallEventDTO): string {
  return JSON.stringify({
    ...event,
    type: 'ball',
    seq: event.sequence,
  });
}

export function setupSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.ALLOWED_ORIGINS,
      credentials: true,
    },
    pingInterval: 10000,
    pingTimeout: 5000,
    transports: ['websocket', 'polling'],
  });

  // Native WebSocket hub at /ws?matchId=<id>&since=<seq>
  const wss = new WebSocketServer({ noServer: true });
  const wsSubscribers = new Map<string, Set<WebSocket>>();
  const wsPendingBuffer = new WeakMap<WebSocket, BallEventDTO[]>();
  const wsReplayDone = new WeakSet<WebSocket>();

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = url.searchParams.get('matchId') || 'demo';
    const sinceParam = url.searchParams.get('since');
    const since = sinceParam !== null ? Math.max(0, Number(sinceParam) || 0) : null;

    let roomSet = wsSubscribers.get(matchId);
    if (!roomSet) {
      roomSet = new Set<WebSocket>();
      wsSubscribers.set(matchId, roomSet);
    }
    roomSet.add(ws);
    wsPendingBuffer.set(ws, []);

    const heartbeat = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }, 20_000);

    ws.on('close', () => {
      clearInterval(heartbeat);
      wsSubscribers.get(matchId)?.delete(ws);
    });

    try {
      let lastSentSeq = since ?? 0;

      if (since !== null) {
        const missedRows = await prisma.ballEvent.findMany({
          where: {
            matchId,
            sequence: { gt: since },
          },
          orderBy: { sequence: 'asc' },
          take: 500,
        });

        for (const row of missedRows) {
          if (ws.readyState !== WebSocket.OPEN) break;
          const dto = mapBallEventToDTO(row);
          ws.send(formatWsBallMessage(dto));
          if (dto.sequence > lastSentSeq) lastSentSeq = dto.sequence;
        }
      }

      // Flush any live events buffered during async DB replay without duplicates
      const buffered = wsPendingBuffer.get(ws) ?? [];
      for (const ev of buffered) {
        if (ev.sequence > lastSentSeq && ws.readyState === WebSocket.OPEN) {
          ws.send(formatWsBallMessage(ev));
          lastSentSeq = ev.sequence;
        }
      }
      wsPendingBuffer.delete(ws);
      wsReplayDone.add(ws);
    } catch (err) {
      console.error('[ws] Replay error:', err);
      wsReplayDone.add(ws);
    }
  });

  io.on('connection', (socket) => {
    socket.on(
      SOCKET_EVENTS.SUBSCRIBE_MATCH,
      async (payload: { matchId?: string; lastSequence?: number }) => {
        const matchId = payload?.matchId || 'demo';
        const room = `match:${matchId}`;
        await socket.join(room);

        try {
          const lastSequence =
            typeof payload?.lastSequence === 'number' && payload.lastSequence > 0
              ? payload.lastSequence
              : 0;

          if (lastSequence > 0) {
            const missedRows = await prisma.ballEvent.findMany({
              where: {
                matchId,
                sequence: { gt: lastSequence },
              },
              orderBy: { sequence: 'asc' },
              take: 200,
            });

            if (missedRows.length < 200) {
              socket.emit(SOCKET_EVENTS.MATCH_REPLAY, {
                matchId,
                events: missedRows.map(mapBallEventToDTO),
                serverTs: Date.now(),
              });
              return;
            }
          }

          const snapshot = await buildMatchSnapshot(matchId);
          if (snapshot) {
            socket.emit(SOCKET_EVENTS.MATCH_SNAPSHOT, snapshot);
          }
        } catch (err) {
          console.error('[socket] Subscribe/replay error:', err);
        }
      }
    );

    socket.on(SOCKET_EVENTS.UNSUBSCRIBE_MATCH, async (payload: { matchId?: string }) => {
      const matchId = payload?.matchId || 'demo';
      await socket.leave(`match:${matchId}`);
    });

    socket.on(SOCKET_EVENTS.PING_CHECK, (payload: { clientTs?: number }) => {
      socket.emit(SOCKET_EVENTS.PONG_CHECK, {
        clientTs: payload?.clientTs ?? Date.now(),
        serverTs: Date.now(),
      });
    });
  });

  const onMatchUpdate = async (update: RealtimeMatchUpdate) => {
    const room = `match:${update.matchId}`;
    io.to(room).emit(SOCKET_EVENTS.MATCH_EVENT, {
      event: update.event,
      openWindows: update.openWindows,
      serverTs: Date.now(),
    });

    io.to(room).emit(SOCKET_EVENTS.PREDICTION_UPDATE, {
      matchId: update.matchId,
      openWindows: update.openWindows,
    });

    // Fan out to native /ws clients
    const subscribers = wsSubscribers.get(update.matchId);
    if (subscribers && subscribers.size > 0) {
      const payload = formatWsBallMessage(update.event);
      for (const client of subscribers) {
        if (client.readyState !== WebSocket.OPEN) continue;
        if (!wsReplayDone.has(client)) {
          wsPendingBuffer.get(client)?.push(update.event);
        } else {
          client.send(payload);
        }
      }
    }

    if (update.leaderboardUpdated) {
      try {
        const entries = await getLeaderboardEntries(30);
        io.to(room).emit(SOCKET_EVENTS.LEADERBOARD_UPDATE, { entries });
      } catch (err) {
        console.error('[socket] Leaderboard broadcast failed:', err);
      }
    }
  };

  const onChatMessage = (msg: { matchId: string }) => {
    io.to(`match:${msg.matchId}`).emit(SOCKET_EVENTS.CHAT_MESSAGE, msg);
    const subscribers = wsSubscribers.get(msg.matchId);
    if (subscribers && subscribers.size > 0) {
      const payload = JSON.stringify({ type: 'chat', ...msg });
      for (const client of subscribers) {
        if (client.readyState === WebSocket.OPEN && wsReplayDone.has(client)) {
          client.send(payload);
        }
      }
    }
  };

  realtimeBus.on('match:update', onMatchUpdate);
  realtimeBus.on('chat:message', onChatMessage);

  return io;
}
