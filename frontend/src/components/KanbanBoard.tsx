import React from 'react';
import { Plus, CheckCircle2, Clock, ListTodo, Bug } from 'lucide-react';
import { Task, TaskStatus, User } from '../types';
import { TaskCard } from './TaskCard';

interface KanbanBoardProps {
  tasks: Task[];
  onStatusChange: (id: string, newStatus: TaskStatus) => void;
  onSelectTask: (task: Task) => void;
  onOpenCreateTaskWithStatus: (status: TaskStatus) => void;
  currentUser?: User;
}

interface ColumnConfig {
  status: TaskStatus;
  title: string;
  icon: React.ReactNode;
  color: string;
  borderTop: string;
}

const columns: ColumnConfig[] = [
  {
    status: 'TODO',
    title: 'To Do',
    icon: <ListTodo className="w-4 h-4 text-slate-500" />,
    color: 'bg-slate-100 text-slate-700',
    borderTop: 'border-t-slate-400',
  },
  {
    status: 'IN_PROGRESS',
    title: 'In Progress',
    icon: <Clock className="w-4 h-4 text-indigo-500" />,
    color: 'bg-indigo-50 text-indigo-700',
    borderTop: 'border-t-indigo-500',
  },
  {
    status: 'COMPLETED',
    title: 'Completed',
    icon: <CheckCircle2 className="w-4 h-4 text-emerald-500" />,
    color: 'bg-emerald-50 text-emerald-700',
    borderTop: 'border-t-emerald-500',
  },
];

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  tasks,
  onStatusChange,
  onSelectTask,
  onOpenCreateTaskWithStatus,
  currentUser,
}) => {
  const isDev = currentUser?.role === 'DEVELOPER';

  return (
    <div className="flex-1 overflow-x-auto p-6 bg-slate-50/60">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-full min-w-[850px]">
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.status);

          return (
            <div
              key={col.status}
              className={`flex flex-col bg-slate-100/70 rounded-2xl border border-slate-200/80 p-4 border-t-4 ${col.borderTop}`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-4 px-1">
                <div className="flex items-center gap-2">
                  {col.icon}
                  <h3 className="font-semibold text-slate-800 text-sm">{col.title}</h3>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-bold ${col.color}`}
                  >
                    {colTasks.length}
                  </span>
                </div>
                <button
                  onClick={() => onOpenCreateTaskWithStatus(col.status)}
                  className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition flex items-center gap-1 text-xs"
                  title={isDev ? 'Report Bug / Add Subtask' : `Add task to ${col.title}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Task Cards Column Body */}
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {colTasks.length === 0 ? (
                  <div className="h-32 border-2 border-dashed border-slate-200 rounded-xl flex items-center justify-center text-xs text-slate-400">
                    No tasks in {col.title.toLowerCase()}
                  </div>
                ) : (
                  colTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onStatusChange={onStatusChange}
                      onSelectTask={onSelectTask}
                      currentUser={currentUser}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
