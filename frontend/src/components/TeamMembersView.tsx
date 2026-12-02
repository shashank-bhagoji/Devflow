import React from 'react';
import { User } from '../types';
import { Shield, UserPlus, Mail, CheckCircle2, Clock, Check, X, Trash2 } from 'lucide-react';

interface TeamMembersViewProps {
  members: User[];
  pendingRequests: User[];
  onInvite: () => void;
  onApproveUser: (userId: string) => void;
  onRejectUser: (userId: string) => void;
  onRemoveUser: (userId: string) => void;
  isAdmin: boolean;
  canInvite?: boolean;
}

export const TeamMembersView: React.FC<TeamMembersViewProps> = ({
  members,
  pendingRequests,
  onInvite,
  onApproveUser,
  onRejectUser,
  onRemoveUser,
  isAdmin,
  canInvite = false,
}) => {
  return (
    <div className="flex-1 overflow-y-auto p-8 bg-slate-50">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Team Members & Access Control</h2>
            <p className="text-sm text-slate-500 mt-1">
              Admin approval gate, role management, and active team workspace.
            </p>
          </div>
          {(isAdmin || canInvite) && (
            <button
              onClick={onInvite}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-sm transition"
            >
              <UserPlus className="w-4 h-4" />
              <span>Direct Invite</span>
            </button>
          )}
        </div>

        {/* PENDING ACCESS REQUESTS (Only for Admin to Review & Approve) */}
        {isAdmin && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-amber-900 text-sm">
                    Pending Account Access Requests ({pendingRequests.length})
                  </h3>
                  <p className="text-xs text-amber-700">
                    Developers and Managers who submitted access requests. They cannot login until you grant permission.
                  </p>
                </div>
              </div>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="py-6 text-center text-xs text-amber-800 bg-white/60 rounded-xl border border-amber-200/60">
                No pending requests. All submitted accounts are reviewed.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between p-4 bg-white rounded-xl border border-amber-200 shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center text-xs">
                        {req.fullName.charAt(0)}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-800 text-sm flex items-center gap-2">
                          <span>{req.fullName}</span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-indigo-50 text-indigo-700 border border-indigo-100">
                            Requested: {req.role}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400">{req.email}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onApproveUser(req.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Grant Permission & Approve</span>
                      </button>
                      <button
                        onClick={() => onRejectUser(req.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 text-xs font-semibold rounded-lg transition"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ACTIVE APPROVED MEMBERS */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
            <h3 className="font-bold text-slate-800 text-sm">Approved Workspace Members</h3>
            <span className="text-xs text-slate-500">{members.length} members</span>
          </div>

          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50/50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">User</th>
                <th className="px-6 py-4">Role & Access</th>
                <th className="px-6 py-4">Account Status</th>
                <th className="px-6 py-4">Security Privilege</th>
                {isAdmin && <th className="px-6 py-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((member) => (
                <tr key={member.id} className="hover:bg-slate-50/60 transition">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                        {member.fullName.charAt(0)}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-800">{member.fullName}</div>
                        <div className="text-xs text-slate-400 flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          <span>{member.email}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                        member.role === 'ADMIN'
                          ? 'bg-purple-50 text-purple-700 border-purple-200 font-bold'
                          : member.role === 'MANAGER'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {member.role}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approved by Admin</span>
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-500">
                    <div className="flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {member.role === 'ADMIN'
                          ? 'Primary Workspace Owner'
                          : member.role === 'MANAGER'
                          ? 'Can plan sprints & assign tasks'
                          : 'Can view & update assigned tasks'}
                      </span>
                    </div>
                  </td>
                  {isAdmin && (
                    <td className="px-6 py-4 text-right">
                      {member.email !== 'bhagojishashank@gmail.com' ? (
                        <button
                          onClick={() => {
                            if (window.confirm(`Are you sure you want to remove and delete ${member.fullName} (${member.role}) from the team and database?`)) {
                              onRemoveUser(member.id);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded-lg transition"
                          title="Delete / Remove Member"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 font-medium italic">Owner</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
