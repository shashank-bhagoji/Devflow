import React, { useState } from 'react';
import { Mail, Lock, User as UserIcon, ArrowRight, AlertCircle, Clock, CheckCircle2 } from 'lucide-react';
import { Role, User } from '../types';
import { ApiClient, BACKEND_URL } from '../api';

interface LoginPageProps {
  onLogin: (user: User) => void;
  onRequestAccess: (data: { email: string; fullName: string; role: Role; password?: string }) => Promise<void>;
  pendingUsers?: User[];
  approvedUsers?: User[];
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onLogin,
  onRequestAccess,
}) => {
  // Tabs: 'LOGIN' or 'SIGNUP'
  const [authMode, setAuthMode] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');

  // Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('DEVELOPER');

  // Messages & loading state
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 1. Handle Login Form Submit (Real JWT Authentication via Backend)
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // Normalize email (auto-fix common typos like @gmal.com -> @gmail.com)
    let trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail.endsWith('@gmal.com')) {
      trimmedEmail = trimmedEmail.replace('@gmal.com', '@gmail.com');
      setEmail(trimmedEmail);
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }

    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message =
          json?.error?.message ||
          json?.message ||
          'Authentication failed. Please check your credentials.';
        setErrorMsg(message);
        return;
      }

      const { user, accessToken } = json.data || {};
      if (!user || !accessToken) {
        setErrorMsg('Invalid authentication response from server.');
        return;
      }

      ApiClient.setToken(accessToken);
      onLogin({ ...user, status: 'APPROVED' });
    } catch {
      setErrorMsg('Cannot reach authentication server on port 8000. Please ensure the backend is running.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Password validation helper:
  // Must contain at least one uppercase letter, one lowercase letter, one digit, one special/alphanumeric character, min 6 length
  const validatePasswordStrength = (pass: string): string | null => {
    if (pass.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    if (!/[A-Z]/.test(pass)) {
      return 'Password must contain at least one uppercase capital letter (A-Z).';
    }
    if (!/[a-z]/.test(pass)) {
      return 'Password must contain at least one lowercase letter (a-z).';
    }
    if (!/[0-9]/.test(pass)) {
      return 'Password must contain at least one digit number (0-9).';
    }
    if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pass)) {
      return 'Password must contain at least one special character (e.g. @, #, $, !).';
    }
    return null;
  };

  // 2. Handle Sign Up Form Submit (Sends request to Admin)
  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // Auto-correct common typos like @gmal.com -> @gmail.com
    let trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail.endsWith('@gmal.com')) {
      trimmedEmail = trimmedEmail.replace('@gmal.com', '@gmail.com');
      setEmail(trimmedEmail);
    }

    if (!fullName.trim() || !trimmedEmail || !password) {
      setErrorMsg('Please fill in all fields (Name, Email, Password).');
      return;
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }

    // Password strength check
    const passError = validatePasswordStrength(password);
    if (passError) {
      setErrorMsg(passError);
      return;
    }

    if (trimmedEmail === 'bhagojishashank@gmail.com') {
      setErrorMsg('This is the primary Admin account. Please switch to Sign In.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onRequestAccess({
        email: trimmedEmail,
        fullName: fullName.trim(),
        role,
        password,
      });

      setSuccessMsg(`Account created for ${fullName.trim()} (${trimmedEmail})! Your sign-up request has been sent to Admin (Shashank). Once he approves your account, you can log in immediately.`);

      // Reset form and switch to login tab with notice
      setEmail(trimmedEmail);
      setPassword('');
      setFullName('');
      setAuthMode('LOGIN');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not submit registration request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-slate-950 flex flex-col justify-center items-center p-4 relative overflow-hidden select-none font-sans">
      {/* Background glow effects */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden relative z-10">
        {/* Brand Banner */}
        <div className="p-8 pb-5 text-center bg-gradient-to-b from-indigo-50/90 to-white border-b border-slate-100">
          <div className="w-14 h-14 bg-indigo-600 rounded-2xl flex items-center justify-center text-white font-extrabold text-2xl mx-auto mb-3 shadow-xl shadow-indigo-500/30">
            DF
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">DevFlow Workspace</h1>
          <p className="text-xs text-indigo-600 font-semibold uppercase tracking-wider mt-0.5">
            Team Collaboration Platform
          </p>
        </div>

        {/* Tab Switcher: Sign In vs Sign Up */}
        <div className="flex border-b border-slate-100 px-8 pt-4 bg-slate-50/50">
          <button
            type="button"
            onClick={() => {
              setAuthMode('LOGIN');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition text-center ${
              authMode === 'LOGIN'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('SIGNUP');
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition text-center ${
              authMode === 'SIGNUP'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-400 hover:text-slate-600'
            }`}
          >
            Sign Up
          </button>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="mx-8 mt-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
            <span className="leading-relaxed">{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mx-8 mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <span className="leading-relaxed">{successMsg}</span>
          </div>
        )}

        {/* Form Body */}
        {authMode === 'LOGIN' ? (
          /* ----------------- SIGN IN FORM ----------------- */
          <form onSubmit={handleLoginSubmit} className="p-8 pt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold shadow-lg shadow-indigo-500/25 transition flex items-center justify-center gap-2 mt-2"
            >
              <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="text-center pt-2">
              <span className="text-xs text-slate-500">
                Don't have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('SIGNUP');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-indigo-600 hover:text-indigo-800 font-semibold"
                >
                  Sign Up
                </button>
              </span>
            </div>
          </form>
        ) : (
          /* ----------------- SIGN UP FORM ----------------- */
          <form onSubmit={handleSignUpSubmit} className="p-8 pt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Full Name *
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="john@company.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Create Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="e.g. Veeresh@123"
                  className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1 leading-tight">
                Must be at least 6 characters with uppercase (A-Z), lowercase (a-z), number (0-9), and special character (@, #, $).
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
              New accounts are registered with the <strong className="text-slate-800">DEVELOPER</strong> role and require Admin approval before signing in.
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>After you sign up, an approval request is automatically sent to Admin (Shashank). Once approved, you can log in.</span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold shadow-lg shadow-indigo-500/25 transition flex items-center justify-center gap-2 mt-2"
            >
              <span>{isSubmitting ? 'Submitting Request...' : 'Sign Up & Request Approval'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="text-center pt-2">
              <span className="text-xs text-slate-500">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-indigo-600 hover:text-indigo-800 font-semibold"
                >
                  Sign In
                </button>
              </span>
            </div>
          </form>
        )}
      </div>

      <div className="mt-6 text-center text-xs text-slate-500">
        <span>DevFlow Enterprise • Secure Sign Up with Admin Approval Gate</span>
      </div>
    </div>
  );
};
