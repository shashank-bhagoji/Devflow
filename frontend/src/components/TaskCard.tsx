import React from 'react';
import { MessageSquare, Paperclip, Bug, GitFork, Sparkles } from 'lucide-react';
import { Task, TaskPriority, User } from '../types';

interface TaskCardProps {
  task: Task;
  onStatusChange: (id: string, newStatus: 'TODO' | 'IN_PROGRESS' | 'COMPLETED') => void;
  onSelectTask: (task: Task) => void;
  currentUser?: User;
}

const priorityColors: Record<TaskPriority, { bg: string; text: string; border: string }> = {
  LOW: { bg: 'bg-slate-100', text: 'text-slate-600', border: 'border-slate-200' },
  MEDIUM: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  HIGH: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  URGENT: { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
};

export const TaskCard: React.FC<TaskCardProps> = ({ task, onStatusChange, onSelectTask, currentUser }) => {
  const pStyle = priorityColors[task.priority] || priorityColors.MEDIUM;
  const isOverdue = Boolean(
    task.dueDate && new Date(task.dueDate).getTime() < Date.now() && task.status !== 'COMPLETED'
  );

  // Robust Assignee Matching:
  // Check either task.assigneeId, task.assignee?.id, or matching email/fullName
  const isAssignee = Boolean(
    currentUser && (
      (task.assigneeId && (task.assigneeId === currentUser.id || String(task.assigneeId).toLowerCase() === String(currentUser.email).toLowerCase())) ||
      (task.assignee?.id && task.assignee.id === currentUser.id) ||
      (task.assignee?.email && task.assignee.email.toLowerCase() === currentUser.email.toLowerCase()) ||
      (task.assignee?.fullName && currentUser.fullName && task.assignee.fullName.toLowerCase() === currentUser.fullName.toLowerCase())
    )
  );

  const isAssigned = Boolean(task.assigneeId || task.assignee);
  
  // STRICT RULE:
  // 1. If task is assigned to somebody (e.g. Developer Sumith), ONLY that assigned person can change status.
  //    Manager CANNOT change status if assigned to someone else!
  // 2. If Manager assigns task to HIMSELF, then Manager IS the assignee, so he CAN change status.
  // 3. If task is completely unassigned, only Admin/Manager can pick it.
  const canUpdateStatus = isAssigned ? isAssignee : (currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER');

  return (
    <div
      onClick={() => onSelectTask(task)}
      className="group bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-300 shadow-sm hover:shadow-md transition cursor-pointer relative select-none"
    >
      {/* Category Tag + Priority + Status Action */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          {task.taskType === 'BUG' ? (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
              <Bug className="w-3 h-3" />
              <span>BUG</span>
            </span>
          ) : task.taskType === 'SUBTASK' ? (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-1">
              <GitFork className="w-3 h-3" />
              <span>SUBTASK</span>
            </span>
          ) : (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>TASK</span>
            </span>
          )}

          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${pStyle.bg} ${pStyle.text} ${pStyle.border}`}
          >
            {task.priority}
          </span>

          {isOverdue && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-300">
              OVERDUE
            </span>
          )}
        </div>

        {canUpdateStatus ? (
          <select
            value={task.status}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) =>
              onStatusChange(task.id, e.target.value as 'TODO' | 'IN_PROGRESS' | 'COMPLETED')
            }
            className="text-xs bg-slate-50 border border-slate-200 text-slate-700 rounded px-1.5 py-0.5 outline-none hover:bg-slate-100 font-medium"
          >
            <option value="TODO">To Do</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="COMPLETED">Completed</option>
          </select>
        ) : (
          <span className="text-[11px] font-medium text-slate-400 px-1.5 py-0.5 bg-slate-50 rounded border border-slate-200">
            {task.status === 'TODO' ? 'To Do' : task.status === 'IN_PROGRESS' ? 'In Progress' : 'Completed'}
          </span>
        )}
      </div>

      {/* Task Title */}
      <h4 className="font-semibold text-slate-800 text-sm mb-1 leading-snug group-hover:text-indigo-600 transition">
        {task.title}
      </h4>

      {task.parentTask && (
        <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 mb-1.5 inline-flex items-center gap-1">
          <GitFork className="w-3 h-3 shrink-0" />
          <span className="truncate max-w-[200px]">Parent: {task.parentTask.title}</span>
        </div>
      )}

      {/* Description Snippet */}
      {task.description && (
        <p className="text-xs text-slate-500 line-clamp-2 mb-2 leading-relaxed">
          {task.description}
        </p>
      )}

      {/* Latest Comment Snippet Banner (Shows who commented: Veeresh, Shashank, or Sumith) */}
      {task.comments && task.comments.length > 0 && (() => {
        const latestComment = task.comments[task.comments.length - 1];
        const authorName = latestComment.author?.fullName || 'Teammate';
        const authorRole = latestComment.author?.role;

        return (
          <div className="mb-2.5 p-2 bg-indigo-50/80 border border-indigo-200/80 rounded-lg text-xs">
            <div className="flex items-center justify-between gap-1 mb-1">
              <div className="flex items-center gap-1.5 text-[11px] text-indigo-900 font-bold">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Note from {authorName}:</span>
              </div>
              {authorRole && (
                <span className={`text-[9px] px-1.5 py-0.2 rounded font-semibold uppercase ${
                  authorRole === 'MANAGER' 
                    ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                    : authorRole === 'ADMIN'
                    ? 'bg-purple-100 text-purple-700 border border-purple-200'
                    : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                }`}>
                  {authorRole}
                </span>
              )}
            </div>
            <p className="text-slate-800 text-[11px] italic font-medium line-clamp-2 pl-5">
              "{latestComment.content}"
            </p>
          </div>
        );
      })()}

      {/* Card Footer: Assignee & Meta */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-2 text-slate-400 text-xs">
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md ${
            (task.comments?.length || 0) > 0 ? 'bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100' : ''
          }`}
          title="Click task card to view comments and discussions"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{task.comments?.length || 0} {task.comments?.length === 1 ? 'comment' : 'comments'}</span>
          </div>
          <div className="flex items-center gap-1">
            <Paperclip className="w-3.5 h-3.5" />
            <span>{task._count?.attachments || 0}</span>
          </div>
        </div>

        {/* Assignee Avatar */}
        <div className="flex items-center gap-1.5">
          {task.assignee ? (
            <div
              title={`${task.assignee.fullName} (${task.assignee.role})`}
              className={`w-6 h-6 rounded-full font-bold text-[10px] flex items-center justify-center border shadow-xs ${
                task.assignee.role === 'ADMIN'
                  ? 'bg-purple-100 text-purple-700 border-purple-200'
                  : task.assignee.role === 'MANAGER'
                  ? 'bg-blue-100 text-blue-700 border-blue-200'
                  : 'bg-emerald-100 text-emerald-700 border-emerald-200'
              }`}
            >
              {task.assignee.fullName.charAt(0)}
            </div>
          ) : (
            <span className="text-[11px] text-slate-400 italic">Unassigned</span>
          )}
        </div>
      </div>
    </div>
  );
};
