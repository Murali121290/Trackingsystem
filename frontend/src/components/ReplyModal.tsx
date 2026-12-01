import React, { useState } from 'react';
import { X, Send, AlertTriangle, AlertCircle, Loader2 } from 'lucide-react';
import { sendTicketReply } from '../api/client';

interface Props {
  ticketId: string;
  recipientEmail: string;
  originalSubject: string;
  mailbox: string;
  onSuccess: () => void;
  onClose: () => void;
}

export const ReplyModal: React.FC<Props> = ({
  ticketId,
  recipientEmail,
  originalSubject,
  mailbox,
  onSuccess,
  onClose,
}) => {
  const [replyBody, setReplyBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanSubject = originalSubject.toLowerCase().startsWith('re:') ? originalSubject : `Re: ${originalSubject}`;

  const handleSendReply = async () => {
    if (!replyBody.trim()) {
      setError('Please enter a reply message.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await sendTicketReply(ticketId, {
        body_text: replyBody.trim(),
        body_html: `<div style="font-family: sans-serif; line-height: 1.6; color: #334155;">${replyBody
          .trim()
          .replace(/\n/g, '<br/>')}</div>`,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to dispatch email reply via SMTP.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800">Reply to Employee via Email</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              From: <span className="font-mono text-slate-700 font-medium">
                {mailbox?.toLowerCase().includes('inkflow') ? 'supportninjainkflow@s4carlisle.com' : 'supportpeoplehub@s4carlisle.com'}
              </span>
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Recipient (To)</label>
            <input
              type="text"
              readOnly
              value={recipientEmail}
              className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-600 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">Subject</label>
            <input
              type="text"
              readOnly
              value={`${cleanSubject} [#${ticketId}]`}
              className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-slate-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reply Message</label>
            <textarea
              rows={8}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              placeholder="Type your response to the employee here..."
              className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-[11px] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <strong>Live Email Dispatch:</strong> Clicking Send Reply queues an email to{' '}
              <span className="font-mono">{recipientEmail}</span> via Outlook / OneDrive Outbox and updates ticket status to{' '}
              <span className="font-semibold text-emerald-700">Replied</span>.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={handleSendReply}
            disabled={submitting || !replyBody.trim()}
            className="px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            Send Reply Email
          </button>
        </div>
      </div>
    </div>
  );
};
