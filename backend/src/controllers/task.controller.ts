import { Request, Response, NextFunction } from 'express';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { NotFoundError, ForbiddenError, BadRequestError } from '../utils/errors.js';
import { socketService } from '../sockets/socket.service.js';

const ALLOWED_ATTACHMENT_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
] as const;

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads', 'attachments');

export const uploadAttachmentSchema = z.object({
  body: z.object({
    filename: z.string().trim().min(1, 'Filename is required').max(200),
    mimeType: z.enum(ALLOWED_ATTACHMENT_MIMES, {
      errorMap: () => ({ message: 'Unsupported file type. Allowed: PNG, JPEG, WEBP, PDF, TXT' }),
    }),
    contentBase64: z.string().min(1, 'File content is required'),
  }),
});

const validDateString = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'dueDate must be a valid date string',
  });

export const createTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Task title is required').max(200, 'Title cannot exceed 200 characters'),
    description: z.string().max(2000, 'Description cannot exceed 2000 characters').optional().nullable(),
    status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).default('TODO'),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
    taskType: z.enum(['FEATURE', 'BUG', 'SUBTASK']).default('FEATURE'),
    parentTaskId: z.string().uuid('Valid parentTaskId UUID is required').optional().nullable(),
    dueDate: validDateString.optional().nullable(),
    projectId: z.string().uuid('Valid projectId UUID is required'),
    assigneeId: z.string().uuid('Valid assigneeId UUID is required').optional().nullable(),
  }),
});

export const getTasksQuerySchema = z.object({
  query: z.object({
    projectId: z.string().uuid('Invalid projectId UUID').optional(),
    status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    assigneeId: z.string().uuid('Invalid assigneeId UUID').optional(),
    search: z.string().max(200).optional(),
    page: z
      .string()
      .regex(/^\d+$/, 'page must be a positive integer')
      .refine((v) => Number(v) >= 1, 'page must be at least 1')
      .optional(),
    limit: z
      .string()
      .regex(/^\d+$/, 'limit must be a positive integer')
      .refine((v) => Number(v) >= 1 && Number(v) <= 100, 'limit must be between 1 and 100')
      .optional(),
  }),
});

export const updateTaskStatusSchema = z.object({
  body: z.object({
    status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']),
    orderIndex: z.number().optional(),
  }),
});

export const updateTaskSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1, 'Task title cannot be empty').max(200).optional(),
    description: z.string().max(2000).optional().nullable(),
    taskType: z.enum(['FEATURE', 'BUG', 'SUBTASK']).optional(),
    parentTaskId: z.string().uuid('Valid parentTaskId UUID is required').optional().nullable(),
    status: z.enum(['TODO', 'IN_PROGRESS', 'COMPLETED']).optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
    dueDate: validDateString.optional().nullable(),
    assigneeId: z.string().uuid('Valid assigneeId UUID is required').optional().nullable(),
  }),
});

export const addCommentSchema = z.object({
  body: z.object({
    content: z
      .string()
      .trim()
      .min(1, 'Comment text is required')
      .max(1000, 'Comment cannot exceed 1000 characters'),
  }),
});

const taskInclude = {
  assignee: { select: { id: true, fullName: true, email: true, avatarUrl: true, role: true } },
  creator: { select: { id: true, fullName: true, email: true, role: true } },
  parentTask: { select: { id: true, title: true, taskType: true, status: true } },
  attachments: {
    select: { id: true, filename: true, fileUrl: true, fileSize: true, mimeType: true, createdAt: true },
    orderBy: { createdAt: 'desc' as const },
  },
  _count: { select: { comments: true, attachments: true } },
  comments: {
    include: {
      author: { select: { id: true, fullName: true, email: true, avatarUrl: true, role: true } },
    },
    orderBy: { createdAt: 'asc' as const },
  },
};

/**
 * Validates parentTaskId belongs to the same project and does not create a self or circular relationship.
 */
const validateParentTask = async (
  parentTaskId: string,
  projectId: string,
  currentTaskId?: string
): Promise<void> => {
  if (currentTaskId && parentTaskId === currentTaskId) {
    throw new BadRequestError('A task cannot be its own parent');
  }

  const parent = await prisma.task.findUnique({
    where: { id: parentTaskId },
    select: { id: true, projectId: true, parentTaskId: true },
  });

  if (!parent || parent.projectId !== projectId) {
    throw new BadRequestError('Parent task must exist and belong to the same project');
  }

  // Walk ancestor chain to prevent circular subtask hierarchies
  if (currentTaskId) {
    const visited = new Set<string>([currentTaskId, parent.id]);
    let cursorParentId = parent.parentTaskId;
    while (cursorParentId) {
      if (visited.has(cursorParentId)) {
        throw new BadRequestError('Circular subtask relationship is not allowed');
      }
      visited.add(cursorParentId);
      const ancestor = await prisma.task.findUnique({
        where: { id: cursorParentId },
        select: { parentTaskId: true },
      });
      cursorParentId = ancestor?.parentTaskId ?? null;
    }
  }
};

