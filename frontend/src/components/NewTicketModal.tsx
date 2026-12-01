import React, { useState } from 'react';
import { X, Send, Loader2, AlertCircle } from 'lucide-react';
import { createTicket } from '../api/client';
import { useCurrentUser } from '../context/UserContext';

interface NewTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTicketCreated: () => void;
}

export const NewTicketModal: React.FC<NewTicketModalProps> = ({ isOpen, onClose, onTicketCreated }) => {
  const { currentUser } = useCurrentUser();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [mailbox, setMailbox] = useState('inkflow');
  const [priority, setPriority] = useState('medium');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) {
      setError('Please provide both subject and description.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      await createTicket({
        sender_name: currentUser.full_name,
        sender_email: currentUser.email,
        subject: subject.trim(),
        body_text: body.trim(),
        mailbox,
        priority,
      });

      setSubject('');
      setBody('');
      onTicketCreated();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Raise New Support Ticket</h3>
            <p className="text-[11px] text-slate-500">
              Submitting as: <strong className="text-slate-700">{currentUser.full_name}</strong> ({currentUser.email})
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 rounded-lg p-1 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Service</label>
              <select
                value={mailbox}
                onChange={(e) => setMailbox(e.target.value)}
                className="w-full text-xs py-2 px-3 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="inkflow">Ninja Inkflow Platform</option>
                <option value="peoplehub">S4C PeopleHub</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full text-xs py-2 px-3 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="low">Low (General Query)</option>
                <option value="medium">Medium (Standard Issue)</option>
                <option value="high">High (Blocking Work)</option>
                <option value="critical">Critical (System Down)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Issue Subject</label>
            <input
              type="text"
              placeholder="e.g. Cannot download final PDF or checkout chapter"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full text-xs py-2 px-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description / Details</label>
            <textarea
              rows={4}
              placeholder="Please describe what happened, steps to reproduce, or chapter code..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              required
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  Submit Ticket
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
