import React from 'react';
import { 
  FolderKanban, 
  Users, 
  CheckSquare, 
  BarChart3, 
  Settings, 
  Plus, 
  ChevronDown,
  Check
} from 'lucide-react';
import { Project, Team } from '../types';

export type ActiveTab = 'BOARD' | 'ALL_TASKS' | 'MEMBERS' | 'ANALYTICS';

interface SidebarProps {
  teams: Team[];
  selectedTeamId?: string;
  onSelectTeam?: (teamId: string) => void;
  projects: Project[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  onOpenCreateProject: () => void;
  canCreateProject?: boolean;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
  currentUser: { fullName: string; role: string };
  onLogout: () => void;
  pendingCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  teams,
  selectedTeamId,
  onSelectTeam,
  projects,
  selectedProjectId,
  onSelectProject,
  onOpenCreateProject,
  canCreateProject = false,
  activeTab,
  onSelectTab,
  onOpenSettings,
  currentUser,
  onLogout,
  pendingCount = 0,
}) => {
  const [isWorkspaceDropdownOpen, setIsWorkspaceDropdownOpen] = React.useState(false);

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col h-screen border-r border-slate-800 shrink-0 select-none">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-6 gap-3 border-b border-slate-800">
        <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold shadow-md shadow-indigo-500/20">
          DF
        </div>
        <div>
          <h1 className="font-semibold text-white tracking-tight">DevFlow</h1>
          <p className="text-xs text-indigo-400 font-medium">Enterprise Suite</p>
        </div>
      </div>

      {/* Team / Workspace Dropdown */}
      <div className="px-4 py-3 border-b border-slate-800/60 relative">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 block mb-1">
          Workspace
        </label>
        <button 
          onClick={() => setIsWorkspaceDropdownOpen(!isWorkspaceDropdownOpen)}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-sm font-medium text-white transition"
        >
          <span className="truncate">
            {(teams.find((t) => t.id === selectedTeamId) || teams[0])?.name || 'No Workspace'}
          </span>
          <ChevronDown className="w-4 h-4 text-slate-400" />
        </button>

        {isWorkspaceDropdownOpen && (
          <div className="absolute left-4 right-4 top-16 bg-slate-800 border border-slate-700 rounded-xl shadow-xl py-1 z-30">
            {teams.map((t) => (
              <div 
                key={t.id} 
                onClick={() => {
                  onSelectTeam?.(t.id);
                  setIsWorkspaceDropdownOpen(false);
                }}
                className="px-3 py-2 text-xs text-white hover:bg-slate-700 cursor-pointer flex items-center justify-between"
              >
                <span>{t.name}</span>
                {(t.id === selectedTeamId || (!selectedTeamId && t.id === teams[0]?.id)) && (
                  <Check className="w-3.5 h-3.5 text-indigo-400" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Nav */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 block mb-2">
            Navigation
          </span>
          <nav className="space-y-1">
            <button 
              onClick={() => onSelectTab('BOARD')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition ${
                activeTab === 'BOARD' 
                  ? 'bg-indigo-600 text-white shadow-sm' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <FolderKanban className="w-4 h-4" />
              <span>Projects Board</span>
            </button>

            <button 
              onClick={() => onSelectTab('ALL_TASKS')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition ${
                activeTab === 'ALL_TASKS' 
                  ? 'bg-indigo-600 text-white shadow-sm' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <CheckSquare className="w-4 h-4" />
              <span>All Tasks</span>
            </button>

            <button 
              onClick={() => onSelectTab('MEMBERS')}
              className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition ${
                activeTab === 'MEMBERS' 
                  ? 'bg-indigo-600 text-white shadow-sm' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <Users className="w-4 h-4" />
                <span>Team Members</span>
              </div>
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white animate-pulse">
                  {pendingCount}
                </span>
              )}
            </button>

            <button 
              onClick={() => onSelectTab('ANALYTICS')}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition ${
                activeTab === 'ANALYTICS' 
                  ? 'bg-indigo-600 text-white shadow-sm' 
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Analytics & Velocity</span>
            </button>
          </nav>
        </div>

        {/* Projects List */}
        <div>
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Projects
            </span>
            {canCreateProject && (
              <button
                onClick={onOpenCreateProject}
                className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition"
                title="Add New Project"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="space-y-1">
            {projects.map((proj) => {
              const isSelected = proj.id === selectedProjectId;
              return (
                <button
                  key={proj.id}
                  onClick={() => {
                    onSelectProject(proj.id);
                    onSelectTab('BOARD');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition ${
                    isSelected
                      ? 'bg-slate-800 text-indigo-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                    <span className="truncate">{proj.name}</span>
                  </div>
                  <span className="text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">
                    {proj.key}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Profile / Cloud Status */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/40">
        <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium mb-3">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>AWS EC2 & RDS Online</span>
        </div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-500 flex items-center justify-center font-bold text-white text-xs">
              {currentUser.fullName.charAt(0)}
            </div>
            <div>
              <p className="text-xs font-medium text-white truncate max-w-[100px]">{currentUser.fullName}</p>
              <p className="text-[10px] text-slate-400 font-mono">{currentUser.role}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button 
              onClick={onLogout}
              className="text-xs text-rose-400 hover:text-rose-300 font-medium px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-800 transition"
              title="Sign out of DevFlow"
            >
              Logout
            </button>
            <button 
              onClick={onOpenSettings}
              className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition"
              title="System & Account Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
