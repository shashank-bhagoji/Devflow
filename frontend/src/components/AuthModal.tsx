import React, { useState } from 'react';
import { Mail, Lock, User, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Role } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: { id: string; email: string; fullName: string; role: Role }) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  if (!isOpen) return null;

  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('alex.lead@devflow.io');
  const [password, setPassword] = useState('password123');
  const [fullName, setFullName] = useState('Alex Developer');
  const [role, setRole] = useState<Role>('ADMIN');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;

    // Simulate / Connect authentication
    const user = {
      id: `usr-${Date.now()}`,
      email: email.trim(),
      fullName: isRegister ? fullName.trim() || 'New User' : fullName,
      role: role,
    };

    onLoginSuccess(user);
    onClose();
  };

  const handleQuickLogin = (demoEmail: string, demoName: string, demoRole: Role) => {
    onLoginSuccess({
      id: `usr-${demoEmail}`,
      email: demoEmail,
      fullName: demoName,
      role: demoRole,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="p-8 text-center bg-gradient-to-b from-indigo-50/80 to-white border-b border-slate-100">
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white font-bold text-xl mx-auto mb-3 shadow-lg shadow-indigo-500/25">
            DF
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            {isRegister ? 'Create your DevFlow account' : 'Welcome back to DevFlow'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isRegister
              ? 'Join your engineering team workspace'
              : 'Enter your credentials or choose a 1-click demo role'}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-8 pt-6 space-y-4">
          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Sarah Lin"
                  className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@company.com"
                className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
              />
            </div>
          </div>

          {isRegister && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Role
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['DEVELOPER', 'MANAGER', 'ADMIN'] as Role[]).map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setRole(r)}
                    className={`p-2 rounded-xl text-xs font-semibold border transition ${
                      role === r
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-lg shadow-indigo-500/25 transition flex items-center justify-center gap-2 mt-2"
          >
            <span>{isRegister ? 'Register & Enter Workspace' : 'Sign In with JWT'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Quick Demo Login shortcuts */}
          {!isRegister && (
            <div className="pt-4 border-t border-slate-100">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block mb-2 text-center">
                Or Instant 1-Click Demo Login
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('alex.lead@devflow.io', 'Alex Developer', 'ADMIN')}
                  className="p-2 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-center transition"
                >
                  <p className="text-[11px] font-bold text-slate-800">Admin</p>
                  <p className="text-[10px] text-slate-500">Alex</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('marcus.devops@devflow.io', 'Marcus Cole', 'MANAGER')}
                  className="p-2 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-200 text-center transition"
                >
                  <p className="text-[11px] font-bold text-slate-800">Manager</p>
                  <p className="text-[10px] text-slate-500">Marcus</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('sarah.backend@devflow.io', 'Sarah Lin', 'DEVELOPER')}
                  className="p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 text-center transition"
                >
                  <p className="text-[11px] font-bold text-slate-800">Developer</p>
                  <p className="text-[10px] text-slate-500">Sarah</p>
                </button>
              </div>
            </div>
          )}

          {/* Toggle between Login and Register */}
          <div className="text-center pt-2">
            <button
              type="button"
              onClick={() => setIsRegister(!isRegister)}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold transition"
            >
              {isRegister
                ? 'Already have an account? Sign in'
                : "Don't have an account? Create one"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
