import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  askMatchSchema,
  contractPredictionSchema,
  createChatSchema,
  sanitizeUserText,
  type PredictionOption,
} from '@krikbuzz/shared';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import {
  attachAuthUser,
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import {
  buildMatchSnapshot,
  listMatches,
  mapBallEventToDTO,
} from '../services/snapshotService.js';
import { askMatchAssistant, moderateChatContent } from '../services/aiService.js';
import { realtimeBus } from '../services/realtimeBus.js';
import { fetchExternalLiveMatches } from '../services/cricketProvider.js';
import { CONTRACT_BUCKET_OPTIONS } from '../services/predictionService.js';
import { stepMatchSimulation } from '../services/ballSimulator.js';
import { getLeaderboardEntries } from './predictions.js';

export const matchesRouter = Router();

const chatLimiter = rateLimit({
  windowMs: 10 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Rate limit exceeded: maximum 5 chat messages per 10 seconds.',
    },
  },
});

const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'AI assistant rate limit reached. Please wait a moment.',
    },
  },
});

matchesRouter.get('/', async (_req, res, next) => {
  try {
    const matches = await listMatches();
    res.json({ matches });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/external/live', async (_req, res, next) => {
  try {
    const feed = await fetchExternalLiveMatches();
    res.json(feed);
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:matchId', attachAuthUser, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const snapshot = await buildMatchSnapshot(matchId, req.authUser?.id);
    if (!snapshot) {
      const match = await prisma.match.findUnique({
        where: { id: matchId },
        include: { homeTeam: true, awayTeam: true },
      });
      if (!match) {
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: `Match "${matchId}" was not found.` },
        });
        return;
      }
      res.json({
        match: {
          matchId: match.id,
          title: match.title,
          venue: match.venue,
          format: match.format,
          oversPerInnings: match.oversPerInnings,
          status: match.status,
          cycleId: '',
          cycleNumber: 0,
          latestSequence: 0,
          resultText: null,
          winnerTeamId: null,
          homeTeam: match.homeTeam,
          awayTeam: match.awayTeam,
          currentInningsNumber: 1,
          innings: [],
          recentBalls: [],
          lastSixDeliveries: [],
          openWindows: [],
          serverTs: Date.now(),
        },
      });
      return;
    }

    res.json({ match: snapshot });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:matchId/balls', async (req, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const sinceRaw = req.query.since;
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Match not found.' } });
      return;
    }

    if (sinceRaw !== undefined) {
      const since = Number(sinceRaw);
      if (!Number.isFinite(since) || since < 0) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Query parameter "since" must be a non-negative integer.' },
        });
        return;
      }

      const rows = await prisma.ballEvent.findMany({
        where: {
          matchId,
          sequence: { gt: since },
        },
        orderBy: { sequence: 'asc' },
        take: 500,
      });

      const balls = rows.map((row) => {
        const dto = mapBallEventToDTO(row);
        return {
          ...dto,
          type: 'ball' as const,
          seq: dto.sequence,
        };
      });

      res.json({
        balls,
        latestSequence: match.latestSequence,
      });
      return;
    }

    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30)));
    const beforeSeq = req.query.before ? Number(req.query.before) : undefined;
    const cycleId = typeof req.query.cycleId === 'string' ? req.query.cycleId : undefined;

    const where: Record<string, unknown> = { matchId };
    if (cycleId) {
      where.cycleId = cycleId;
    } else if (match.activeCycleId) {
      where.cycleId = match.activeCycleId;
    }
    if (beforeSeq && Number.isFinite(beforeSeq)) {
      where.sequence = { lt: beforeSeq };
    }

    const rows = await prisma.ballEvent.findMany({
      where,
      orderBy: { sequence: 'desc' },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit).map((row) => {
      const dto = mapBallEventToDTO(row);
      return {
        ...dto,
        type: 'ball' as const,
        seq: dto.sequence,
      };
    });
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].sequence : null;

    res.json({
      balls: items,
      hasMore,
      nextCursor,
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:matchId/events', attachAuthUser, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const afterRaw = req.query.after;
    const after = afterRaw !== undefined ? Number(afterRaw) : 0;

    if (!Number.isFinite(after) || after < 0) {
      res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Query parameter "after" must be a non-negative integer.' },
      });
      return;
    }

    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Match not found.' } });
      return;
    }

    const events = await prisma.ballEvent.findMany({
      where: {
        matchId,
        sequence: { gt: after },
      },
      orderBy: { sequence: 'asc' },
      take: 250,
    });

    const needsSnapshot = events.length >= 250 || after === 0;
    const snapshot = needsSnapshot
      ? await buildMatchSnapshot(matchId, req.authUser?.id)
      : null;

    res.json({
      events: events.map(mapBallEventToDTO),
      latestSequence: match.latestSequence,
      snapshot,
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.get('/:matchId/predictions', attachAuthUser, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const match = await prisma.match.findUnique({ where: { id: matchId } });
    if (!match || !match.activeCycleId) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Active match cycle not found.' } });
      return;
    }

    const windows = await prisma.predictionWindow.findMany({
      where: { matchId, cycleId: match.activeCycleId },
      orderBy: { createdAt: 'desc' },
      take: 18,
      include: req.authUser
        ? { predictions: { where: { userId: req.authUser.id }, take: 1 } }
        : undefined,
    });

    const history = req.authUser
      ? await prisma.prediction.findMany({
          where: {
            userId: req.authUser.id,
            window: { matchId },
          },
          orderBy: { createdAt: 'desc' },
          take: 25,
          include: {
            window: {
              select: { title: true, kind: true, winningOption: true },
            },
          },
        })
      : [];

    res.json({
      windows: windows.map((w) => {
        const pick =
          'predictions' in w && Array.isArray(w.predictions) && w.predictions.length > 0
            ? w.predictions[0]
            : null;
        return {
          id: w.id,
          matchId: w.matchId,
          cycleId: w.cycleId,
          cycleNumber: w.cycleNumber,
          kind: w.kind,
          title: w.title,
          description: w.description,
          targetInnings: w.targetInnings,
          targetSequence: w.targetSequence,
          targetOver: w.targetOver,
          lockAtSequence: w.lockAtSequence,
          lockAtOver: w.lockAtOver,
          status: w.status,
          winningOption: w.winningOption,
          options: w.optionsJson as unknown as PredictionOption[],
          userPick: pick
            ? {
                id: pick.id,
                selectedOption: pick.selectedOption,
                pointsAwarded: pick.pointsAwarded,
                status: pick.status,
                createdAt: pick.createdAt.toISOString(),
              }
            : null,
          createdAt: w.createdAt.toISOString(),
        };
      }),
      history: history.map((h) => ({
        id: h.id,
        windowId: h.windowId,
        windowTitle: h.window.title,
        kind: h.window.kind,
        selectedOption: h.selectedOption,
        winningOption: h.window.winningOption,
        pointsAwarded: h.pointsAwarded,
        status: h.status,
        createdAt: h.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post(
  '/:matchId/predictions',
  attachAuthUser,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const matchId = String(req.params.matchId);
      const parsed = contractPredictionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid prediction payload.',
            details: parsed.error.flatten(),
          },
        });
        return;
      }

      const { innings, over, bucket } = parsed.data;
      const user = req.authUser!;

      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match || !match.activeCycleId) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Active match not found.' } });
        return;
      }
      if (over > match.oversPerInnings) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: `Over must be between 1 and ${match.oversPerInnings}.`,
          },
        });
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        const cycle = await tx.matchCycle.findUnique({
          where: { id: match.activeCycleId! },
          include: { innings: true },
        });
        if (!cycle || cycle.status !== 'LIVE') {
          return { errorStatus: 409 as const, code: 'MATCH_CLOSED', message: 'Match cycle is not live.' };
        }

        if (innings < cycle.currentInningsNumber) {
          return {
            errorStatus: 409 as const,
            code: 'OVER_LOCKED',
            message: `Innings ${innings} has already completed.`,
          };
        }

        const existingInn = cycle.innings.find((i) => i.inningsNumber === innings);
        if (existingInn) {
          if (existingInn.status === 'COMPLETED') {
            return {
              errorStatus: 409 as const,
              code: 'OVER_LOCKED',
              message: `Innings ${innings} has already completed.`,
            };
          }
          const overAlreadyStarted = await tx.ballEvent.findFirst({
            where: {
              cycleId: cycle.id,
              inningsNumber: innings,
              overNumber: over,
              eventType: 'BALL',
            },
          });
          const completedOvers = Math.floor(existingInn.legalBalls / 6);
          if (overAlreadyStarted || over <= completedOvers) {
            return {
              errorStatus: 409 as const,
              code: 'OVER_LOCKED',
              message: `Over ${over} in Innings ${innings} has already started and is locked.`,
            };
          }
        }

        const bucketTitle = `Over ${over} Bucket · Innings ${innings}`;
        let window = await tx.predictionWindow.findFirst({
          where: {
            matchId,
            cycleId: cycle.id,
            kind: 'NEXT_OVER',
            targetInnings: innings,
            targetOver: over,
            title: bucketTitle,
          },
        });

        if (!window) {
          window = await tx.predictionWindow.create({
            data: {
              matchId,
              cycleId: cycle.id,
              cycleNumber: cycle.cycleNumber,
              kind: 'NEXT_OVER',
              title: bucketTitle,
              description: `Predict runs bucket (0-5, 6-10, 11+) for Innings ${innings}, Over ${over}.`,
              targetInnings: innings,
              targetOver: over,
              lockAtOver: Math.max(0, over - 1),
              status: 'OPEN',
              optionsJson: CONTRACT_BUCKET_OPTIONS as unknown as Prisma.InputJsonValue,
            },
          });
        } else if (window.status !== 'OPEN') {
          return {
            errorStatus: 409 as const,
            code: 'OVER_LOCKED',
            message: `Prediction window for Over ${over} is locked.`,
          };
        }

        const existingPick = await tx.prediction.findUnique({
          where: {
            windowId_userId: {
              windowId: window.id,
              userId: user.id,
            },
          },
        });
        if (existingPick) {
          return {
            errorStatus: 409 as const,
            code: 'DUPLICATE_PREDICTION',
            message: 'You have already submitted a prediction for this over.',
          };
        }

        const pred = await tx.prediction.create({
          data: {
            windowId: window.id,
            userId: user.id,
            selectedOption: bucket,
            status: 'PENDING',
          },
        });

        return { pred, window };
      });

      if ('errorStatus' in result && result.errorStatus) {
        res.status(result.errorStatus).json({
          error: { code: result.code, message: result.message },
        });
        return;
      }

      res.status(201).json({
        prediction: {
          id: result.pred!.id,
          windowId: result.window!.id,
          innings,
          over,
          bucket,
          selectedOption: bucket,
          status: result.pred!.status,
          pointsAwarded: result.pred!.pointsAwarded,
          createdAt: result.pred!.createdAt.toISOString(),
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        res.status(409).json({
          error: {
            code: 'DUPLICATE_PREDICTION',
            message: 'You have already submitted a prediction for this over.',
          },
        });
        return;
      }
      next(err);
    }
  }
);

