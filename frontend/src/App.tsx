import React, { useState, useEffect, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { Navbar } from './components/Navbar';
import { KanbanBoard } from './components/KanbanBoard';
import { AllTasksView } from './components/AllTasksView';
import { TeamMembersView } from './components/TeamMembersView';
import { AnalyticsView } from './components/AnalyticsView';
import { CreateTaskModal } from './components/CreateTaskModal';
import { CreateProjectModal } from './components/CreateProjectModal';
import { InviteMemberModal } from './components/InviteMemberModal';
import { TaskDetailsModal } from './components/TaskDetailsModal';
import { SettingsModal } from './components/SettingsModal';
import { LoginPage } from './components/LoginPage';
import { Project, Task, Team, User, TaskStatus, TaskPriority, Role } from './types';
import { ApiClient, BACKEND_URL } from './api';

export const App: React.FC = () => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  // Active Approved Members (Fetched directly from Neon DB)
  const [approvedUsers, setApprovedUsers] = useState<User[]>([]);

  // Pending Requests (Fetched directly from Neon DB)
  const [pendingRequests, setPendingRequests] = useState<User[]>([]);

  // Tasks (Fetched directly from Neon DB - ONLY what exists in Neon DB is shown)
  const [tasks, setTasks] = useState<Task[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('BOARD');

  const [searchQuery, setSearchQuery] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>('ALL');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState<string>('ALL');
  const [taskPage, setTaskPage] = useState<number>(1);
  const [taskPagination, setTaskPagination] = useState<{ total: number; page: number; totalPages: number }>({
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [createInitialStatus, setCreateInitialStatus] = useState<TaskStatus>('TODO');
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);
  const [isInviteMemberOpen, setIsInviteMemberOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  // Active Logged-in User (MUST be authenticated via valid JWT, never trusted from plain localStorage)
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(() => Boolean(ApiClient.getToken()));
  const [socket, setSocket] = useState<Socket | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(1);

  // Fetch all workspace data from Neon DB using authenticated JWT requests
  const fetchWorkspaceData = useCallback(async () => {
    if (!ApiClient.getToken()) return;
    try {
      // Accept ?invite= token automatically if present in URL
      const urlParams = new URLSearchParams(window.location.search);
      const inviteToken = urlParams.get('invite');
      if (inviteToken) {
        await ApiClient.authFetch('/api/v1/teams/invitations/accept', {
          method: 'POST',
          body: JSON.stringify({ token: inviteToken }),
        });
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      const taskParams = new URLSearchParams();
      if (selectedProjectId) taskParams.set('projectId', selectedProjectId);
      if (searchQuery.trim()) taskParams.set('search', searchQuery.trim());
      if (taskStatusFilter !== 'ALL') taskParams.set('status', taskStatusFilter);
      if (taskPriorityFilter !== 'ALL') taskParams.set('priority', taskPriorityFilter);
      taskParams.set('page', String(taskPage));
      taskParams.set('limit', '20');

      const requests: Promise<Response>[] = [
        ApiClient.authFetch('/api/v1/teams'),
        ApiClient.authFetch('/api/v1/projects'),
        ApiClient.authFetch(`/api/tasks/all?${taskParams.toString()}`),
      ];
      if (currentUser?.role === 'ADMIN') {
        requests.push(ApiClient.authFetch('/api/auth/pending'));
        requests.push(ApiClient.authFetch('/api/auth/approved'));
      }

      const [teamsRes, projectsRes, tasksRes, pendingRes, approvedRes] = await Promise.all(requests);

      if (teamsRes.status === 401 || projectsRes.status === 401 || tasksRes.status === 401) {
        ApiClient.clearTokens();
        setCurrentUser(null);
        return;
      }

      if (pendingRes && pendingRes.ok) {
        const pData = await pendingRes.json();
        setPendingRequests(pData.data?.users || []);
      }

      let activeTeamList: Team[] = [];
      if (teamsRes.ok) {
        const tmData = await teamsRes.json();
        if (Array.isArray(tmData.data)) {
          activeTeamList = tmData.data;
          setTeams(tmData.data);
          setSelectedTeamId((prev) =>
            tmData.data.some((t: Team) => t.id === prev) ? prev : tmData.data[0]?.id || ''
          );
        }
      }

      // Derive workspace members from the user's own teams (never expose global user list to non-admins)
      if (currentUser?.role === 'ADMIN' && approvedRes && approvedRes.ok) {
        const aData = await approvedRes.json();
        if (Array.isArray(aData.data?.users)) {
          setApprovedUsers(aData.data.users);
        }
      } else if (activeTeamList.length > 0) {
        const currentTeam =
          activeTeamList.find((t) => t.id === selectedTeamId) || activeTeamList[0];
        const members = (currentTeam.members || []).map((m) => ({
          ...m.user,
          role: m.role,
          status: 'APPROVED' as const,
        }));
        setApprovedUsers(members);
      }

      if (projectsRes.ok) {
        const prData = await projectsRes.json();
        if (Array.isArray(prData.data)) {
          setProjects(prData.data);
          setSelectedProjectId((prev) =>
            prData.data.some((p: Project) => p.id === prev) ? prev : prData.data[0]?.id || ''
          );
        }
      }

      if (tasksRes.ok) {
        const tData = await tasksRes.json();
        setTasks(tData.data || []);
        if (tData.pagination) {
          setTaskPagination({
            total: tData.pagination.total ?? (tData.data?.length || 0),
            page: tData.pagination.page ?? taskPage,
            totalPages: tData.pagination.totalPages ?? 1,
          });
        }
      }
    } catch {
      setErrorBanner('Failed to sync workspace data from server.');
    }
  }, [currentUser?.role, selectedTeamId, selectedProjectId, searchQuery, taskStatusFilter, taskPriorityFilter, taskPage]);

  // Verify existing JWT on startup; clear any unverified legacy devflow_current_user session
  useEffect(() => {
    localStorage.removeItem('devflow_current_user');

    const verifyExistingSession = async () => {
      const token = ApiClient.getToken();
      if (!token) {
        setIsAuthChecking(false);
        return;
      }

      try {
        const res = await ApiClient.authFetch('/api/auth/me');
        if (res.ok) {
          const json = await res.json();
          const verifiedUser = json.data?.user;
          if (verifiedUser) {
            setCurrentUser(verifiedUser);
            return;
          }
        }
        ApiClient.clearTokens();
        setCurrentUser(null);
      } catch {
        ApiClient.clearTokens();
        setCurrentUser(null);
      } finally {
        setIsAuthChecking(false);
      }
    };

    verifyExistingSession();
  }, []);

  // Initialize authenticated Socket.IO connection and cross-tab real-time sync
  useEffect(() => {
    if (!currentUser) return;

    fetchWorkspaceData();

    // 1. Cross-tab real-time channel
    const channel = new BroadcastChannel('devflow_realtime');
    channel.onmessage = (event) => {
      const { type, data } = event.data || {};
      if (type === 'TASK_CREATED') {
        setTasks((prev) => [data, ...prev.filter((t) => t.id !== data.id && t.title !== data.title)]);
      } else if (type === 'TASK_STATUS_CHANGED') {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === data.id || (data.title && t.title === data.title)
              ? { ...t, status: data.status, updatedAt: new Date().toISOString() }
              : t
          )
        );
      } else if (type === 'COMMENT_ADDED') {
        setTasks((prev) =>
          prev.map((t) => {
            if (t.id === data.taskId || (data.taskTitle && t.title === data.taskTitle)) {
              const existing = t.comments || [];
              if (existing.some((c) => c.id === data.comment.id)) return t;
              return { ...t, comments: [...existing, data.comment] };
            }
            return t;
          })
        );
        setSelectedTask((prev) => {
          if (!prev || prev.id !== data.taskId) return prev;
          const existing = prev.comments || [];
          if (existing.some((c) => c.id === data.comment.id)) return prev;
          return { ...prev, comments: [...existing, data.comment] };
        });
      } else if (type === 'USER_APPROVED') {
        setApprovedUsers((prev) => [...prev.filter((u) => u.id !== data.id), data]);
        setPendingRequests((prev) => prev.filter((u) => u.id !== data.id));
      } else if (type === 'USER_REMOVED') {
        setApprovedUsers((prev) => prev.filter((u) => u.id !== data.id));
        setPendingRequests((prev) => prev.filter((u) => u.id !== data.id));
      } else if (type === 'USER_REGISTERED') {
        setPendingRequests((prev) => [data, ...prev.filter((u) => u.email !== data.email)]);
      }
    };

    // 2. Authenticated Socket.IO connection
    try {
      const socketServerUrl = import.meta.env.VITE_SOCKET_URL || BACKEND_URL;
      const s = io(socketServerUrl, {
        path: '/socket.io/',
        transports: ['websocket', 'polling'],
        auth: { token: ApiClient.getToken() },
        autoConnect: true,
      });

      s.on('connect', () => {
        fetchWorkspaceData();
        if (selectedProjectId) {
          s.emit('join:project', selectedProjectId);
        }
      });

      s.on('clients:online', (count: number) => {
        if (typeof count === 'number' && count >= 1) {
          setOnlineCount(count);
        }
      });

      s.on('task:updated', (updated: Task) => {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === updated.id || (updated.title && t.title === updated.title)
              ? { ...t, ...updated }
              : t
          )
        );
        setSelectedTask((prev) =>
          prev && (prev.id === updated.id || (updated.title && prev.title === updated.title))
            ? { ...prev, ...updated }
            : prev
        );
      });

      s.on('task:created', (newTask: Task) => {
        setTasks((prev) => [
          newTask,
          ...prev.filter((t) => t.id !== newTask.id && t.title !== newTask.title),
        ]);
      });

      s.on('task:deleted', ({ id }: { id: string }) => {
        setTasks((prev) => prev.filter((t) => t.id !== id));
        setSelectedTask((prev) => (prev?.id === id ? null : prev));
      });

      s.on('comment:added', ({ taskId, comment }: { taskId: string; comment: any }) => {
        setTasks((prev) =>
          prev.map((t) => {
            if (t.id !== taskId) return t;
            const existing = t.comments || [];
            if (
              existing.some(
                (c) =>
                  c.id === comment.id ||
                  (c.id.startsWith('comm-') &&
                    c.content === comment.content &&
                    c.author?.email === comment.author?.email)
              )
            ) {
              return {
                ...t,
                comments: existing.map((c) =>
                  c.id.startsWith('comm-') &&
                  c.content === comment.content &&
                  c.author?.email === comment.author?.email
                    ? comment
                    : c
                ),
              };
            }
            return { ...t, comments: [...existing, comment] };
          })
        );
        setSelectedTask((prev) => {
          if (!prev || prev.id !== taskId) return prev;
          const existing = prev.comments || [];
          if (
            existing.some(
              (c) =>
                c.id === comment.id ||
                (c.id.startsWith('comm-') &&
                  c.content === comment.content &&
                  c.author?.email === comment.author?.email)
            )
          ) {
            return {
              ...prev,
              comments: existing.map((c) =>
                c.id.startsWith('comm-') &&
                c.content === comment.content &&
                c.author?.email === comment.author?.email
                  ? comment
                  : c
              ),
            };
          }
          return { ...prev, comments: [...existing, comment] };
        });
      });

      s.on('user:approved', (approvedUser: User) => {
        setApprovedUsers((prev) => [...prev.filter((u) => u.id !== approvedUser.id), approvedUser]);
        setPendingRequests((prev) => prev.filter((u) => u.id !== approvedUser.id));
      });

      s.on('user:registered', (pendingUser: User) => {
        setPendingRequests((prev) => [
          pendingUser,
          ...prev.filter((u) => u.email !== pendingUser.email),
        ]);
      });

      s.on('user:removed', ({ id }: { id: string }) => {
        setApprovedUsers((prev) => prev.filter((u) => u.id !== id));
        setPendingRequests((prev) => prev.filter((u) => u.id !== id));
      });

      setSocket(s);

      return () => {
        channel.close();
        s.disconnect();
        setSocket(null);
      };
    } catch {
      return () => {
        channel.close();
      };
    }
  }, [currentUser?.id, fetchWorkspaceData]);

  // Join the selected project's Socket.IO room whenever it changes
  useEffect(() => {
    if (socket && selectedProjectId) {
      socket.emit('join:project', selectedProjectId);
    }
  }, [socket, selectedProjectId]);

  // Refresh workspace members whenever user opens Team Members or Create Task modal
  useEffect(() => {
    if (currentUser && (activeTab === 'MEMBERS' || isCreateTaskOpen)) {
      fetchWorkspaceData();
    }
  }, [currentUser?.id, activeTab, isCreateTaskOpen, fetchWorkspaceData]);

  const currentProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const handleStatusChange = async (id: string, newStatus: TaskStatus) => {
    const taskObj = tasks.find((t) => t.id === id);
    const previousStatus = taskObj?.status;
    setErrorBanner(null);

    setTasks((prev) =>
      prev.map((t) =>
        t.id === id ? { ...t, status: newStatus, updatedAt: new Date().toISOString() } : t
      )
    );
    if (selectedTask?.id === id) {
      setSelectedTask((prev) => (prev ? { ...prev, status: newStatus } : null));
    }

    try {
      const res = await ApiClient.authFetch(`/api/tasks/${id}/sync-status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        if (previousStatus) {
          setTasks((prev) =>
            prev.map((t) => (t.id === id ? { ...t, status: previousStatus } : t))
          );
          if (selectedTask?.id === id) {
            setSelectedTask((prev) => (prev ? { ...prev, status: previousStatus } : null));
          }
        }
        setErrorBanner(errJson?.message || errJson?.error?.message || 'Failed to update task status.');
      }
    } catch {
      if (previousStatus) {
        setTasks((prev) =>
          prev.map((t) => (t.id === id ? { ...t, status: previousStatus } : t))
        );
      }
      setErrorBanner('Network error while updating task status.');
    }
  };

  const handleCreateTask = async (taskData: {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    taskType?: import('./types').TaskType;
    parentTaskId?: string;
    dueDate?: string;
    assigneeId?: string;
  }) => {
    setErrorBanner(null);
    if (!selectedProjectId) {
      setErrorBanner('Please select or create a project first.');
      return;
    }

    try {
      const res = await ApiClient.authFetch('/api/tasks/sync-create', {
        method: 'POST',
        body: JSON.stringify({
          title: taskData.title,
          description: taskData.description,
          status: taskData.status,
          priority: taskData.priority,
          taskType: taskData.taskType,
          parentTaskId: taskData.parentTaskId,
          dueDate: taskData.dueDate,
          assigneeId: taskData.assigneeId,
          projectId: selectedProjectId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data?.id) {
        setErrorBanner(json?.message || json?.error?.message || 'Failed to create task.');
        return;
      }

      const savedTask: Task = json.data;
      setTasks((prev) => [savedTask, ...prev.filter((t) => t.id !== savedTask.id)]);
      try {
        const channel = new BroadcastChannel('devflow_realtime');
        channel.postMessage({ type: 'TASK_CREATED', data: savedTask });
        channel.close();
      } catch {}
    } catch {
      setErrorBanner('Network error while creating task.');
    }
  };

  const handleCreateProject = async (data: { name: string; key: string; description: string }) => {
    setErrorBanner(null);
    if (!selectedTeamId) {
      setErrorBanner('No workspace team selected.');
      return;
    }
    try {
      const res = await ApiClient.authFetch('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: data.name,
          key: data.key,
          description: data.description,
          teamId: selectedTeamId,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data?.id) {
        setErrorBanner(json?.error?.message || json?.message || 'Failed to create project.');
        return;
      }
      setProjects((prev) => [...prev, json.data]);
      setSelectedProjectId(json.data.id);
      setActiveTab('BOARD');
    } catch {
      setErrorBanner('Network error while creating project.');
    }
  };

  // When a user requests access from the Login screen (Requires password — no fallback)
  const handleRequestAccess = async (data: { email: string; fullName: string; role: Role; password?: string }) => {
    if (!data.password || data.password.length < 6) {
      throw new Error('A valid password (at least 6 characters) is required to register.');
    }

    const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: data.email,
        fullName: data.fullName,
        password: data.password,
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.error?.message || json?.message || 'Registration failed');
    }

    const createdUser = json.data?.user;
    const newReq: User = {
      id: createdUser?.id || `req-${Date.now()}`,
      email: data.email,
      fullName: data.fullName,
      role: data.role,
      status: 'PENDING',
      requestedAt: new Date().toISOString(),
    };
    setPendingRequests((prev) => [newReq, ...prev.filter((u) => u.email !== data.email)]);

    try {
      const channel = new BroadcastChannel('devflow_realtime');
      channel.postMessage({ type: 'USER_REGISTERED', data: newReq });
      channel.close();
    } catch {}
  };

  // Admin approves user request (Updates in Neon DB)
  const handleApproveUser = async (userId: string) => {
    const target = pendingRequests.find((u) => u.id === userId);
    if (!target) return;

    try {
      const res = await ApiClient.authFetch(`/api/auth/approve/${userId}`, {
        method: 'PATCH',
      });
      if (!res.ok) return;
    } catch {
      return;
    }

    const approvedUser: User = {
      ...target,
      status: 'APPROVED',
    };

    setApprovedUsers((prev) => [...prev.filter((u) => u.id !== approvedUser.id), approvedUser]);
    setPendingRequests((prev) => prev.filter((u) => u.id !== userId));

    try {
      const channel = new BroadcastChannel('devflow_realtime');
      channel.postMessage({ type: 'USER_APPROVED', data: approvedUser });
      channel.close();
    } catch {}
  };

  // Admin rejects user request (Deletes from Neon DB)
  const handleRejectUser = async (userId: string) => {
    try {
      const res = await ApiClient.authFetch(`/api/auth/reject/${userId}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
    } catch {
      return;
    }

    setPendingRequests((prev) => prev.filter((u) => u.id !== userId));
    try {
      const channel = new BroadcastChannel('devflow_realtime');
      channel.postMessage({ type: 'USER_REMOVED', data: { id: userId } });
      channel.close();
    } catch {}
  };

  // Admin removes/deletes an approved member (Deletes from Neon DB)
  const handleRemoveUser = async (userId: string) => {
    try {
      const res = await ApiClient.authFetch(`/api/auth/reject/${userId}`, {
        method: 'DELETE',
      });
      if (!res.ok) return;
    } catch {
      return;
    }

    setApprovedUsers((prev) => prev.filter((u) => u.id !== userId));
    try {
      const channel = new BroadcastChannel('devflow_realtime');
      channel.postMessage({ type: 'USER_REMOVED', data: { id: userId } });
      channel.close();
    } catch {}
  };

  // Direct Admin/Manager team invite (persisted via /api/v1/teams/:teamId/invite — no fake fallback)
  const handleDirectInvite = async (email: string, role: Role) => {
    setErrorBanner(null);
    if (!selectedTeamId) {
      setErrorBanner('No workspace team selected.');
      return;
    }
    try {
      const res = await ApiClient.authFetch(`/api/v1/teams/${selectedTeamId}/invite`, {
        method: 'POST',
        body: JSON.stringify({ email, role }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorBanner(json?.error?.message || json?.message || 'Failed to invite team member.');
        return;
      }
      await fetchWorkspaceData();
    } catch {
      setErrorBanner('Network error while inviting team member.');
    }
  };

  const handleAddComment = async (taskId: string, content: string) => {
    setErrorBanner(null);
    try {
      const res = await ApiClient.authFetch(`/api/tasks/${taskId}/sync-comment`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data?.id) {
        setErrorBanner(json?.message || json?.error?.message || 'Failed to save comment.');
        return;
      }
      const savedComment = json.data;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                comments: (t.comments || []).some((c) => c.id === savedComment.id)
                  ? t.comments
                  : [...(t.comments || []), savedComment],
              }
            : t
        )
      );
      setSelectedTask((prev) =>
        prev && prev.id === taskId
          ? {
              ...prev,
              comments: (prev.comments || []).some((c) => c.id === savedComment.id)
                ? prev.comments
                : [...(prev.comments || []), savedComment],
            }
          : prev
      );
      try {
        const channel = new BroadcastChannel('devflow_realtime');
        channel.postMessage({ type: 'COMMENT_ADDED', data: { taskId, comment: savedComment } });
        channel.close();
      } catch {}
    } catch {
      setErrorBanner('Network error while saving comment.');
    }
  };

  const handleUploadAttachment = async (
    taskId: string,
    file: { filename: string; mimeType: string; contentBase64: string }
  ) => {
    const res = await ApiClient.authFetch(`/api/tasks/${taskId}/attachments`, {
      method: 'POST',
      body: JSON.stringify(file),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.data?.id) {
      throw new Error(json?.error?.message || json?.message || 'Failed to upload attachment.');
    }
    const saved = json.data;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, attachments: [saved, ...(t.attachments || [])] } : t
      )
    );
    setSelectedTask((prev) =>
      prev && prev.id === taskId
        ? { ...prev, attachments: [saved, ...(prev.attachments || [])] }
        : prev
    );
  };

  const handleLogout = async () => {
    await ApiClient.logout();
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
    setCurrentUser(null);
    setTasks([]);
    setApprovedUsers([]);
    setPendingRequests([]);
    setSelectedTask(null);
    setActiveTab('BOARD');
  };

  const filteredTasks = tasks.filter((t) => {
    // Show tasks matching the project, or show all sprint tasks if default workspace project
    if (selectedProjectId && t.projectId && t.projectId !== selectedProjectId && projects.length > 1) {
      return false;
    }
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      t.title.toLowerCase().includes(query) ||
      (t.description && t.description.toLowerCase().includes(query)) ||
      (t.assignee && t.assignee.fullName.toLowerCase().includes(query))
    );
  });

  // Verify JWT session before rendering workspace
  if (isAuthChecking) {
    return (
      <div className="min-h-screen w-screen bg-slate-950 flex flex-col items-center justify-center text-white gap-3 font-sans">
        <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center font-extrabold text-lg animate-pulse">
          DF
        </div>
        <p className="text-xs text-slate-400 tracking-wide">Verifying JWT session...</p>
      </div>
    );
  }

  // Gated: Show Login Page First
  if (!currentUser) {
    return (
      <LoginPage
        onLogin={(user) => {
          setCurrentUser(user);
        }}
        onRequestAccess={handleRequestAccess}
        pendingUsers={pendingRequests}
        approvedUsers={approvedUsers}
      />
    );
  }

  // Global Admin is used ONLY for global user approval/rejection
  const isGlobalAdmin = currentUser.role === 'ADMIN';
  // Team-specific role from the selected team drives all workspace/project/task UI permissions
  const selectedTeam = teams.find((t) => t.id === selectedTeamId) || teams[0];
  const teamRole: Role =
    selectedTeam?.currentUserRole ||
    selectedTeam?.members?.find((m) => m.userId === currentUser.id)?.role ||
    'DEVELOPER';
  const canManageTeam = teamRole === 'ADMIN' || teamRole === 'MANAGER';
  const teamUser: User = { ...currentUser, role: teamRole };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 font-sans">
      {/* Left Sidebar */}
      <Sidebar
        teams={teams}
        selectedTeamId={selectedTeamId}
        onSelectTeam={(teamId) => setSelectedTeamId(teamId)}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={(id) => setSelectedProjectId(id)}
        onOpenCreateProject={() => setIsCreateProjectOpen(true)}
        canCreateProject={canManageTeam}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        currentUser={teamUser}
        onLogout={handleLogout}
        pendingCount={pendingRequests.length}
      />

      {/* Main Board View */}
      <div className="flex flex-col flex-1 h-screen overflow-hidden">
        <Navbar
          currentProject={currentProject}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenCreateTask={() => {
            setCreateInitialStatus('TODO');
            setIsCreateTaskOpen(true);
          }}
          onlineCount={onlineCount}
          pendingRequests={pendingRequests}
          onApproveUser={handleApproveUser}
          onRejectUser={handleRejectUser}
          onOpenMembersTab={() => setActiveTab('MEMBERS')}
          isAdmin={isGlobalAdmin}
          currentUser={teamUser}
        />

        {/* Error Banner for failed API operations */}
        {errorBanner && (
          <div className="mx-6 mt-3 px-4 py-2.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center justify-between">
            <span>{errorBanner}</span>
            <button
              onClick={() => setErrorBanner(null)}
              className="font-bold text-rose-600 hover:text-rose-800 ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Tab-driven View Switching */}
        {activeTab === 'BOARD' && (
          projects.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
              <p className="text-base font-semibold text-slate-700 mb-1">
                {teams.length === 0 ? 'No Workspace Found' : 'No Projects in This Workspace Yet'}
              </p>
              <p className="text-xs text-slate-400 max-w-md mb-4">
                {teams.length === 0
                  ? 'You do not belong to any team workspace yet. Ask a team Admin or Manager to invite you.'
                  : canManageTeam
                  ? 'Create your first project from the sidebar (+ Active Projects) to start managing tasks.'
                  : 'Ask your team Admin or Manager to create a project in this workspace.'}
              </p>
              {teams.length > 0 && canManageTeam && (
                <button
                  onClick={() => setIsCreateProjectOpen(true)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition"
                >
                  Create Project
                </button>
              )}
            </div>
          ) : (
            <KanbanBoard
              tasks={filteredTasks}
              onStatusChange={handleStatusChange}
              onSelectTask={(task) => setSelectedTask(task)}
              onOpenCreateTaskWithStatus={(status) => {
                setCreateInitialStatus(status);
                setIsCreateTaskOpen(true);
              }}
              currentUser={teamUser}
            />
          )
        )}

        {activeTab === 'ALL_TASKS' && (
          <AllTasksView
            tasks={filteredTasks}
            onSelectTask={(task) => setSelectedTask(task)}
            onStatusChange={handleStatusChange}
            currentUser={teamUser}
            filterStatus={taskStatusFilter}
            onFilterStatusChange={(status) => {
              setTaskStatusFilter(status);
              setTaskPage(1);
            }}
            filterPriority={taskPriorityFilter}
            onFilterPriorityChange={(priority) => {
              setTaskPriorityFilter(priority);
              setTaskPage(1);
            }}
            page={taskPagination.page}
            totalPages={taskPagination.totalPages}
            totalTasks={taskPagination.total}
            onPageChange={(nextPage) => setTaskPage(nextPage)}
          />
        )}

        {activeTab === 'MEMBERS' && (
          <TeamMembersView
            members={approvedUsers}
            pendingRequests={pendingRequests}
            onInvite={() => setIsInviteMemberOpen(true)}
            onApproveUser={handleApproveUser}
            onRejectUser={handleRejectUser}
            onRemoveUser={handleRemoveUser}
            isAdmin={isGlobalAdmin}
            canInvite={canManageTeam}
          />
        )}

        {activeTab === 'ANALYTICS' && (
          <AnalyticsView
            tasks={tasks}
            projects={projects}
            selectedProjectId={selectedProjectId}
            onlineCount={onlineCount}
          />
        )}
      </div>

      {/* Task Creation Modal */}
      <CreateTaskModal
        isOpen={isCreateTaskOpen}
        onClose={() => setIsCreateTaskOpen(false)}
        onSubmit={handleCreateTask}
        initialStatus={createInitialStatus}
        teamMembers={approvedUsers}
        currentUser={teamUser}
        existingTasks={filteredTasks}
      />

      {/* Project Creation Modal */}
      <CreateProjectModal
        isOpen={isCreateProjectOpen}
        onClose={() => setIsCreateProjectOpen(false)}
        onSubmit={handleCreateProject}
      />

      {/* Team Member Direct Invitation Modal */}
      <InviteMemberModal
        isOpen={isInviteMemberOpen}
        onClose={() => setIsInviteMemberOpen(false)}
        onSubmit={handleDirectInvite}
      />

      {/* Task Details & Comments Modal */}
      <TaskDetailsModal
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onAddComment={handleAddComment}
        onUploadAttachment={handleUploadAttachment}
        currentUser={teamUser}
      />

      {/* Workspace Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onResetSeedData={() => setTasks([])}
      />
    </div>
  );
};

export default App;
