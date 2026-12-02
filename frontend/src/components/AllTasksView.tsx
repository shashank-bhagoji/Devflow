import React from 'react';
import { Task, TaskPriority, TaskStatus, User } from '../types';
import { Search, Filter, Calendar, MessageSquare, ArrowUpDown } from 'lucide-react';

interface AllTasksViewProps {
  tasks: Task[];
  onSelectTask: (task: Task) => void;
  onStatusChange: (id: string, status: TaskStatus) => void;
  currentUser?: User;
  filterStatus: string;
  onFilterStatusChange: (status: string) => void;
  filterPriority: string;
  onFilterPriorityChange: (priority: string) => void;
  page: number;
  totalPages: number;
  totalTasks: number;
  onPageChange: (page: number) => void;
}

export const AllTasksView: React.FC<AllTasksViewProps> = ({
  tasks,
  onSelectTask,
  onStatusChange,
  currentUser,
  filterStatus,
  onFilterStatusChange,
  filterPriority,
  onFilterPriorityChange,
  page,
  totalPages,
  totalTasks,
  onPageChange,
}) => {
  const filtered = tasks;

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-800">All Project Tasks</h2>
            <p className="text-sm text-slate-500 mt-1">
              Global list of tasks across sprints and features.
            </p>
          </div>

          {/* Quick Filters (Connected to Backend Query Params) */}
          <div className="flex items-center gap-3">
            <select
              value={filterStatus}
              onChange={(e) => onFilterStatusChange(e.target.value)}
              className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 outline-none shadow-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>

            <select
              value={filterPriority}
              onChange={(e) => onFilterPriorityChange(e.target.value)}
              className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700 outline-none shadow-sm"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        {/* Table of Tasks */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Task Title</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Priority</th>
                <th className="px-6 py-3.5">Assignee</th>
                <th className="px-6 py-3.5">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((task) => (
                <tr
                  key={task.id}
                  onClick={() => onSelectTask(task)}
                  className="hover:bg-slate-50 cursor-pointer transition"
                >
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-800 hover:text-indigo-600 transition">
                      {task.title}
                    </div>
                    <div className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                      {task.description || 'No description'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {/* General Rule: Assigned user, unassigned tasks, or Admin can update status */}
                    {(() => {
                      const isAssignee = Boolean(
                        currentUser && (
                          (task.assigneeId && (task.assigneeId === currentUser.id || String(task.assigneeId).toLowerCase() === String(currentUser.email).toLowerCase())) ||
                          (task.assignee?.id && task.assignee.id === currentUser.id) ||
                          (task.assignee?.email && task.assignee.email.toLowerCase() === currentUser.email.toLowerCase()) ||
                          (task.assignee?.fullName && currentUser.fullName && task.assignee.fullName.toLowerCase() === currentUser.fullName.toLowerCase())
                        )
                      );
                      const isAssigned = Boolean(task.assigneeId || task.assignee);
                      // STRICT RULE: ONLY the assigned person can update status. If manager assigned to self, he can update. If assigned to developer, manager CANNOT update.
                      const canUpdate = isAssigned ? isAssignee : (currentUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER');

                      return canUpdate ? (
                        <select
                          value={task.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            onStatusChange(task.id, e.target.value as TaskStatus)
                          }
                          className="text-xs bg-slate-50 border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1 outline-none font-medium hover:bg-slate-100"
                        >
                          <option value="TODO">To Do</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="COMPLETED">Completed</option>
                        </select>
                      ) : (
                        <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-600 rounded-lg">
                          {task.status === 'TODO' ? 'To Do' : task.status === 'IN_PROGRESS' ? 'In Progress' : 'Completed'}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        task.priority === 'URGENT'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : task.priority === 'HIGH'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}
                    >
                      {task.priority}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs font-medium text-slate-700">
                      {task.assignee?.fullName || <span className="text-slate-400 italic">Unassigned</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-xs">
                    {task.dueDate ? (
                      <span
                        className={
                          new Date(task.dueDate).getTime() < Date.now() && task.status !== 'COMPLETED'
                            ? 'text-rose-600 font-bold'
                            : 'text-slate-400'
                        }
                      >
                        {new Date(task.dueDate).toLocaleDateString()}
                        {new Date(task.dueDate).getTime() < Date.now() && task.status !== 'COMPLETED'
                          ? ' (OVERDUE)'
                          : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Backend Pagination Controls */}
          <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span>
              Total: <strong>{totalTasks}</strong> tasks • Page <strong>{page}</strong> of{' '}
              <strong>{Math.max(1, totalPages)}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium transition"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= Math.max(1, totalPages)}
                onClick={() => onPageChange(page + 1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium transition"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
