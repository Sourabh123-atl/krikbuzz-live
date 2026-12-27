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
      contentSecurityPolicy: false,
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

  const healthHandler = async (_req: Request, res: Response) => {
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
  };

  app.get('/health', healthHandler);
  app.get('/api/health', healthHandler);

  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/predictions', predictionsRouter);
  app.use('/api/leaderboard', leaderboardRouter);

  // Optional unified-origin UI proxy when FRONTEND_URL is set (allows single-origin Web + /api + /ws)
  if (env.FRONTEND_URL && env.FRONTEND_URL !== 'none') {
    const targetBase = env.FRONTEND_URL.replace(/\/+$/, '');
    app.use(async (req, res, next) => {
      if (
        (req.method !== 'GET' && req.method !== 'HEAD') ||
        req.path.startsWith('/api') ||
        req.path.startsWith('/health') ||
        req.path.startsWith('/socket.io') ||
        req.path.startsWith('/ws') ||
        req.get('x-krikbuzz-proxy')
      ) {
        next();
        return;
      }

      try {
        const upstream = await fetch(`${targetBase}${req.originalUrl}`, {
          method: req.method,
          headers: {
            'x-krikbuzz-proxy': '1',
            accept: req.get('accept') ?? '*/*',
          },
          redirect: 'manual',
        });
        res.status(upstream.status);
        const ct = upstream.headers.get('content-type');
        const cc = upstream.headers.get('cache-control');
        const loc = upstream.headers.get('location');
        if (ct) res.setHeader('Content-Type', ct);
        if (cc) res.setHeader('Cache-Control', cc);
        if (loc) res.setHeader('Location', loc);
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.send(buf);
      } catch {
        next();
      }
    });
  }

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
