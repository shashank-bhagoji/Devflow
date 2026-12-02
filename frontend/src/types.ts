export type Role = 'ADMIN' | 'MANAGER' | 'DEVELOPER';

export type AccountStatus = 'APPROVED' | 'PENDING' | 'REJECTED';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'COMPLETED';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type TaskType = 'FEATURE' | 'BUG' | 'SUBTASK';

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  role: Role;
  status?: AccountStatus;
  requestedAt?: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  userId: string;
  role: Role;
  user: User;
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  members?: TeamMember[];
  currentUserRole?: Role;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description?: string;
  teamId: string;
  tasks?: Task[];
  _count?: {
    tasks: number;
  };
}

export interface Comment {
  id: string;
  content: string;
  taskId: string;
  createdAt: string;
  author: User;
}

export interface Attachment {
  id: string;
  filename: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  taskType?: TaskType;
  parentTaskId?: string;
  parentTask?: {
    id: string;
    title: string;
    taskType?: TaskType;
    status: TaskStatus;
  };
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  orderIndex: number;
  projectId: string;
  creatorId: string;
  assigneeId?: string;
  assignee?: User;
  creator?: User;
  comments?: Comment[];
  attachments?: Attachment[];
  _count?: {
    comments: number;
    attachments: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  details: string;
  createdAt: string;
  user: {
    fullName: string;
    email: string;
  };
}
