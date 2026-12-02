import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { BadRequestError, UnauthorizedError, ConflictError, ForbiddenError } from '../utils/errors.js';
import { socketService } from '../sockets/socket.service.js';
import { getJwtSecret, getJwtRefreshSecret } from '../config/env.js';

const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

export const registerSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters long')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase capital letter (A-Z)')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter (a-z)')
      .regex(/[0-9]/, 'Password must contain at least one digit number (0-9)')
      .regex(/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/, 'Password must contain at least one special character'),
    fullName: z.string().min(2, 'Full name is required'),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const refreshTokenSchema = z.object({
  body: z
    .object({
      refreshToken: z.string().min(1).optional(),
    })
    .optional(),
});

const parseCookies = (cookieHeader?: string): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
};

const getRefreshCookieOptions = () => {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    path: '/api',
  };
};

const setRefreshCookie = (res: Response, refreshToken: string) => {
  res.cookie('devflow_refresh_token', refreshToken, {
    ...getRefreshCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

const generateTokens = (user: { id: string; email: string; role: string }) => {
  const secret = getJwtSecret();
  const refreshSecret = getJwtRefreshSecret();

  const accessToken = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    secret,
    { expiresIn: '1h' }
  );

  const refreshToken = jwt.sign(
    { id: user.id, email: user.email },
    refreshSecret,
    { expiresIn: '7d' }
  );

  return { accessToken, refreshToken };
};

export const register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password, fullName } = req.body;
    // Public registration always assigns DEVELOPER (never ADMIN)
    const assignedRole = 'DEVELOPER' as const;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictError('A user with this email already exists');
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Database transaction: create user and default personal team
    const result = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName,
          role: assignedRole,
          status: 'PENDING',
        },
      });

      // Automatically create a default primary workspace team
      const team = await tx.team.create({
        data: {
          name: `${fullName.split(' ')[0]}'s Workspace`,
          description: 'Default primary team workspace',
          ownerId: newUser.id,
        },
      });

      await tx.teamMember.create({
        data: {
          teamId: team.id,
          userId: newUser.id,
          role: 'ADMIN',
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'USER_REGISTERED',
          details: `User ${fullName} (${email}) registered. Workspace created.`,
          userId: newUser.id,
        },
      });

      return { user: newUser, team };
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToAdmins('user:registered', {
      id: result.user.id,
      email: result.user.email,
      fullName: result.user.fullName,
      role: result.user.role,
      status: 'PENDING',
      requestedAt: result.user.createdAt,
    });

    res.status(201).json({
      success: true,
      message: 'Registration submitted. Awaiting Admin approval before signing in.',
      data: {
        user: {
          id: result.user.id,
          email: result.user.email,
          fullName: result.user.fullName,
          role: result.user.role,
          status: result.user.status,
        },
        team: result.team,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid credentials');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedError('Invalid credentials');
    }

    if ((user as any).status !== 'APPROVED') {
      throw new ForbiddenError(
        (user as any).status === 'PENDING'
          ? 'Your account was created, but it is waiting for Admin (Shashank Bhagoji) to approve it.'
          : 'Your account request was rejected by the Admin.'
      );
    }

    const tokens = generateTokens(user);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        token: hashToken(tokens.refreshToken),
        userId: user.id,
        expiresAt,
      },
    });

    setRefreshCookie(res, tokens.refreshToken);

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          avatarUrl: user.avatarUrl,
        },
        ...tokens,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const refreshToken = cookies.devflow_refresh_token || req.body?.refreshToken;
    if (!refreshToken) {
      throw new UnauthorizedError('Refresh token is required');
    }
    const refreshSecret = getJwtRefreshSecret();

    let decoded: any;
    try {
      decoded = jwt.verify(refreshToken, refreshSecret);
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const hashedInput = hashToken(refreshToken);
    const storedToken = await prisma.refreshToken.findUnique({
      where: { token: hashedInput },
      include: { user: true },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      if (storedToken) {
        await prisma.refreshToken.delete({ where: { id: storedToken.id } });
      } else if (decoded?.id) {
        // Possible reuse of an already-rotated token: revoke all active sessions for this user
        await prisma.refreshToken.deleteMany({ where: { userId: decoded.id } });
      }
      throw new UnauthorizedError('Refresh token expired or revoked');
    }

    // Re-check account approval status consistently (no ADMIN exception)
    if (storedToken.user.status !== 'APPROVED') {
      await prisma.refreshToken.deleteMany({ where: { userId: storedToken.user.id } });
      throw new ForbiddenError('Account is not approved or has been rejected');
    }

    const newTokens = generateTokens(storedToken.user);

    // Rotate refresh token (store hashed)
    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    await prisma.$transaction([
      prisma.refreshToken.delete({ where: { id: storedToken.id } }),
      prisma.refreshToken.create({
        data: {
          token: hashToken(newTokens.refreshToken),
          userId: storedToken.user.id,
          expiresAt: newExpiresAt,
        },
      }),
    ]);

    setRefreshCookie(res, newTokens.refreshToken);

    res.status(200).json({
      success: true,
      message: 'Token refreshed successfully',
      data: {
        accessToken: newTokens.accessToken,
        refreshToken: newTokens.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const refreshToken = cookies.devflow_refresh_token || req.body?.refreshToken;
    if (refreshToken) {
      await prisma.refreshToken.deleteMany({ where: { token: hashToken(refreshToken) } });
    }
    res.clearCookie('devflow_refresh_token', getRefreshCookieOptions());
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};

export const me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    if (!req.user) throw new UnauthorizedError();

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        avatarUrl: true,
        createdAt: true,
        teamMembers: {
          include: {
            team: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('User account not found');
    }

    if (user.status !== 'APPROVED') {
      throw new ForbiddenError(
        user.status === 'PENDING'
          ? 'Your account is still awaiting Admin approval.'
          : 'Your account access was rejected or removed.'
      );
    }

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
};

export const getPendingUsers = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const users = await prisma.$queryRaw<Array<{ id: string; email: string; fullName: string; role: string; status: string; createdAt: Date }>>`
      SELECT id, email, "fullName", role, status, "createdAt" 
      FROM users 
      WHERE status = 'PENDING'
      ORDER BY "createdAt" DESC
    `;

    res.status(200).json({ success: true, data: { users } });
  } catch (err) {
    next(err);
  }
};

export const getApprovedUsers = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const users = await prisma.$queryRaw<Array<{ id: string; email: string; fullName: string; role: string; status: string; createdAt: Date }>>`
      SELECT id, email, "fullName", role, status, "createdAt" 
      FROM users 
      WHERE status = 'APPROVED' OR role = 'ADMIN'
      ORDER BY "createdAt" ASC
    `;

    res.status(200).json({ success: true, data: { users } });
  } catch (err) {
    next(err);
  }
};

export const approveUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { userId } = req.params;
    const approvedUser = await prisma.user.update({
      where: { id: userId },
      data: { status: 'APPROVED' },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });

    socketService.emitToAdmins('user:approved', approvedUser);

    res.status(200).json({ success: true, message: 'User approved', data: { user: approvedUser } });
  } catch (err) {
    next(err);
  }
};

export const rejectUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { userId } = req.params;
    await prisma.$executeRaw`
      DELETE FROM users 
      WHERE id = ${userId}
    `;

    // Disconnect all active Socket.IO connections for the deleted/rejected user
    socketService.disconnectUser(userId);
    socketService.emitToAdmins('user:removed', { id: userId });

    res.status(200).json({ success: true, message: 'User request rejected and removed' });
  } catch (err) {
    next(err);
  }
};
