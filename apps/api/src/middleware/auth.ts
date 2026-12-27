import type { NextFunction, Request, Response } from 'express';
import type { AuthUserDTO } from '@krikbuzz/shared';
import { resolveAuthUser } from '../services/authService.js';

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUserDTO | null;
}

export async function attachAuthUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  req.authUser = await resolveAuthUser(req);
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Sign in required to perform this action.',
      },
    });
    return;
  }
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required.',
      },
    });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'Admin role is required to perform this action.',
      },
    });
    return;
  }
  next();
}
