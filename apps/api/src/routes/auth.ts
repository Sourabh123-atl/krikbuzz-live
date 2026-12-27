import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { loginSchema, registerSchema, sanitizeUserText, signupSchema } from '@krikbuzz/shared';
import { prisma } from '../db/prisma.js';
import {
  createUserSession,
  hashPassword,
  revokeSession,
  verifyPassword,
} from '../services/authService.js';
import { attachAuthUser, type AuthenticatedRequest } from '../middleware/auth.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please wait a minute.',
    },
  },
});

authRouter.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid registration payload.',
          details: parsed.error.flatten(),
        },
      });
      return;
    }

    const username = parsed.data.username.toLowerCase();
    const email = parsed.data.email.toLowerCase();
    const displayName = sanitizeUserText(parsed.data.displayName);

    const existing = await prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
    });
    if (existing) {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message:
            existing.email === email
              ? 'An account with this email already exists.'
              : 'That username is already taken.',
        },
      });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        username,
        displayName,
        email,
        passwordHash,
        role: 'FAN',
      },
    });

    const token = await createUserSession(user.id, req, res);
    res.status(201).json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        name: user.displayName,
        email: user.email,
        points: user.points,
        role: 'fan',
      },
      token,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/signup', authLimiter, async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid signup payload.',
          details: parsed.error.flatten(),
        },
      });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const displayName = sanitizeUserText(parsed.data.name) || 'Cricket Fan';
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'An account with this email already exists.',
        },
      });
      return;
    }

    const baseSlug = email
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .slice(0, 14) || 'fan';
    const username = `${baseSlug}_${crypto.randomBytes(3).toString('hex')}`;
    const passwordHash = await hashPassword(parsed.data.password);

    const user = await prisma.user.create({
      data: {
        username,
        displayName,
        email,
        passwordHash,
        role: 'FAN',
      },
    });

    const token = await createUserSession(user.id, req, res);
    res.status(201).json({
      token,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        name: user.displayName,
        email: user.email,
        points: user.points,
        role: 'fan',
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid login credentials.',
          details: parsed.error.flatten(),
        },
      });
      return;
    }

    const identifier = (parsed.data.email ?? parsed.data.identifier ?? '').trim().toLowerCase();
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier }, { username: identifier }],
      },
    });

    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      res.status(401).json({
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid username/email or password.',
        },
      });
      return;
    }

    const token = await createUserSession(user.id, req, res);
    res.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        name: user.displayName,
        email: user.email,
        points: user.points,
        role: user.role === 'ADMIN' ? 'admin' : 'fan',
      },
      token,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    await revokeSession(req, res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', attachAuthUser, (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    res.status(200).json({ user: null });
    return;
  }
  res.json({ user: req.authUser });
});