matchesRouter.get('/:matchId/leaderboard', attachAuthUser, async (req: AuthenticatedRequest, res, next) => {
  try {
    const entries = await getLeaderboardEntries(30);
    res.json({
      entries,
      leaderboard: entries,
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post(
  '/:matchId/simulate',
  attachAuthUser,
  requireAdmin,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const matchId = String(req.params.matchId);
      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Match not found.' } });
        return;
      }

      const simResult = await stepMatchSimulation(matchId);
      res.status(200).json({
        ball: {
          ...simResult.event,
          type: 'ball',
          seq: simResult.event.sequence,
        },
        seq: simResult.event.sequence,
        leaderboardUpdated: simResult.leaderboardUpdated,
      });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.get('/:matchId/chat', async (req, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));

    const rows = await prisma.chatMessage.findMany({
      where: { matchId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json({
      messages: rows.reverse().map((m) => ({
        id: m.id,
        matchId: m.matchId,
        userId: m.userId,
        username: m.username,
        displayName: m.displayName,
        content: m.content,
        moderated: m.moderated,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

matchesRouter.post(
  '/:matchId/chat',
  attachAuthUser,
  requireAuth,
  chatLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const matchId = String(req.params.matchId);
      const parsed = createChatSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid chat message.',
            details: parsed.error.flatten(),
          },
        });
        return;
      }

      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Match not found.' } });
        return;
      }

      const cleanContent = sanitizeUserText(parsed.data.text ?? parsed.data.content ?? '');
      if (!cleanContent) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Message cannot be empty.' },
        });
        return;
      }

      const idempotencyKey =
        parsed.data.idempotencyKey ?? `chat-${req.authUser!.id}-${crypto.randomUUID()}`;

      // Check idempotency key first to avoid duplicate sends on reconnect
      const existing = await prisma.chatMessage.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        res.status(200).json({
          message: {
            id: existing.id,
            matchId: existing.matchId,
            userId: existing.userId,
            username: existing.username,
            displayName: existing.displayName,
            content: existing.content,
            moderated: existing.moderated,
            createdAt: existing.createdAt.toISOString(),
          },
          deduplicated: true,
        });
        return;
      }

      const moderation = await moderateChatContent(cleanContent);
      if (!moderation.allowed) {
        res.status(422).json({
          error: {
            code: 'MODERATION_BLOCKED',
            message: moderation.reason ?? 'Message blocked by moderation.',
          },
        });
        return;
      }

      const user = req.authUser!;
      const created = await prisma.chatMessage.create({
        data: {
          matchId,
          userId: user.id,
          username: user.username,
          displayName: user.displayName,
          content: cleanContent,
          moderated: moderation.method === 'ai',
          idempotencyKey,
        },
      });

      const dto = {
        id: created.id,
        matchId: created.matchId,
        userId: created.userId,
        username: created.username,
        displayName: created.displayName,
        content: created.content,
        moderated: created.moderated,
        createdAt: created.createdAt.toISOString(),
      };

      realtimeBus.emitChatMessage(dto);

      res.status(201).json({ message: dto, deduplicated: false });
    } catch (err) {
      next(err);
    }
  }
);

matchesRouter.post('/:matchId/ask', askLimiter, async (req, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const parsed = askMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid question.',
          details: parsed.error.flatten(),
        },
      });
      return;
    }

    const snapshot = await buildMatchSnapshot(matchId);
    if (!snapshot) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Match snapshot unavailable.' } });
      return;
    }

    const result = await askMatchAssistant(parsed.data.question, snapshot);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