/**
 * Loads a task and verifies the requesting user belongs to its project team.
 * Returns the task along with the user's team-specific membership role.
 */
const getTaskWithTeamRole = async (taskId: string, userId: string) => {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    include: {
      project: {
        include: {
          team: {
            include: {
              members: { where: { userId } },
            },
          },
        },
      },
    },
  });

  if (!task) {
    throw new NotFoundError('Task not found');
  }
  if (task.project.team.members.length === 0) {
    throw new ForbiddenError('Access forbidden: you are not a member of this project');
  }

  return {
    task,
    teamRole: task.project.team.members[0].role,
  };
};

export const getAllProjectTasks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { projectId, status, priority, assigneeId, search, page = '1', limit = '50' } = req.query;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));
    const skip = (pageNum - 1) * limitNum;

    const where: any = {
      ...(projectId && typeof projectId === 'string' ? { projectId } : {}),
      ...(status ? { status } : {}),
      ...(priority ? { priority } : {}),
      ...(assigneeId ? { assigneeId: assigneeId as string } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search as string, mode: 'insensitive' } },
              { description: { contains: search as string, mode: 'insensitive' } },
            ],
          }
        : {}),
      project: {
        team: {
          members: {
            some: { userId },
          },
        },
      },
    };

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        include: taskInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limitNum,
      }),
      prisma.task.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      data: tasks,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getTasks = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { projectId, status, priority, assigneeId, search, page = '1', limit = '50' } = req.query;
    const userId = req.user!.id;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));
    const skip = (pageNum - 1) * limitNum;

    const where: any = {
      project: {
        team: {
          members: {
            some: { userId },
          },
        },
      },
    };

    if (projectId) where.projectId = projectId as string;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigneeId) where.assigneeId = assigneeId as string;
    if (search) {
      where.OR = [
        { title: { contains: search as string, mode: 'insensitive' } },
        { description: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        include: {
          ...taskInclude,
          _count: { select: { comments: true, attachments: true } },
        },
        orderBy: [{ orderIndex: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: limitNum,
      }),
      prisma.task.count({ where }),
    ]);

    res.status(200).json({
      success: true,
      data: tasks,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const createTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { title, description, status, priority, taskType, parentTaskId, dueDate, projectId, assigneeId } = req.body;

    const project = await prisma.project.findFirst({
      where: {
        id: projectId,
        team: {
          members: { some: { userId } },
        },
      },
      include: {
        team: {
          include: {
            members: { where: { userId } },
          },
        },
      },
    });

    if (!project || project.team.members.length === 0) {
      throw new ForbiddenError('Project not found or you are not a member of its team');
    }

    const teamRole = project.team.members[0].role;
    const effectiveType = taskType || 'FEATURE';

    // Team-specific Developer task creation & assignment restrictions
    if (teamRole === 'DEVELOPER') {
      if (effectiveType === 'FEATURE') {
        throw new ForbiddenError('Team developers can only create BUG or SUBTASK items');
      }
      if (assigneeId && assigneeId !== userId) {
        throw new ForbiddenError('Team developers can only assign tasks to themselves or leave them unassigned');
      }
    }

    // Strict SUBTASK vs FEATURE/BUG parent-task validation
    if (effectiveType === 'SUBTASK' && !parentTaskId) {
      throw new BadRequestError('Every SUBTASK must have a valid parentTaskId');
    }
    if ((effectiveType === 'FEATURE' || effectiveType === 'BUG') && parentTaskId) {
      throw new BadRequestError(`${effectiveType} tasks cannot have a parentTaskId`);
    }

    if (parentTaskId) {
      await validateParentTask(parentTaskId, projectId);
    }

    if (assigneeId) {
      const assigneeMembership = await prisma.teamMember.findUnique({
        where: {
          teamId_userId: {
            teamId: project.teamId,
            userId: assigneeId,
          },
        },
      });
      if (!assigneeMembership) {
        throw new BadRequestError('Assignee must be a member of the project team');
      }
    }

    const taskCount = await prisma.task.count({ where: { projectId, status: status || 'TODO' } });

    const task = await prisma.$transaction(async (tx) => {
      const newTask = await tx.task.create({
        data: {
          title,
          description: description ?? null,
          taskType: taskType || 'FEATURE',
          parentTaskId: parentTaskId || null,
          status: status || 'TODO',
          priority: priority || 'MEDIUM',
          dueDate: dueDate ? new Date(dueDate) : null,
          projectId,
          creatorId: userId,
          assigneeId: assigneeId || null,
          orderIndex: taskCount * 1000,
        },
        include: taskInclude,
      });

      await tx.activityLog.create({
        data: {
          action: 'TASK_CREATED',
          details: `Created ${newTask.taskType} "${title}"`,
          userId,
          projectId,
          taskId: newTask.id,
        },
      });

      if (assigneeId) {
        await tx.activityLog.create({
          data: {
            action: 'TASK_ASSIGNED',
            details: `Assigned "${title}" to member ${assigneeId}`,
            userId,
            projectId,
            taskId: newTask.id,
          },
        });
      }

      return newTask;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(projectId, 'task:created', task);

    if (assigneeId && assigneeId !== userId) {
      socketService.emitToUser(assigneeId, 'notification:assigned', {
        taskId: task.id,
        title: task.title,
        message: `You were assigned to task: ${task.title}`,
      });
    }

    res.status(201).json({ success: true, message: 'Task created successfully', data: task });
  } catch (err) {
    next(err);
  }
};

export const updateTaskStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, orderIndex } = req.body;
    const userId = req.user!.id;

    const { task, teamRole } = await getTaskWithTeamRole(id, userId);

    // Assigned task: only assignee can change status; Unassigned task: team ADMIN/MANAGER only
    if (task.assigneeId && task.assigneeId !== userId) {
      throw new ForbiddenError('Only the assigned user can change this task status');
    }
    if (!task.assigneeId && teamRole === 'DEVELOPER') {
      throw new ForbiddenError('Team developers cannot change status of unassigned tasks');
    }

    const updatedTask = await prisma.$transaction(async (tx) => {
      const updated = await tx.task.update({
        where: { id },
        data: {
          status,
          ...(orderIndex !== undefined ? { orderIndex } : {}),
        },
        include: taskInclude,
      });

      await tx.activityLog.create({
        data: {
          action: 'TASK_STATUS_CHANGED',
          details: `Moved "${updated.title}" to ${status}`,
          userId,
          projectId: task.projectId,
          taskId: id,
        },
      });

      return updated;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(task.projectId, 'task:updated', updatedTask);

    res.status(200).json({ success: true, message: 'Task status updated', data: updatedTask });
  } catch (err) {
    next(err);
  }
};

export const updateTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const { title, description, taskType, parentTaskId, status, priority, dueDate, assigneeId } = req.body;

    const { task, teamRole } = await getTaskWithTeamRole(id, userId);

    if (teamRole === 'DEVELOPER') {
      if (task.creatorId !== userId && task.assigneeId !== userId) {
        throw new ForbiddenError('Team developers can only edit their own tasks');
      }
      if (taskType === 'FEATURE') {
        throw new ForbiddenError('Team developers cannot change taskType to FEATURE');
      }
      if (assigneeId && assigneeId !== userId) {
        throw new ForbiddenError('Team developers cannot assign tasks to other members');
      }
    }

    const nextType = taskType ?? task.taskType;
    const nextParentId = parentTaskId !== undefined ? parentTaskId : task.parentTaskId;
    if (nextType === 'SUBTASK' && !nextParentId) {
      throw new BadRequestError('Every SUBTASK must have a valid parentTaskId');
    }
    if ((nextType === 'FEATURE' || nextType === 'BUG') && nextParentId) {
      throw new BadRequestError(`${nextType} tasks cannot have a parentTaskId`);
    }

    if (nextParentId) {
      await validateParentTask(nextParentId, task.projectId, id);
    }

    if (status !== undefined) {
      if (task.assigneeId && task.assigneeId !== userId) {
        throw new ForbiddenError('Only the assigned user can change this task status');
      }
      if (!task.assigneeId && teamRole === 'DEVELOPER') {
        throw new ForbiddenError('Team developers cannot change status of unassigned tasks');
      }
    }

    if (assigneeId) {
      const assigneeMembership = await prisma.teamMember.findUnique({
        where: {
          teamId_userId: {
            teamId: task.project.teamId,
            userId: assigneeId,
          },
        },
      });
      if (!assigneeMembership) {
        throw new BadRequestError('Assignee must be a member of the project team');
      }
    }

    const updatedTask = await prisma.$transaction(async (tx) => {
      const updated = await tx.task.update({
        where: { id },
        data: {
          ...(title !== undefined ? { title } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(taskType !== undefined ? { taskType } : {}),
          ...(parentTaskId !== undefined ? { parentTaskId } : {}),
          ...(status !== undefined ? { status } : {}),
          ...(priority !== undefined ? { priority } : {}),
          ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
          ...(assigneeId !== undefined ? { assigneeId } : {}),
        },
        include: taskInclude,
      });

      await tx.activityLog.create({
        data: {
          action: 'TASK_UPDATED',
          details: `Updated task "${updated.title}"`,
          userId,
          projectId: task.projectId,
          taskId: id,
        },
      });

      if (assigneeId !== undefined && assigneeId !== task.assigneeId) {
        await tx.activityLog.create({
          data: {
            action: 'TASK_ASSIGNED',
            details: assigneeId
              ? `Reassigned "${updated.title}" to member ${assigneeId}`
              : `Unassigned "${updated.title}"`,
            userId,
            projectId: task.projectId,
            taskId: id,
          },
        });
      }

      return updated;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(task.projectId, 'task:updated', updatedTask);
    res.status(200).json({ success: true, data: updatedTask });
  } catch (err) {
    next(err);
  }
};

export const deleteTask = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const { task, teamRole } = await getTaskWithTeamRole(id, userId);

    if (teamRole === 'DEVELOPER' && task.creatorId !== userId) {
      throw new ForbiddenError('Only team Admin, Manager, or creator can delete a task');
    }

    await prisma.$transaction(async (tx) => {
      await tx.activityLog.create({
        data: {
          action: 'TASK_UPDATED',
          details: `Deleted task "${task.title}"`,
          userId,
          projectId: task.projectId,
          taskId: null,
        },
      });
      await tx.task.delete({ where: { id } });
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(task.projectId, 'task:deleted', { id });

    res.status(200).json({ success: true, message: 'Task deleted' });
  } catch (err) {
    next(err);
  }
};

export const uploadAttachment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { filename, mimeType, contentBase64 } = req.body;
    const userId = req.user!.id;

    const { task } = await getTaskWithTeamRole(id, userId);

    const cleanBase64 = contentBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_ATTACHMENT_BYTES) {
      throw new BadRequestError('Attachment file size must be between 1 byte and 5 MB');
    }

    const safeBaseName = path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageName = `${crypto.randomUUID()}-${safeBaseName}`;
    await fs.mkdir(UPLOAD_ROOT, { recursive: true });
    await fs.writeFile(path.join(UPLOAD_ROOT, storageName), buffer);

    const attachment = await prisma.$transaction(async (tx) => {
      const created = await tx.attachment.create({
        data: {
          filename: safeBaseName,
          fileUrl: storageName,
          fileSize: buffer.length,
          mimeType,
          taskId: id,
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'TASK_UPDATED',
          details: `Uploaded attachment "${safeBaseName}" on "${task.title}"`,
          userId,
          projectId: task.projectId,
          taskId: id,
        },
      });

      return created;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(task.projectId, 'attachment:added', { taskId: id, attachment });
    res.status(201).json({ success: true, data: attachment });
  } catch (err) {
    next(err);
  }
};

export const downloadAttachment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id, attachmentId } = req.params;
    const userId = req.user!.id;

    await getTaskWithTeamRole(id, userId);

    const attachment = await prisma.attachment.findFirst({
      where: { id: attachmentId, taskId: id },
    });
    if (!attachment) {
      throw new NotFoundError('Attachment not found');
    }

    const filePath = path.join(UPLOAD_ROOT, path.basename(attachment.fileUrl));
    const fileBuffer = await fs.readFile(filePath).catch(() => null);
    if (!fileBuffer) {
      throw new NotFoundError('Attachment file not found on storage');
    }

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${attachment.filename}"`);
    res.status(200).send(fileBuffer);
  } catch (err) {
    next(err);
  }
};

export const addComment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const userId = req.user!.id;

    const { task } = await getTaskWithTeamRole(id, userId);

    const comment = await prisma.$transaction(async (tx) => {
      const newComment = await tx.comment.create({
        data: {
          content,
          taskId: id,
          authorId: userId,
        },
        include: {
          author: { select: { id: true, fullName: true, email: true, avatarUrl: true, role: true } },
        },
      });

      await tx.activityLog.create({
        data: {
          action: 'COMMENT_ADDED',
          details: `Commented on "${task.title}"`,
          userId,
          projectId: task.projectId,
          taskId: id,
        },
      });

      return newComment;
    }, { maxWait: 10000, timeout: 15000 });

    socketService.emitToProject(task.projectId, 'comment:added', {
      taskId: id,
      comment,
    });

    res.status(201).json({ success: true, data: comment });
  } catch (err) {
    next(err);
  }
};

export const getTaskDetails = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    await getTaskWithTeamRole(id, userId);

    const task = await prisma.task.findUnique({
      where: { id },
      include: {
        ...taskInclude,
        attachments: true,
        activities: {
          include: {
            user: { select: { id: true, fullName: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    res.status(200).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
};
