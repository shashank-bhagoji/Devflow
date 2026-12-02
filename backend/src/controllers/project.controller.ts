import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { NotFoundError, ForbiddenError } from '../utils/errors.js';
import { cacheService } from '../services/cache.service.js';
import { socketService } from '../sockets/socket.service.js';

export const createProjectSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Project name is required'),
    key: z.string().min(2).max(10).toUpperCase(),
    description: z.string().optional(),
    teamId: z.string().uuid('Valid team ID required'),
  }),
});

export const updateProjectSchema = z.object({
  body: z.object({
    name: z.string().min(2, 'Project name must be at least 2 characters').optional(),
    key: z.string().min(2).max(10).toUpperCase().optional(),
    description: z.string().optional().nullable(),
  }),
});

export const getProjects = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { teamId } = req.query;
    const userId = req.user!.id;

    const whereClause: any = {
      team: {
        members: {
          some: { userId },
        },
      },
    };

    if (teamId && typeof teamId === 'string') {
      whereClause.teamId = teamId;
    }

    const projects = await prisma.project.findMany({
      where: whereClause,
      include: {
        team: { select: { id: true, name: true } },
        owner: { select: { id: true, fullName: true, email: true } },
        _count: {
          select: { tasks: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.status(200).json({ success: true, data: projects });
  } catch (err) {
    next(err);
  }
};

export const getProjectById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const project = await prisma.project.findFirst({
      where: {
        id,
        team: {
          members: {
            some: { userId },
          },
        },
      },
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
          },
        },
        owner: { select: { id: true, fullName: true, email: true } },
        tasks: {
          include: {
            assignee: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
            creator: { select: { id: true, fullName: true, email: true } },
            _count: { select: { comments: true, attachments: true } },
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (!project) {
      throw new NotFoundError('Project not found or you lack permission to view it');
    }

    res.status(200).json({ success: true, data: project });
  } catch (err) {
    next(err);
  }
};

export const createProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { name, key, description, teamId } = req.body;

    // Only team ADMIN or MANAGER can create projects in this team
    const membership = await prisma.teamMember.findUnique({
      where: { teamId_userId: { teamId, userId } },
    });

    if (!membership || (membership.role !== 'ADMIN' && membership.role !== 'MANAGER')) {
      throw new ForbiddenError('Only team Admins and Managers can create projects');
    }

    const project = await prisma.$transaction(async (tx) => {
      const newProj = await tx.project.create({
        data: {
          name,
          key: key.toUpperCase(),
          description,
          teamId,
          ownerId: userId,
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'PROJECT_CREATED',
          details: `Project "${name}" [${key.toUpperCase()}] was created`,
          userId,
          projectId: newProj.id,
        },
      });

      return newProj;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(project.id, 'project:created', project);

    res.status(201).json({ success: true, message: 'Project created successfully', data: project });
  } catch (err) {
    next(err);
  }
};

export const getProjectActivities = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const project = await prisma.project.findFirst({
      where: {
        id,
        team: { members: { some: { userId } } },
      },
      select: { id: true },
    });

    if (!project) {
      throw new NotFoundError('Project not found or you lack permission to view its activity');
    }

    const activities = await prisma.activityLog.findMany({
      where: { projectId: id },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.status(200).json({ success: true, data: activities });
  } catch (err) {
    next(err);
  }
};

export const updateProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const { name, key, description } = req.body;

    const existing = await prisma.project.findUnique({
      where: { id },
      include: {
        team: { include: { members: { where: { userId } } } },
      },
    });

    if (!existing) throw new NotFoundError('Project not found');
    const membership = existing.team.members[0];
    if (!membership || (membership.role !== 'ADMIN' && membership.role !== 'MANAGER')) {
      throw new ForbiddenError('Only team Admins and Managers can update projects');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const proj = await tx.project.update({
        where: { id },
        data: {
          ...(name !== undefined ? { name } : {}),
          ...(key !== undefined ? { key: key.toUpperCase() } : {}),
          ...(description !== undefined ? { description } : {}),
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'PROJECT_UPDATED',
          details: `Updated project "${proj.name}" [${proj.key}]`,
          userId,
          projectId: id,
        },
      });

      return proj;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(id, 'project:updated', updated);
    res.status(200).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const deleteProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const existing = await prisma.project.findUnique({
      where: { id },
      include: {
        team: { include: { members: { where: { userId } } } },
      },
    });

    if (!existing) throw new NotFoundError('Project not found');
    const membership = existing.team.members[0];
    if (!membership || (membership.role !== 'ADMIN' && membership.role !== 'MANAGER')) {
      throw new ForbiddenError('Only team Admins and Managers can delete projects');
    }

    await prisma.$transaction(async (tx) => {
      await tx.activityLog.create({
        data: {
          action: 'PROJECT_UPDATED',
          details: `Deleted project "${existing.name}" [${existing.key}]`,
          userId,
          projectId: null,
        },
      });
      await tx.project.delete({ where: { id } });
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(id, 'project:deleted', { id });
    res.status(200).json({ success: true, message: 'Project deleted successfully' });
  } catch (err) {
    next(err);
  }
};
