import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Inbox,
  AlertCircle,
  Clock,
  PlayCircle,
  CheckCircle,
  Search,
  Filter,
  RefreshCw,
  Mail,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  Eye,
  Send,
  Loader2,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import {
  fetchDashboardStats,
  fetchTickets,
  triggerMailboxPoll,
  deleteTicket,
  DashboardStats,
  TicketItem,
} from '../api/client';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { AssignModal } from '../components/AssignModal';
import { SimulateEmailModal } from '../components/SimulateEmailModal';
import { NewTicketModal } from '../components/NewTicketModal';
import { useCurrentUser } from '../context/UserContext';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, isAdmin } = useCurrentUser();

  // Stats state
  const [stats, setStats] = useState<DashboardStats>({
    total_tickets: 0,
    new_tickets: 0,
    unassigned_tickets: 0,
    pending_tickets: 0,
    in_progress_tickets: 0,
    resolved_tickets: 0,
    replied_tickets: 0,
  });

  // Table state
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);

  // Filters
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('all');
  const [mailbox, setMailbox] = useState('all');
  const [scope, setScope] = useState<'all' | 'raised' | 'assigned'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TicketItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Modals
  const [assigningTicketId, setAssigningTicketId] = useState<string | null>(null);
  const [showSimulateModal, setShowSimulateModal] = useState(false);
  const [showNewTicketModal, setShowNewTicketModal] = useState(false);

  useEffect(() => {
    loadData(true);
    // Auto-refresh every 5 seconds so the UI updates automatically in real-time
    const interval = setInterval(() => {
      loadData(false);
    }, 5000);
    return () => clearInterval(interval);
  }, [currentUser, activeTab, search, priority, mailbox, scope, page]);

  const loadData = async (showLoadingSpinner: boolean = true) => {
    try {
      if (showLoadingSpinner) {
        setLoading(true);
      }
      const [statsData, ticketsData] = await Promise.all([
        fetchDashboardStats({
          user_email: currentUser.email,
          user_role: currentUser.role,
          user_id: currentUser.id,
        }),
        fetchTickets({
          search: search || undefined,
          status: activeTab !== 'all' ? activeTab : undefined,
          priority: priority !== 'all' ? priority : undefined,
          mailbox: mailbox !== 'all' ? mailbox : undefined,
          scope: !isAdmin && scope !== 'all' ? scope : undefined,
          user_email: currentUser.email,
          user_role: currentUser.role,
          user_id: currentUser.id,
          page,
          page_size: pageSize,
        }),
      ]);
      setStats(statsData);
      setTickets(ticketsData.items);
      setTotalCount(ticketsData.total);
    } catch (err) {
      console.error('Failed to fetch ticket data:', err);
    } finally {
      if (showLoadingSpinner) {
        setLoading(false);
      }
    }
  };

  const handleManualPoll = async () => {
    try {
      setPolling(true);
      await triggerMailboxPoll('all');
      await loadData();
    } catch (err) {
      console.error('Manual poll error:', err);
    } finally {
      setPolling(false);
    }
  };

  const handleDeleteTicket = async () => {
    if (!deleteTarget || deleteTarget.assigned_to_id) return;
    try {
      setDeletingId(deleteTarget.ticket_id);
      setDeleteError(null);
      await deleteTicket(deleteTarget.ticket_id, {
        user_role: currentUser.role,
        user_email: currentUser.email,
      });
      setDeleteTarget(null);
      await loadData(false);
    } catch (err: any) {
      setDeleteError(err?.response?.data?.detail || 'Failed to delete ticket.');
    } finally {
      setDeletingId(null);
    }
  };

  const tabs = isAdmin
    ? [
        { id: 'all', label: 'All Tickets' },
        { id: 'new', label: 'New', count: stats.new_tickets },
        { id: 'unassigned', label: 'Unassigned', count: stats.unassigned_tickets },
        { id: 'pending', label: 'Pending Dev', count: stats.pending_tickets },
        { id: 'in_progress', label: 'In Progress', count: stats.in_progress_tickets },
        { id: 'replied', label: 'Replied', count: stats.replied_tickets },
        { id: 'resolved', label: 'Resolved', count: stats.resolved_tickets },
      ]
    : [
        { id: 'all', label: 'My Tickets' },
        { id: 'new', label: 'Awaiting Support', count: stats.new_tickets },
        { id: 'in_progress', label: 'In Progress', count: stats.in_progress_tickets },
        { id: 'replied', label: 'Replied', count: stats.replied_tickets },
        { id: 'resolved', label: 'Resolved', count: stats.resolved_tickets },
      ];

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Mail className="w-6 h-6 text-blue-600" />
            {isAdmin ? 'Support Ticket Management' : 'My Support Tickets'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Real-time database-driven internal help desk for Inkflow & PeopleHub (Admin View - All Tickets)'
              : `Viewing tickets raised by ${currentUser.full_name} (${currentUser.email})`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isAdmin ? (
            <>
              <button
                onClick={() => setShowSimulateModal(true)}
                className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 shadow-xs transition-all"
              >
                <Mail className="w-3.5 h-3.5" />
                + Simulate Incoming Email
              </button>

              <button
                onClick={handleManualPoll}
                disabled={polling}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 shadow-xs transition-all disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${polling ? 'animate-spin text-blue-600' : ''}`} />
                {polling ? 'Checking IMAP...' : 'Poll Mailboxes Now'}
              </button>
            </>
          ) : (
            <button
              onClick={() => setShowNewTicketModal(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 shadow-xs transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              + Raise New Ticket
            </button>
          )}
        </div>
      </div>

      {/* Dashboard Metrics */}
      {isAdmin ? (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          <StatCard
            title="Total Tickets"
            count={stats.total_tickets}
            icon={Inbox}
            colorClass="bg-slate-100 text-slate-700"
            active={activeTab === 'all'}
            onClick={() => {
              setActiveTab('all');
              setPage(1);
            }}
          />
          <StatCard
            title="New Emails"
            count={stats.new_tickets}
            icon={Mail}
            colorClass="bg-blue-100 text-blue-700"
            active={activeTab === 'new'}
            onClick={() => {
              setActiveTab('new');
              setPage(1);
            }}
          />
          <StatCard
            title="Unassigned"
            count={stats.unassigned_tickets}
            icon={AlertCircle}
            colorClass="bg-amber-100 text-amber-700"
            active={activeTab === 'unassigned'}
            onClick={() => {
              setActiveTab('unassigned');
              setPage(1);
            }}
          />
          <StatCard
            title="Pending Dev"
            count={stats.pending_tickets}
            icon={Clock}
            colorClass="bg-purple-100 text-purple-700"
            active={activeTab === 'pending'}
            onClick={() => {
              setActiveTab('pending');
              setPage(1);
            }}
          />
          <StatCard
            title="In Progress"
            count={stats.in_progress_tickets}
            icon={PlayCircle}
            colorClass="bg-indigo-100 text-indigo-700"
            active={activeTab === 'in_progress'}
            onClick={() => {
              setActiveTab('in_progress');
              setPage(1);
            }}
          />
          <StatCard
            title="Replied"
            count={stats.replied_tickets}
            icon={Send}
            colorClass="bg-cyan-100 text-cyan-700"
            active={activeTab === 'replied'}
            onClick={() => {
              setActiveTab('replied');
              setPage(1);
            }}
          />
          <StatCard
            title="Resolved"
            count={stats.resolved_tickets}
            icon={CheckCircle}
            colorClass="bg-emerald-100 text-emerald-700"
            active={activeTab === 'resolved'}
            onClick={() => {
              setActiveTab('resolved');
              setPage(1);
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <StatCard
            title="My Tickets"
            count={stats.total_tickets}
            icon={Inbox}
            colorClass="bg-slate-100 text-slate-700"
            active={activeTab === 'all'}
            onClick={() => {
              setActiveTab('all');
              setPage(1);
            }}
          />
          <StatCard
            title="Awaiting Support"
            count={stats.new_tickets}
            icon={Clock}
            colorClass="bg-amber-100 text-amber-700"
            active={activeTab === 'new'}
            onClick={() => {
              setActiveTab('new');
              setPage(1);
            }}
          />
          <StatCard
            title="In Progress"
            count={stats.in_progress_tickets}
            icon={PlayCircle}
            colorClass="bg-indigo-100 text-indigo-700"
            active={activeTab === 'in_progress'}
            onClick={() => {
              setActiveTab('in_progress');
              setPage(1);
            }}
          />
          <StatCard
            title="Replied"
            count={stats.replied_tickets}
            icon={Send}
            colorClass="bg-cyan-100 text-cyan-700"
            active={activeTab === 'replied'}
            onClick={() => {
              setActiveTab('replied');
              setPage(1);
            }}
          />
          <StatCard
            title="Resolved"
            count={stats.resolved_tickets}
            icon={CheckCircle}
            colorClass="bg-emerald-100 text-emerald-700"
            active={activeTab === 'resolved'}
            onClick={() => {
              setActiveTab('resolved');
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        {/* Tabs */}
        <div className="flex border-b border-slate-100 pb-2 gap-2 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-blue-50 text-blue-700 border border-blue-200 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {tab.label}
              {tab.count !== undefined && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                    activeTab === tab.id ? 'bg-blue-200 text-blue-800' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filter Inputs */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by ticket ID, employee name, email, or subject..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            {!isAdmin && (stats.assigned_to_me_tickets ?? 0) > 0 && (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'raised', label: 'Raised by Me' },
                  { id: 'assigned', label: 'Assigned to Me' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setScope(opt.id as 'all' | 'raised' | 'assigned');
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-md transition-all ${
                      scope === opt.id
                        ? 'bg-white text-blue-700 shadow-2xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <select
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value);
                setPage(1);
              }}
              className="text-xs py-1.5 px-3 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>

            <select
              value={mailbox}
              onChange={(e) => {
                setMailbox(e.target.value);
                setPage(1);
              }}
              className="text-xs py-1.5 px-3 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Mailboxes</option>
              <option value="inkflow">Inkflow Support</option>
              <option value="peoplehub">PeopleHub Support</option>
            </select>
          </div>
        </div>
      </div>

      {/* Ticket Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
            <p className="text-xs">Querying PostgreSQL database...</p>
          </div>
        ) : tickets.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Inbox className="w-10 h-10 text-slate-300 stroke-[1.5]" />
            <h4 className="text-sm font-semibold text-slate-700">No tickets found</h4>
            <p className="text-xs text-slate-400">Try adjusting your filters or poll the mailbox for new emails.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Ticket ID</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Mailbox</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Assigned Dev</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Received</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-blue-600">
                      <button
                        onClick={() => navigate(`/tickets/${t.ticket_id}`)}
                        className="hover:underline text-left"
                      >
                        {t.ticket_id}
                      </button>
                      {!isAdmin && (
                        <div className="mt-1 flex flex-wrap gap-1 font-sans">
                          {t.assigned_to_id === currentUser.id && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              Assigned to Me
                            </span>
                          )}
                          {(t.sender_email || '').toLowerCase() === currentUser.email.toLowerCase() && (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                              Raised by Me
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{t.sender_name || 'Employee'}</div>
                      <div className="text-[11px] text-slate-400 font-mono">{t.sender_email}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs truncate">
                      <span className="font-medium text-slate-800 hover:underline cursor-pointer" onClick={() => navigate(`/tickets/${t.ticket_id}`)}>
                        {t.subject}
                      </span>
                      {t.department && (
                        <div className="text-[11px] text-slate-400">{t.department}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          t.mailbox === 'inkflow'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {t.mailbox === 'inkflow' ? 'Inkflow' : 'PeopleHub'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          t.priority === 'critical'
                            ? 'bg-rose-100 text-rose-800'
                            : t.priority === 'high'
                            ? 'bg-orange-100 text-orange-800'
                            : t.priority === 'medium'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {t.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {t.assigned_to_name ? (
                        <span className="font-medium text-slate-700">{t.assigned_to_name}</span>
                      ) : (
                        <span className="text-slate-400 italic">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap text-[11px]">
                      {new Date(t.created_at).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                      {isAdmin && !t.assigned_to_id && (
                        <button
                          onClick={() => setAssigningTicketId(t.ticket_id)}
                          className="px-2.5 py-1 text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3 h-3" />
                          Assign
                        </button>
                      )}
                      <button
                        onClick={() => navigate(`/tickets/${t.ticket_id}`)}
                        className="px-2.5 py-1 text-[11px] font-medium bg-slate-50 text-slate-700 border border-slate-200 rounded hover:bg-slate-100 inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        View
                      </button>
                      {(isAdmin || (t.sender_email || '').toLowerCase() === currentUser.email.toLowerCase()) && (
                        <button
                          type="button"
                          disabled={Boolean(t.assigned_to_id) || deletingId === t.ticket_id}
                          onClick={() => {
                            setDeleteError(null);
                            setDeleteTarget(t);
                          }}
                          title={
                            t.assigned_to_id
                              ? 'Cannot delete: ticket is already assigned'
                              : 'Delete unassigned ticket'
                          }
                          className={`px-2 py-1 text-[11px] font-medium rounded border inline-flex items-center gap-1 ${
                            t.assigned_to_id
                              ? 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                              : 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
                          }`}
                        >
                          {deletingId === t.ticket_id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Trash2 className="w-3 h-3" />
                          )}
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalCount > pageSize && (
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <div>
              Showing <span className="font-medium">{(page - 1) * pageSize + 1}</span> to{' '}
              <span className="font-medium">{Math.min(page * pageSize, totalCount)}</span> of{' '}
              <span className="font-medium">{totalCount}</span> tickets
            </div>
            <div className="flex gap-1">
              <button
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
                className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page * pageSize >= totalCount}
                onClick={() => setPage(page + 1)}
                className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Assign Modal (Admin only) */}
      {isAdmin && assigningTicketId && (
        <AssignModal
          ticketId={assigningTicketId}
          onSuccess={() => {
            loadData();
          }}
          onClose={() => setAssigningTicketId(null)}
        />
      )}

      {/* Simulate Incoming Email Modal (Admin only) */}
      {isAdmin && showSimulateModal && (
        <SimulateEmailModal
          onSuccess={() => {
            loadData();
          }}
          onClose={() => setShowSimulateModal(false)}
        />
      )}

      {/* New Support Ticket Modal (Employees / Normal Users) */}
      <NewTicketModal
        isOpen={showNewTicketModal}
        onClose={() => setShowNewTicketModal(false)}
        onTicketCreated={() => {
          loadData();
        }}
      />

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Delete Unassigned Ticket</h3>
                <p className="text-xs text-slate-600">
                  Are you sure you want to delete{' '}
                  <span className="font-mono font-semibold text-slate-900">{deleteTarget.ticket_id}</span>
                  {deleteTarget.subject ? ` ("${deleteTarget.subject}")` : ''}? This action cannot be undone.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={handleDeleteTicket}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {deletingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Delete Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
