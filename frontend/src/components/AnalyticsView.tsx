import React, { useEffect, useState } from 'react';
import { Task, Project, ActivityLog } from '../types';
import { 
  Clock, 
  AlertTriangle, 
  TrendingUp, 
  Layers, 
} from 'lucide-react';
import { ApiClient, BACKEND_URL } from '../api';

interface AnalyticsViewProps {
  tasks: Task[];
  projects: Project[];
  selectedProjectId?: string;
  onlineCount?: number | null;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  tasks,
  selectedProjectId,
  onlineCount = null,
}) => {
  const [health, setHealth] = useState<{
    status: string;
    uptime?: number;
    database?: string;
    cache?: string;
  } | null>(null);
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  useEffect(() => {
    fetch(`${BACKEND_URL}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setHealth(data);
      })
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    ApiClient.authFetch(`/api/v1/projects/${selectedProjectId}/activities`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) setActivities(json.data);
      })
      .catch(() => {});
  }, [selectedProjectId]);

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
  const todoTasks = tasks.filter((t) => t.status === 'TODO').length;
  const overdueTasks = tasks.filter(
    (t) => t.dueDate && new Date(t.dueDate).getTime() < Date.now() && t.status !== 'COMPLETED'
  ).length;
  const urgentTasks = tasks.filter((t) => t.priority === 'URGENT' || t.priority === 'HIGH').length;

  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Sprint Analytics & Team Velocity</h2>
          <p className="text-sm text-slate-500 mt-1">
            Real-time delivery metrics, task distribution, and deployment throughput.
          </p>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Total Tasks
              </span>
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-slate-800">{totalTasks}</div>
            <p className="text-xs text-slate-400 mt-1">Across all projects</p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Completion Rate
              </span>
              <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-emerald-600">{completionRate}%</div>
            <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className="bg-emerald-500 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${completionRate}%` }}
              ></div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                In Progress
              </span>
              <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-blue-600">{inProgressTasks}</div>
            <p className="text-xs text-slate-400 mt-1">Active developer tasks</p>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                High Priority
              </span>
              <div className="p-2 bg-rose-50 text-rose-600 rounded-lg">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-3xl font-bold text-rose-600">{urgentTasks}</div>
            <p className="text-xs text-slate-400 mt-1">Urgent & High impact</p>
          </div>
        </div>

        {/* Task Breakdown & Architecture Status */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-800 text-base mb-4">Sprint Pipeline Breakdown</h3>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>To Do</span>
                  <span>{todoTasks} tasks</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5">
                  <div
                    className="bg-slate-400 h-2.5 rounded-full"
                    style={{ width: `${totalTasks > 0 ? (todoTasks / totalTasks) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>In Progress</span>
                  <span>{inProgressTasks} tasks</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5">
                  <div
                    className="bg-indigo-500 h-2.5 rounded-full"
                    style={{ width: `${totalTasks > 0 ? (inProgressTasks / totalTasks) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                  <span>Completed</span>
                  <span>{completedTasks} tasks</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5">
                  <div
                    className="bg-emerald-500 h-2.5 rounded-full"
                    style={{ width: `${totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-800 text-base mb-4">Live System &amp; Workspace Health</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-medium text-slate-700">API Health (/health)</span>
                <span className={`text-xs px-2 py-1 rounded font-semibold ${health?.status === 'healthy' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                  {health?.status === 'healthy'
                    ? `Healthy (uptime ${Math.round(health.uptime || 0)}s)`
                    : 'Offline / Unreachable'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-medium text-slate-700">Overdue Tasks</span>
                <span className={`text-xs px-2 py-1 rounded font-semibold ${overdueTasks > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                  {overdueTasks} overdue
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="font-medium text-slate-700">Socket.IO Connections</span>
                <span className="text-xs px-2 py-1 rounded bg-indigo-100 text-indigo-800 font-semibold">
                  {onlineCount !== null ? `${onlineCount} connected` : 'Connecting...'}
                </span>
              </div>
              {health?.database && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="font-medium text-slate-700">Database &amp; Cache</span>
                  <span className="text-xs px-2 py-1 rounded bg-slate-200 text-slate-800 font-semibold">
                    DB: {health.database} • Cache: {health.cache}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Project Activity History (from /api/v1/projects/:id/activities) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="font-bold text-slate-800 text-base mb-4">Recent Project Activity</h3>
          {activities.length === 0 ? (
            <p className="text-xs text-slate-400 italic">No recorded activity for this project yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {activities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-800">{act.user?.fullName || 'User'}</span>{' '}
                    <span className="text-slate-600">— {act.details}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0 ml-4">
                    {new Date(act.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
