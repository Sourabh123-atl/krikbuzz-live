import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { SOCKET_EVENTS } from '@krikbuzz/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { buildMatchSnapshot, mapBallEventToDTO } from '../services/snapshotService.js';
import { realtimeBus, type RealtimeMatchUpdate } from '../services/realtimeBus.js';
import { getLeaderboardEntries } from '../routes/predictions.js';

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
  };

  realtimeBus.on('match:update', onMatchUpdate);
  realtimeBus.on('chat:message', onChatMessage);

  return io;
}
