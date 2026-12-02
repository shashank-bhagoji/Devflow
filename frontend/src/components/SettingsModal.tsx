import React from 'react';
import { X, Shield, Server, Database, Activity, RefreshCw } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResetSeedData: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onResetSeedData,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <h3 className="font-semibold text-slate-800 text-base">DevFlow Workspace Settings</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-sm">
          <div>
            <h4 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-600" />
              <span>Production Infrastructure</span>
            </h4>
            <div className="space-y-2 text-xs text-slate-600 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div className="flex justify-between">
                <span className="font-medium text-slate-500">API Endpoint</span>
                <span className="font-mono text-indigo-600">http://localhost:8000/api/v1</span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium text-slate-500">Socket.IO Server</span>
                <span className="font-mono text-indigo-600">http://localhost:8000</span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium text-slate-500">Database Engine</span>
                <span className="font-mono text-slate-700">PostgreSQL 16 (Prisma ORM)</span>
              </div>
              <div className="flex justify-between">
                <span className="font-medium text-slate-500">Cache Layer</span>
                <span className="font-mono text-slate-700">Redis 7 (Cache-aside)</span>
              </div>
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-800 mb-2 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-emerald-600" />
              <span>Mock / Seed Data Management</span>
            </h4>
            <p className="text-xs text-slate-500 mb-3">
              Reset demo sprint tasks, projects, and comments to the initial production showcase state.
            </p>
            <button
              onClick={() => {
                onResetSeedData();
                onClose();
              }}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition"
            >
              Reset Demo Tasks & Data
            </button>
          </div>
        </div>

        <div className="flex justify-end p-4 border-t border-slate-100">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
