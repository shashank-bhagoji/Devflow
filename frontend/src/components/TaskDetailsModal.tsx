import React, { useState } from 'react';
import { X, MessageSquare, Paperclip, Send, Download, Upload } from 'lucide-react';
import { Task, User as UserType } from '../types';
import { ApiClient } from '../api';

interface TaskDetailsModalProps {
  task: Task | null;
  onClose: () => void;
  onAddComment: (taskId: string, content: string) => void;
  onUploadAttachment?: (
    taskId: string,
    file: { filename: string; mimeType: string; contentBase64: string }
  ) => Promise<void>;
  currentUser: UserType;
}

export const TaskDetailsModal: React.FC<TaskDetailsModalProps> = ({
  task,
  onClose,
  onAddComment,
  onUploadAttachment,
}) => {
  if (!task) return null;

  const [commentText, setCommentText] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    onAddComment(task.id, commentText);
    setCommentText('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadAttachment) return;
    setUploadError('');

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File size must be 5 MB or less.');
      return;
    }

    setIsUploading(true);
    try {
      const contentBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      await onUploadAttachment(task.id, {
        filename: file.name,
        mimeType: file.type || 'text/plain',
        contentBase64,
      });
    } catch (err: any) {
      setUploadError(err?.message || 'Failed to upload attachment.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleDownload = async (attachmentId: string, filename: string) => {
    try {
      const res = await ApiClient.authFetch(
        `/api/tasks/${task.id}/attachments/${attachmentId}/download`
      );
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch {}
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-700">
              TASK-{task.id.slice(0, 4).toUpperCase()}
            </span>
            <span className="text-xs text-slate-500">• Created by {task.creator?.fullName || 'User'}</span>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          <div>
            <h2 className="text-xl font-bold text-slate-900 mb-2">{task.title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
              {task.description || 'No detailed description provided for this task.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs">
            <div>
              <span className="text-slate-400 block mb-1">Status</span>
              <span className="font-semibold text-slate-800">{task.status}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-1">Priority</span>
              <span className="font-semibold text-slate-800">{task.priority}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-1">Assignee</span>
              <span className="font-semibold text-slate-800">
                {task.assignee?.fullName || 'Unassigned'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block mb-1">Due Date</span>
              <span className="font-semibold text-slate-800">
                {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'None'}
              </span>
            </div>
          </div>

          {/* Attachments Section */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Paperclip className="w-4 h-4 text-indigo-600" />
                <span>Attachments ({task.attachments?.length || 0})</span>
              </h3>
              {onUploadAttachment && (
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{isUploading ? 'Uploading...' : 'Attach File'}</span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".png,.jpg,.jpeg,.webp,.pdf,.txt"
                    disabled={isUploading}
                    onChange={handleFileChange}
                  />
                </label>
              )}
            </div>
            {uploadError && <p className="text-xs text-rose-600">{uploadError}</p>}
            {task.attachments && task.attachments.length > 0 ? (
              <div className="space-y-2">
                {task.attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100 text-xs"
                  >
                    <div className="truncate">
                      <span className="font-semibold text-slate-800">{att.filename}</span>
                      <span className="text-slate-400 ml-2">
                        ({Math.max(1, Math.round(att.fileSize / 1024))} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownload(att.id, att.filename)}
                      className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-semibold shrink-0 ml-3"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No attachments uploaded yet.</p>
            )}
          </div>

          {/* Comments Section */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              <span>Discussion & Comments ({task.comments?.length || 0})</span>
            </h3>

            <div className="space-y-3">
              {task.comments && task.comments.length > 0 ? (
                task.comments.map((comment) => (
                  <div key={comment.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-slate-800">
                        {comment.author.fullName}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{comment.content}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 italic">No comments yet. Start the conversation!</p>
              )}
            </div>

            {/* Comment Box */}
            <form onSubmit={handleCommentSubmit} className="flex gap-2 pt-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or status update..."
                className="flex-1 text-xs px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
