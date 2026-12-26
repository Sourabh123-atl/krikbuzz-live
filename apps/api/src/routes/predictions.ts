import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  createPredictionSchema,
  type LeaderboardEntryDTO,
  type PredictionOption,
} from '@krikbuzz/shared';
import { prisma } from '../db/prisma.js';
import {
  attachAuthUser,
  requireAuth,
  type AuthenticatedRequest,
} from '../middleware/auth.js';

export const predictionsRouter = Router();
export const leaderboardRouter = Router();

predictionsRouter.post(
  '/',
  attachAuthUser,
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = createPredictionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: parsed.error.issues[0]?.message ?? 'Invalid prediction request.',
            details: parsed.error.flatten(),
          },
        });
        return;
      }

      const user = req.authUser!;
      const { windowId, selectedOption, idempotencyKey } = parsed.data;

      if (idempotencyKey) {
        const existingByKey = await prisma.prediction.findUnique({
          where: { idempotencyKey },
        });
        if (existingByKey) {
          res.status(200).json({
            prediction: {
              id: existingByKey.id,
              windowId: existingByKey.windowId,
              selectedOption: existingByKey.selectedOption,
              pointsAwarded: existingByKey.pointsAwarded,
              status: existingByKey.status,
              createdAt: existingByKey.createdAt.toISOString(),
            },
            deduplicated: true,
          });
          return;
        }
      }

      const created = await prisma.$transaction(async (tx) => {
        const window = await tx.predictionWindow.findUnique({
          where: { id: windowId },
        });
        if (!window) {
          return { errorStatus: 404 as const, code: 'NOT_FOUND', message: 'Prediction window not found.' };
        }
        if (window.status !== 'OPEN') {
          return {
            errorStatus: 409 as const,
            code: 'WINDOW_CLOSED',
            message: `Prediction window is ${window.status.toLowerCase()} and no longer accepting picks.`,
          };
        }

        const options = window.optionsJson as unknown as PredictionOption[];
        if (!options.some((o) => o.key === selectedOption)) {
          return {
            errorStatus: 400 as const,
            code: 'INVALID_OPTION',
            message: 'Selected option is not valid for this prediction window.',
          };
        }

        const existingPick = await tx.prediction.findUnique({
          where: {
            windowId_userId: {
              windowId,
              userId: user.id,
            },
          },
        });
        if (existingPick) {
          return {
            errorStatus: 409 as const,
            code: 'DUPLICATE_PREDICTION',
            message: 'You have already submitted a prediction for this window.',
          };
        }

        const pred = await tx.prediction.create({
          data: {
            windowId,
            userId: user.id,
            selectedOption,
            status: 'PENDING',
            idempotencyKey: idempotencyKey ?? null,
          },
        });

        return { pred };
      });

      if ('errorStatus' in created && created.errorStatus) {
        res.status(created.errorStatus).json({
          error: { code: created.code, message: created.message },
        });
        return;
      }
      if (!created.pred) {
        res.status(500).json({
          error: { code: 'INTERNAL_ERROR', message: 'Failed to persist prediction.' },
        });
        return;
      }

      res.status(201).json({
        prediction: {
          id: created.pred.id,
          windowId: created.pred.windowId,
          selectedOption: created.pred.selectedOption,
          pointsAwarded: created.pred.pointsAwarded,
          status: created.pred.status,
          createdAt: created.pred.createdAt.toISOString(),
        },
        deduplicated: false,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        res.status(409).json({
          error: {
            code: 'DUPLICATE_PREDICTION',
            message: 'You have already submitted a prediction for this window.',
          },
        });
        return;
      }
      next(err);
    }
  }
);

export async function getLeaderboardEntries(limit = 25): Promise<LeaderboardEntryDTO[]> {
  const users = await prisma.user.findMany({
    where: {
      OR: [{ points: { gt: 0 } }, { predictions: { some: {} } }],
    },
    orderBy: [{ points: 'desc' }, { createdAt: 'asc' }],
    take: limit,
    include: {
      predictions: {
        select: { status: true },
      },
    },
  });

  return users.map((u, idx) => ({
    rank: idx + 1,
    userId: u.id,
    username: u.username,
    displayName: u.displayName,
    points: u.points,
    correctPredictions: u.predictions.filter((p) => p.status === 'CORRECT').length,
    totalPredictions: u.predictions.length,
  }));
}

leaderboardRouter.get('/', attachAuthUser, async (req: AuthenticatedRequest, res, next) => {
  try {
    const entries = await getLeaderboardEntries(30);
    let currentUserRank: LeaderboardEntryDTO | null = null;

    if (req.authUser) {
      const inTop = entries.find((e) => e.userId === req.authUser!.id);
      if (inTop) {
        currentUserRank = inTop;
      } else {
        const userPreds = await prisma.prediction.findMany({
          where: { userId: req.authUser.id },
          select: { status: true },
        });
        const higherCount = await prisma.user.count({
          where: { points: { gt: req.authUser.points } },
        });
        currentUserRank = {
          rank: higherCount + 1,
          userId: req.authUser.id,
          username: req.authUser.username,
          displayName: req.authUser.displayName,
          points: req.authUser.points,
          correctPredictions: userPreds.filter((p) => p.status === 'CORRECT').length,
          totalPredictions: userPreds.length,
        };
      }
    }

    res.json({
      entries,
      currentUser: currentUserRank,
    });
  } catch (err) {
    next(err);
  }
});
