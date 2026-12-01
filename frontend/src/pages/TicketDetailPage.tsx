import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Mail,
  User,
  Building,
  Calendar,
  Send,
  UserPlus,
  Lock,
  Paperclip,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  PlayCircle,
  RotateCcw,
} from 'lucide-react';
import {
  fetchTicketDetail,
  updateTicketStatus,
  addInternalComment,
  createTicket,
  TicketDetail,
} from '../api/client';
import { StatusBadge } from '../components/StatusBadge';
import { AssignModal } from '../components/AssignModal';
import { ReplyModal } from '../components/ReplyModal';
import { ConversationTimeline } from '../components/ConversationTimeline';
import { useCurrentUser } from '../context/UserContext';

export const TicketDetailPage: React.FC = () => {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const { isAdmin, currentUser } = useCurrentUser();

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showReplyModal, setShowReplyModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopening, setReopening] = useState(false);

  // Internal Note form
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    if (ticketId) {
      loadTicket(true);
      const timer = setInterval(() => {
        loadTicket(false);
      }, 5000);
      return () => clearInterval(timer);
    }
  }, [ticketId, currentUser?.id]);

  const loadTicket = async (showLoadingSpinner: boolean = true) => {
    try {
      if (showLoadingSpinner) {
        setLoading(true);
      }
      setError(null);
      const data = await fetchTicketDetail(ticketId!, currentUser?.id);
      setTicket(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to load ticket from database.');
    } finally {
      if (showLoadingSpinner) {
        setLoading(false);
      }
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!ticket) return;
    try {
      await updateTicketStatus(ticket.ticket_id, { status: newStatus });
      await loadTicket();
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !ticket) return;

    try {
      setSubmittingComment(true);
      await addInternalComment(ticket.ticket_id, {
        author_id: currentUser?.id || 1,
        comment: commentText.trim(),
      });
      setCommentText('');
      await loadTicket();
    } catch (err) {
      console.error('Failed to add internal comment:', err);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleReopenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !reopenReason.trim()) return;
    try {
      setReopening(true);
      await createTicket({
        sender_name: currentUser.full_name,
        sender_email: currentUser.email,
        subject: `Re: ${ticket.subject} [#${ticket.ticket_id}]`,
        body_text: reopenReason.trim(),
        mailbox: ticket.mailbox,
        in_reply_to: ticket.message_id,
      } as any);
      setReopenReason('');
      setShowReopenModal(false);
      await loadTicket();
    } catch (err) {
      console.error('Failed to reopen ticket:', err);
    } finally {
      setReopening(false);
    }
  };

  if (loading) {
    return (
      <div className="py-32 flex flex-col items-center justify-center text-slate-400 gap-2">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        <p className="text-xs">Loading ticket details from cms_db...</p>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <button
          onClick={() => navigate('/')}
          className="text-xs font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1 mb-4"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </button>
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error || 'Ticket not found.'}</span>
        </div>
      </div>
    );
  }

  const isAssignedDev = Boolean(currentUser && ticket.assigned_to_id === currentUser.id);

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <button
            onClick={() => navigate('/')}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1 mb-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Tickets
          </button>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-slate-900 font-mono">{ticket.ticket_id}</h1>
            <StatusBadge status={ticket.status} />
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                ticket.priority === 'critical'
                  ? 'bg-rose-100 text-rose-800'
                  : ticket.priority === 'high'
                  ? 'bg-orange-100 text-orange-800'
                  : 'bg-blue-100 text-blue-800'
              }`}
            >
              {ticket.priority} priority
            </span>
          </div>
          <h2 className="text-sm font-semibold text-slate-700 mt-1">{ticket.subject}</h2>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {isAdmin ? (
            <>
              <button
                onClick={() => setShowAssignModal(true)}
                className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1.5 shadow-xs"
              >
                <UserPlus className="w-3.5 h-3.5 text-blue-600" />
                {ticket.assigned_to_id ? 'Reassign Developer' : 'Assign Developer'}
              </button>

              {ticket.status === 'pending' && (
                <button
                  onClick={() => handleStatusChange('in_progress')}
                  className="px-3.5 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-1.5 shadow-xs"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  Start Working
                </button>
              )}

              <button
                onClick={() => setShowReplyModal(true)}
                className="px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                Reply to Employee
              </button>

              <select
                value={ticket.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="text-xs py-2 px-3 border border-slate-200 rounded-lg bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
              >
                <option value="new">New</option>
                <option value="unassigned">Unassigned</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="fixed">Fixed</option>
                <option value="verification">Verification</option>
                <option value="replied">Replied</option>
                <option value="resolved">Resolved</option>
                <option value="reopened">Reopened</option>
              </select>
            </>
          ) : (
            <>
              {isAssignedDev && ticket.status === 'pending' && (
                <button
                  onClick={() => handleStatusChange('in_progress')}
                  className="px-3.5 py-2 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg flex items-center gap-1.5 shadow-xs"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  Start Working
                </button>
              )}

              {isAssignedDev && ticket.status === 'in_progress' && (
                <button
                  onClick={() => handleStatusChange('fixed')}
                  className="px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 shadow-xs"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Fixed
                </button>
              )}

              {isAssignedDev && (
                <button
                  onClick={() => setShowReplyModal(true)}
                  className="px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  Reply to Employee
                </button>
              )}

              {!isAssignedDev && ['replied', 'fixed', 'verification', 'resolved'].includes(ticket.status) && (
                <button
                  onClick={() => setShowReopenModal(true)}
                  className="px-4 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg flex items-center gap-1.5 shadow-xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reopen Ticket
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Conversation & Email Body */}
        <div className="lg:col-span-2 space-y-6">
          {/* Conversation History Timeline */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-semibold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500" />
              Conversation History & Activity
            </h3>

            <ConversationTimeline
              messages={ticket.messages}
              comments={ticket.comments}
              assignments={ticket.assignments}
              statusHistory={ticket.status_history}
              attachments={ticket.attachments}
              showInternalEvents={isAdmin || isAssignedDev}
            />
          </div>

          {/* Internal Comment Form (Admin / Assigned Developer) */}
          {(isAdmin || isAssignedDev) && (
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-800 mb-2 flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600" />
                Add Private Developer / Support Note
              </h3>
              <p className="text-xs text-slate-400 mb-3">
                Internal comments are strictly visible to staff and are NEVER emailed to the employee.
              </p>
              <form onSubmit={handleAddComment} className="space-y-3">
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Write internal findings, resolution notes, or technical updates..."
                  className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingComment || !commentText.trim()}
                    className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-900 text-white rounded-lg flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {submittingComment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                    Save Internal Note
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Right 1 Column: Metadata & Employee Information */}
        <div className="space-y-6">
          {/* Employee Information Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100 pb-2">
              Employee Information
            </h4>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-semibold flex items-center justify-center text-sm">
                {(ticket.employee_full_name || ticket.sender_name || 'E').charAt(0).toUpperCase()}
              </div>
              <div>
                <h5 className="text-sm font-semibold text-slate-900">
                  {ticket.employee_full_name || ticket.sender_name || 'Unknown Employee'}
                </h5>
                <p className="text-xs font-mono text-slate-400">{ticket.sender_email}</p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-50 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Department</span>
                <span className="font-medium text-slate-700">{ticket.department || 'N/A'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Role / Designation</span>
                <span className="font-medium text-slate-700">{ticket.employee_role || 'Employee'}</span>
              </div>
            </div>
          </div>

          {/* Ticket Information Card */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-100 pb-2">
              Assignment & Tracking
            </h4>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Assigned Developer</span>
                <span className="font-semibold text-slate-800">
                  {ticket.assigned_to_name || <span className="text-amber-600 font-normal italic">Unassigned</span>}
                </span>
              </div>
              {ticket.assigned_at && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Assigned Date</span>
                  <span className="font-medium text-slate-700">
                    {new Date(ticket.assigned_at).toLocaleDateString('en-GB', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              )}
              {ticket.assignments?.[0]?.seen_at && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Seen by Developer</span>
                  <span className="font-medium text-indigo-600">
                    {new Date(ticket.assignments[0].seen_at).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true,
                    })}
                  </span>
                </div>
              )}
              {ticket.assignment_notes && (
                <div className="p-2.5 bg-purple-50/50 rounded-lg border border-purple-100 text-purple-900 text-[11px]">
                  <span className="font-semibold">Instructions: </span>
                  {ticket.assignment_notes}
                </div>
              )}
              <div className="flex justify-between items-center pt-2 border-t border-slate-50">
                <span className="text-slate-400">Mailbox Channel</span>
                <span className="font-medium text-slate-700 capitalize">{ticket.mailbox} Support</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Created Date</span>
                <span className="font-medium text-slate-700">
                  {new Date(ticket.created_at).toLocaleString('en-GB', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: true,
                  })}
                </span>
              </div>
              {ticket.replied_at && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Last Replied</span>
                  <span className="font-medium text-emerald-600">
                    {new Date(ticket.replied_at).toLocaleString('en-GB', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true,
                    })}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Assign Modal */}
      {showAssignModal && (
        <AssignModal
          ticketId={ticket.ticket_id}
          currentAssigneeId={ticket.assigned_to_id}
          onSuccess={() => {
            loadTicket();
          }}
          onClose={() => setShowAssignModal(false)}
        />
      )}

      {/* Reply Modal */}
      {showReplyModal && (
        <ReplyModal
          ticketId={ticket.ticket_id}
          recipientEmail={ticket.sender_email}
          originalSubject={ticket.subject}
          mailbox={ticket.mailbox}
          onSuccess={() => {
            loadTicket();
          }}
          onClose={() => setShowReplyModal(false)}
        />
      )}

      {/* Reopen Ticket Modal (Employee) */}
      {showReopenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Reopen Ticket</h3>
                <p className="text-xs text-slate-500">
                  Let the support team know what is still not working on{' '}
                  <span className="font-mono font-semibold text-slate-700">{ticket.ticket_id}</span>.
                </p>
              </div>
            </div>

            <form onSubmit={handleReopenSubmit} className="space-y-3">
              <textarea
                rows={4}
                required
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Describe why the issue needs to be reopened..."
                className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              />
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={reopening}
                  onClick={() => {
                    setShowReopenModal(false);
                    setReopenReason('');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reopening || !reopenReason.trim()}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {reopening ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                  Reopen Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
