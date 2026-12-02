import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedError, ForbiddenError } from '../utils/errors.js';
import { prisma } from '../config/prisma.js';
import { getJwtSecret } from '../config/env.js';

export interface AuthUser {
  id: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'DEVELOPER';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Authentication token missing or invalid format');
    }

    const token = authHeader.split(' ')[1];
    const secret = getJwtSecret();

    const decoded = jwt.verify(token, secret) as {
      id: string;
      email: string;
      role: 'ADMIN' | 'MANAGER' | 'DEVELOPER';
    };

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, email: true, role: true, status: true },
    });

    if (!user) {
      throw new UnauthorizedError('User account associated with this token no longer exists');
    }

    if (user.status !== 'APPROVED') {
      throw new ForbiddenError(
        user.status === 'PENDING'
          ? 'Your account is awaiting Admin approval.'
          : 'Your account access was rejected or removed.'
      );
    }

    req.user = { id: user.id, email: user.email, role: user.role };
    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      next(new UnauthorizedError('Access token has expired. Please refresh your token.'));
    } else if (err.name === 'JsonWebTokenError') {
      next(new UnauthorizedError('Malformed or invalid access token.'));
    } else {
      next(err);
    }
  }
};

export const authorize = (...allowedRoles: ('ADMIN' | 'MANAGER' | 'DEVELOPER')[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `Access forbidden: required role [${allowedRoles.join(', ')}], current role [${req.user.role}]`
        )
      );
    }

    next();
  };
};
