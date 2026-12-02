import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, Plus, Clock, Check, X, UserCheck } from 'lucide-react';
import { Project, User } from '../types';

interface NavbarProps {
  currentProject: Project | null;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCreateTask: () => void;
  onlineCount: number;
  pendingRequests: User[];
  onApproveUser: (userId: string) => void;
  onRejectUser: (userId: string) => void;
  onOpenMembersTab: () => void;
  isAdmin: boolean;
  currentUser?: User;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentProject,
  searchQuery,
  onSearchChange,
  onOpenCreateTask,
  onlineCount,
  pendingRequests,
  onApproveUser,
  onRejectUser,
  onOpenMembersTab,
  isAdmin,
  currentUser,
}) => {
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between z-20 shrink-0 relative">
      {/* Project Title and Key */}
      <div className="flex items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-800">
              {currentProject ? currentProject.name : 'Select a Project'}
            </h2>
            {currentProject && (
              <span className="text-xs px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-semibold border border-indigo-100">
                {currentProject.key}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {currentProject?.description || 'Team project workspace & sprint sprintboard'}
          </p>
        </div>
      </div>

      {/* Center Search Bar */}
      <div className="relative w-80">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search tasks, tags, or assignees..."
          className="w-full pl-9 pr-4 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white transition"
        />
      </div>

      {/* Actions, Notification Bell & Live Counter */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Socket.IO Live ({onlineCount})</span>
        </div>

        {/* Notification Bell Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsNotificationOpen(!isNotificationOpen)}
            className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition focus:outline-none"
            title="Notifications & Access Requests"
          >
            <Bell className="w-5 h-5" />
            {pendingRequests.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-bounce shadow">
                {pendingRequests.length}
              </span>
            )}
          </button>

          {/* Dropdown Menu */}
          {isNotificationOpen && (
            <div className="absolute right-0 mt-2 w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50">
              <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-indigo-600" />
                  <h3 className="font-bold text-slate-800 text-sm">Notifications</h3>
                </div>
                {pendingRequests.length > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold border border-amber-200">
                    {pendingRequests.length} Pending
                  </span>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {pendingRequests.length === 0 ? (
                  <div className="p-6 text-center text-slate-400 text-xs">
                    <UserCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    No pending approval requests.
                  </div>
                ) : (
                  pendingRequests.map((req) => (
                    <div key={req.id} className="p-4 hover:bg-slate-50 transition space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{req.fullName}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                              {req.role}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">{req.email}</div>
                          <div className="text-[10px] text-amber-600 flex items-center gap-1 mt-1 font-medium">
                            <Clock className="w-3 h-3" />
                            <span>Requested account approval</span>
                          </div>
                        </div>
                      </div>

                      {isAdmin ? (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => {
                              onApproveUser(req.id);
                            }}
                            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            onClick={() => {
                              onRejectUser(req.id);
                            }}
                            className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 text-xs font-semibold rounded-lg border border-slate-200 transition"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400 italic">
                          Admin approval required
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-center">
                <button
                  onClick={() => {
                    onOpenMembersTab();
                    setIsNotificationOpen(false);
                  }}
                  className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold transition"
                >
                  View all in Team Members tab →
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          onClick={onOpenCreateTask}
          className={`flex items-center gap-2 px-3.5 py-1.5 text-white rounded-lg text-sm font-medium shadow-sm transition active:scale-95 ${
            currentUser?.role === 'DEVELOPER'
              ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
              : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>{currentUser?.role === 'DEVELOPER' ? 'Report Bug / Subtask' : 'New Task'}</span>
        </button>
      </div>
    </header>
  );
};
