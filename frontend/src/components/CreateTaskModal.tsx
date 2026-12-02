import React, { useState, useEffect } from 'react';
import { X, Calendar, Flag, User, Tag, AlertCircle, Bug, GitFork, Sparkles } from 'lucide-react';
import { TaskPriority, TaskStatus, TaskType, Task, User as UserType } from '../types';

interface CreateTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (taskData: {
    title: string;
    description: string;
    status: TaskStatus;
    priority: TaskPriority;
    taskType?: TaskType;
    parentTaskId?: string;
    dueDate?: string;
    assigneeId?: string;
  }) => void;
  initialStatus: TaskStatus;
  teamMembers: UserType[];
  currentUser: UserType;
  existingTasks?: Task[];
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialStatus,
  teamMembers,
  currentUser,
  existingTasks = [],
}) => {
  if (!isOpen) return null;

  const isDev = currentUser.role === 'DEVELOPER';
  const isManagerOrAdmin = currentUser.role === 'MANAGER' || currentUser.role === 'ADMIN';

  // Developers can only create BUG or SUBTASK
  const [taskType, setTaskType] = useState<TaskType>(isDev ? 'BUG' : 'FEATURE');
  const [parentTaskId, setParentTaskId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>(initialStatus);
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  // Developers are automatically the assignee for their subtasks/bugs, or unassigned. Managers/Admin can assign anyone.
  const [assigneeId, setAssigneeId] = useState(isDev ? currentUser.id : '');

  // Reset or adjust if role changes
  useEffect(() => {
    if (isDev) {
      setTaskType('BUG');
      setAssigneeId(currentUser.id);
    } else {
      setTaskType('FEATURE');
    }
  }, [isDev, currentUser.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    onSubmit({
      title,
      description,
      status,
      priority,
      taskType,
      parentTaskId: taskType === 'SUBTASK' ? parentTaskId : undefined,
      dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
      assigneeId: assigneeId || undefined,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div>
            <h3 className="font-semibold text-slate-800 text-base">
              {isDev ? 'Report Bug or Create Subtask' : 'Create New Project Task'}
            </h3>
            <p className="text-xs text-slate-500">
              Logged in as <span className="font-bold text-indigo-600">{currentUser.fullName} ({currentUser.role})</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Developer Notice Banner */}
          {isDev && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Role Guard:</strong> Developers can only <strong>Report Bugs</strong> or add a <strong>Subtask</strong> to an assigned task. High-level project tasks are assigned by Managers/Admin.
              </span>
            </div>
          )}

          {/* Task Type Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Task Category
            </label>
            <div className="grid grid-cols-3 gap-2">
              {isManagerOrAdmin && (
                <button
                  type="button"
                  onClick={() => setTaskType('FEATURE')}
                  className={`p-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                    taskType === 'FEATURE'
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Feature Task</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setTaskType('BUG')}
                className={`p-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                  taskType === 'BUG'
                    ? 'border-rose-600 bg-rose-50 text-rose-700 font-bold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Bug className="w-3.5 h-3.5" />
                <span>Report Bug</span>
              </button>
              <button
                type="button"
                onClick={() => setTaskType('SUBTASK')}
                className={`p-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                  taskType === 'SUBTASK'
                    ? 'border-amber-600 bg-amber-50 text-amber-700 font-bold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <GitFork className="w-3.5 h-3.5" />
                <span>Subtask</span>
              </button>
            </div>
          </div>

          {/* Parent Task Selector for Subtasks */}
          {taskType === 'SUBTASK' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Parent Task to attach this Subtask to *
              </label>
              <select
                required
                value={parentTaskId}
                onChange={(e) => setParentTaskId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-amber-50/40"
              >
                <option value="">Select parent task...</option>
                {existingTasks
                  .filter((t) => t.taskType !== 'SUBTASK')
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.status})
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              {taskType === 'BUG' ? 'Bug Summary *' : taskType === 'SUBTASK' ? 'Subtask Title *' : 'Task Title *'}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                taskType === 'BUG'
                  ? 'e.g., [Bug] 500 Error when updating task assignee'
                  : taskType === 'SUBTASK'
                  ? 'e.g., [Subtask] Write unit test cases for auth controller'
                  : 'e.g., Implement Redis token blacklist caching'
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Description & Reproduction Steps
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                taskType === 'BUG'
                  ? 'Steps to reproduce: 1. Click X... 2. Expected Y, Got Z...'
                  : 'Provide technical details and acceptance criteria...'
              }
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="TODO">To Do</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent (P0)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Assignee
              </label>
              {isDev ? (
                /* Developer is locked to self or unassigned */
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50"
                >
                  <option value={currentUser.id}>{currentUser.fullName} (Self)</option>
                  <option value="">Unassigned (Open for team)</option>
                </select>
              ) : (
                /* Manager or Admin can assign anyone: Devs, other Managers, or themselves */
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Unassigned</option>
                  {teamMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.role}) {m.id === currentUser.id ? '— (Assign to Myself)' : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-4 py-2 text-sm text-white rounded-lg font-medium transition shadow-sm ${
                taskType === 'BUG'
                  ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20'
                  : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/20'
              }`}
            >
              {taskType === 'BUG' ? 'Submit Bug Report' : taskType === 'SUBTASK' ? 'Create Subtask' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
