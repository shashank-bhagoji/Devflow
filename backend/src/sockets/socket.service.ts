import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/prisma.js';
import { getJwtSecret } from '../config/env.js';

export class SocketService {
  private static instance: SocketService;
  private io: Server | null = null;

  public static getInstance(): SocketService {
    if (!SocketService.instance) {
      SocketService.instance = new SocketService();
    }
    return SocketService.instance;
  }

  public init(httpServer: HttpServer, allowedOrigins: string[] | string) {
    const origins = Array.isArray(allowedOrigins) ? allowedOrigins : [allowedOrigins];
    this.io = new Server(httpServer, {
      cors: {
        origin: (origin, callback) => {
          if (
            !origin ||
            origins.includes('*') ||
            origins.includes(origin) ||
            process.env.NODE_ENV !== 'production'
          ) {
            return callback(null, true);
          }
          return callback(new Error(`Socket.IO CORS blocked for origin: ${origin}`));
        },
        methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
        credentials: true,
      },
    });

    // Strict JWT authentication for WebSockets (rejects missing, invalid, or unapproved users)
    this.io.use(async (socket: Socket, next) => {
      try {
        const rawAuth = socket.handshake.auth?.token || socket.handshake.headers?.authorization;
        const token = typeof rawAuth === 'string' ? rawAuth.replace(/^Bearer\s+/i, '').trim() : '';

        if (!token) {
          return next(new Error('Authentication error: Token missing'));
        }

        const secret = getJwtSecret();
        const decoded = jwt.verify(token, secret) as { id: string; email: string };

        const user = await prisma.user.findUnique({
          where: { id: decoded.id },
          select: { id: true, email: true, role: true, status: true },
        });

        if (!user) {
          return next(new Error('Authentication error: User not found'));
        }
        if (user.status !== 'APPROVED') {
          return next(new Error('Authentication error: Account not approved'));
        }

        socket.data.user = user;
        next();
      } catch {
        next(new Error('Authentication error: Invalid or expired token'));
      }
    });

    this.io.on('connection', (socket: Socket) => {
      const user = socket.data.user as { id: string; email: string; role: string };
      console.log(`[Socket] Authenticated user connected: ${user.email} (${socket.id})`);

      // Join user-specific room for personal notifications
      socket.join(`user:${user.id}`);

      // Join admin-only room only when verified global role is ADMIN
      if (user.role === 'ADMIN') {
        socket.join('admins');
      }

      if (this.io) {
        this.io.emit('clients:online', this.io.engine.clientsCount);
      }

      // Verify project team membership before joining any project room
      socket.on('join:project', async (projectId: string) => {
        if (!projectId) return;
        try {
          const membership = await prisma.project.findFirst({
            where: {
              id: String(projectId),
              team: {
                members: {
                  some: { userId: user.id },
                },
              },
            },
            select: { id: true },
          });

          if (!membership) {
            socket.emit('error', { message: 'Forbidden: you are not a member of this project' });
            return;
          }

          socket.join(`project:${projectId}`);
          console.log(`[Socket] ${user.email} joined project room: project:${projectId}`);
        } catch {
          socket.emit('error', { message: 'Failed to verify project room membership' });
        }
      });

      socket.on('leave:project', (projectId: string) => {
        socket.leave(`project:${projectId}`);
      });

      socket.on('disconnect', () => {
        console.log(`[Socket] Disconnected: ${user.email} (${socket.id})`);
        if (this.io) {
          this.io.emit('clients:online', this.io.engine.clientsCount);
        }
      });
    });

    return this.io;
  }

  public emitToProject(projectId: string, event: string, payload: any) {
    if (this.io) {
      this.io.to(`project:${projectId}`).emit(event, payload);
    }
  }

  public emitToUser(userId: string, event: string, payload: any) {
    if (this.io) {
      this.io.to(`user:${userId}`).emit(event, payload);
    }
  }

  public emitToAdmins(event: string, payload: any) {
    if (this.io) {
      this.io.to('admins').emit(event, payload);
    }
  }

  public disconnectUser(userId: string) {
    if (this.io) {
      this.io.in(`user:${userId}`).disconnectSockets(true);
    }
  }

  public emitGlobal(event: string, payload: any) {
    if (this.io) {
      this.io.emit(event, payload);
    }
  }
}

export const socketService = SocketService.getInstance();
