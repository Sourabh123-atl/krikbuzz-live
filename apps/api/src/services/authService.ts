import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';
import type { AuthUserDTO } from '@krikbuzz/shared';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'kb_session';
const SESSION_TTL_DAYS = 14;

export interface SessionJwtPayload {
  sid: string;
  uid: string;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createUserSession(
  userId: string,
  req: Request,
  res: Response
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      userAgent: req.get('user-agent')?.slice(0, 250) ?? null,
      ipAddress: req.ip ?? null,
    },
  });

  const signedJwt = jwt.sign(
    { sid: session.id, uid: userId } satisfies SessionJwtPayload,
    env.JWT_SECRET,
    { expiresIn: `${SESSION_TTL_DAYS}d` }
  );

  const isProd = env.NODE_ENV === 'production';
  res.cookie(AUTH_COOKIE_NAME, `${signedJwt}.${rawToken}`, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    domain: env.COOKIE_DOMAIN,
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  });

  return `${signedJwt}.${rawToken}`;
}

export async function resolveAuthUser(req: Request): Promise<AuthUserDTO | null> {
  let compositeToken: string | undefined = req.cookies?.[AUTH_COOKIE_NAME];
  if (!compositeToken) {
    const authHeader = req.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      compositeToken = authHeader.slice(7).trim();
    }
  }
  if (!compositeToken) return null;

  const lastDot = compositeToken.lastIndexOf('.');
  if (lastDot <= 0) return null;
  const signedJwt = compositeToken.slice(0, lastDot);
  const rawToken = compositeToken.slice(lastDot + 1);

  try {
    const payload = jwt.verify(signedJwt, env.JWT_SECRET) as SessionJwtPayload;
    const session = await prisma.session.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });
    if (!session || session.expiresAt <= new Date()) return null;
    if (session.tokenHash !== hashToken(rawToken)) return null;

    return {
      id: session.user.id,
      username: session.user.username,
      displayName: session.user.displayName,
      name: session.user.displayName,
      email: session.user.email,
      points: session.user.points,
      role: session.user.role === 'ADMIN' ? 'admin' : 'fan',
    };
  } catch {
    return null;
  }
}

export async function revokeSession(req: Request, res: Response): Promise<void> {
  let compositeToken: string | undefined = req.cookies?.[AUTH_COOKIE_NAME];
  if (!compositeToken) {
    const authHeader = req.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      compositeToken = authHeader.slice(7).trim();
    }
  }

  if (compositeToken) {
    const lastDot = compositeToken.lastIndexOf('.');
    if (lastDot > 0) {
      const signedJwt = compositeToken.slice(0, lastDot);
      try {
        const payload = jwt.verify(signedJwt, env.JWT_SECRET) as SessionJwtPayload;
        await prisma.session.deleteMany({ where: { id: payload.sid } });
      } catch {
        // Ignore invalid token on logout
      }
    }
  }

  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    domain: env.COOKIE_DOMAIN,
  });
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
