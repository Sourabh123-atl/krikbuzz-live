import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import { authRouter } from './routes/auth.js';
import { matchesRouter } from './routes/matches.js';
import { leaderboardRouter, predictionsRouter } from './routes/predictions.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.ALLOWED_ORIGINS.includes(origin) || env.ALLOWED_ORIGINS.includes('*')) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      const demo = await prisma.match.findUnique({
        where: { id: 'demo' },
        select: { latestSequence: true, status: true, activeCycleId: true },
      });
      const lease = await prisma.simulatorLease.findUnique({
        where: { key: 'demo' },
        select: { holderId: true, expiresAt: true },
      });

      res.json({
        status: 'ok',
        uptimeSeconds: Math.floor(process.uptime()),
        database: 'connected',
        demoMatch: demo ?? null,
        simulatorLease: lease
          ? {
              holderId: lease.holderId,
              active: lease.expiresAt > new Date(),
              expiresAt: lease.expiresAt.toISOString(),
            }
          : null,
        aiProvider: env.GEMINI_API_KEY
          ? 'gemini'
          : env.GROQ_API_KEY
            ? 'groq'
            : 'deterministic-fallback',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      res.status(503).json({
        status: 'error',
        database: 'disconnected',
        message: err instanceof Error ? err.message : 'Health check failed',
      });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/predictions', predictionsRouter);
  app.use('/api/leaderboard', leaderboardRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'API route not found.' },
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api] Unhandled error:', err);
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message:
          env.NODE_ENV === 'production'
            ? 'An unexpected server error occurred.'
            : err instanceof Error
              ? err.message
              : 'Unknown error',
      },
    });
  });

  return app;
}
