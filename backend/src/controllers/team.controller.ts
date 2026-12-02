import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { NotFoundError, ForbiddenError, BadRequestError, UnauthorizedError } from '../utils/errors.js';
import { cacheService } from '../services/cache.service.js';
import { socketService } from '../sockets/socket.service.js';
import { getJwtSecret } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const createTeamSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Team name must be at least 2 characters'),
    description: z.string().optional(),
  }),
});

export const inviteMemberSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email address'),
    role: z.enum(['ADMIN', 'MANAGER', 'DEVELOPER']).default('DEVELOPER'),
  }),
});

export const getTeams = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const cacheKey = `user:${userId}:teams`;
    const cached = await cacheService.get(cacheKey);

    if (cached) {
      res.status(200).json({ success: true, fromCache: true, data: cached });
      return;
    }

    const memberships = await prisma.teamMember.findMany({
      where: { userId },
      include: {
        team: {
          include: {
            members: {
              include: {
                user: {
                  select: { id: true, fullName: true, email: true, avatarUrl: true, role: true },
                },
              },
            },
            projects: {
              select: { id: true, name: true, key: true, _count: { select: { tasks: true } } },
            },
          },
        },
      },
    });

    const teams = memberships.map((m) => ({
      ...m.team,
      currentUserRole: m.role,
    }));

    await cacheService.set(cacheKey, teams, 120);

    res.status(200).json({ success: true, data: teams });
  } catch (err) {
    next(err);
  }
};

export const createTeam = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { name, description } = req.body;

    const team = await prisma.$transaction(async (tx) => {
      const newTeam = await tx.team.create({
        data: {
          name,
          description,
          ownerId: userId,
        },
      });

      await tx.teamMember.create({
        data: {
          teamId: newTeam.id,
          userId,
          role: 'ADMIN',
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'TEAM_CREATED',
          details: `Team "${name}" was created by ${req.user!.email}`,
          userId,
        },
      });

      return newTeam;
    });

    await cacheService.del(`user:${userId}:teams`);

    res.status(201).json({ success: true, message: 'Team created successfully', data: team });
  } catch (err) {
    next(err);
  }
};

export const inviteMember = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { teamId } = req.params;
    const { email, role } = req.body;
    const currentUserId = req.user!.id;

    const requestedRole = role || 'DEVELOPER';

    // Verify current user is ADMIN or MANAGER of the team (using team-specific membership role)
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: currentUserId } },
    });

    if (!membership || (membership.role !== 'ADMIN' && membership.role !== 'MANAGER')) {
      throw new ForbiddenError('Only team Admins and Managers can invite members');
    }

    if (membership.role === 'MANAGER' && requestedRole !== 'DEVELOPER') {
      throw new ForbiddenError('Managers can only invite users with the DEVELOPER role');
    }

    const targetUser = await prisma.user.findUnique({ where: { email } });
    if (!targetUser) {
      throw new NotFoundError(`No user found with email ${email}. They must register first.`);
    }

    if (targetUser.status !== 'APPROVED') {
      throw new BadRequestError('Only approved user accounts can be invited to a team');
    }

    const existingMember = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: targetUser.id } },
    });

    if (existingMember) {
      throw new BadRequestError('User is already a member of this team');
    }

    const newMember = await prisma.$transaction(async (tx) => {
      const added = await tx.teamMember.create({
        data: {
          teamId,
          userId: targetUser.id,
          role: role || 'DEVELOPER',
        },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, avatarUrl: true },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'TEAM_INVITATION',
          details: `${targetUser.fullName} (${targetUser.email}) was added to the team as ${role}`,
          userId: currentUserId,
        },
      });

      return added;
    });

    await cacheService.del(`user:${currentUserId}:teams`);
    await cacheService.del(`user:${targetUser.id}:teams`);

    socketService.emitToUser(targetUser.id, 'team:invited', {
      teamId,
      message: `You were added to a new team!`,
    });

    res.status(201).json({
      success: true,
      message: 'Member invited successfully',
      data: newMember,
    });
  } catch (err) {
    next(err);
  }
};

export const acceptInviteSchema = z.object({
  body: z.object({
    token: z.string().min(1, 'Invitation token is required'),
  }),
});

export const createInvitationLink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { teamId } = req.params;
    const { email, role } = req.body;
    const currentUserId = req.user!.id;
    const requestedRole = role || 'DEVELOPER';

    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId: currentUserId } },
    });

    if (!membership || (membership.role !== 'ADMIN' && membership.role !== 'MANAGER')) {
      throw new ForbiddenError('Only team Admins and Managers can create invitation links');
    }
    if (membership.role === 'MANAGER' && requestedRole !== 'DEVELOPER') {
      throw new ForbiddenError('Managers can only invite users with the DEVELOPER role');
    }

    const inviteToken = jwt.sign(
      { type: 'team_invite', teamId, email: email.toLowerCase(), role: requestedRole },
      getJwtSecret(),
      { expiresIn: '7d' }
    );

    const acceptUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}?invite=${encodeURIComponent(inviteToken)}`;

    // Async background dispatch log (ready for SMTP / queue transport)
    setImmediate(() => {
      logger.info('Queued team invitation email', { teamId, email, role: requestedRole });
    });

    res.status(201).json({
      success: true,
      message: 'Invitation link generated',
      data: { inviteToken, acceptUrl },
    });
  } catch (err) {
    next(err);
  }
};

export const acceptInvitation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { token } = req.body;
    const userId = req.user!.id;

    let payload: { type: string; teamId: string; email: string; role: 'ADMIN' | 'MANAGER' | 'DEVELOPER' };
    try {
      payload = jwt.verify(token, getJwtSecret()) as typeof payload;
    } catch {
      throw new UnauthorizedError('Invalid or expired invitation link');
    }

    if (payload.type !== 'team_invite' || payload.email !== req.user!.email.toLowerCase()) {
      throw new ForbiddenError('This invitation link does not belong to your account');
    }

    const existing = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId: payload.teamId, userId } },
    });
    if (existing) {
      res.status(200).json({ success: true, message: 'Already a member of this team', data: existing });
      return;
    }

    const added = await prisma.$transaction(async (tx) => {
      const member = await tx.teamMember.create({
        data: { teamId: payload.teamId, userId, role: payload.role },
      });
      await tx.activityLog.create({
        data: {
          action: 'TEAM_INVITATION',
          details: `${req.user!.email} accepted invitation as ${payload.role}`,
          userId,
        },
      });
      return member;
    }, { maxWait: 10000, timeout: 15000 });

    await cacheService.del(`user:${userId}:teams`);
    res.status(201).json({ success: true, message: 'Invitation accepted', data: added });
  } catch (err) {
    next(err);
  }
};
