import React, { useState, useEffect } from 'react';
import { X, Search, UserCheck, AlertCircle, Loader2 } from 'lucide-react';
import { DeveloperItem, assignTicket, fetchDevelopers } from '../api/client';

interface Props {
  ticketId: string;
  currentAssigneeId?: number;
  onSuccess: (assignedName: string) => void;
  onClose: () => void;
}

export const AssignModal: React.FC<Props> = ({
  ticketId,
  currentAssigneeId,
  onSuccess,
  onClose,
}) => {
  const [developers, setDevelopers] = useState<DeveloperItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDevId, setSelectedDevId] = useState<number | null>(currentAssigneeId || null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadDevelopers();
  }, []);

  const loadDevelopers = async () => {
    try {
      setLoading(true);
      const data = await fetchDevelopers();
      setDevelopers(data);
    } catch (err: any) {
      setError('Failed to load developers from database.');
    } finally {
      setLoading(false);
    }
  };

  const handleAssign = async () => {
    if (!selectedDevId) {
      setError('Please select a developer to assign.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      const res = await assignTicket(ticketId, {
        developer_id: selectedDevId,
        notes: notes.trim(),
      });
      onSuccess(res.assigned_to);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Assignment failed on server.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredDevs = developers.filter((d) => {
    const q = searchTerm.toLowerCase();
    return (
      d.full_name.toLowerCase().includes(q) ||
      d.username.toLowerCase().includes(q) ||
      (d.email && d.email.toLowerCase().includes(q)) ||
      (d.team && d.team.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-800">Assign Developer</h3>
            <p className="text-xs text-slate-500 mt-0.5">Ticket #{ticketId}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/50">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Search developer by name, username, team..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            />
          </div>
        </div>

        {/* Developer List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
              <p className="text-xs">Loading available developers...</p>
            </div>
          ) : filteredDevs.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs">No developers matching search query.</div>
          ) : (
            filteredDevs.map((dev) => {
              const isSelected = selectedDevId === dev.id;
              return (
                <div
                  key={dev.id}
                  onClick={() => setSelectedDevId(dev.id)}
                  className={`p-3 rounded-lg border text-sm cursor-pointer transition-all flex items-center justify-between ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center font-medium text-xs ${
                        isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {dev.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-medium text-slate-800 text-xs">{dev.full_name}</h4>
                      <p className="text-[11px] text-slate-400">
                        {dev.team || 'Engineering'} • {dev.email || dev.username}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium ${
                        dev.active_ticket_count === 0
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : dev.active_ticket_count < 3
                          ? 'bg-blue-50 text-blue-700 border border-blue-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {dev.active_ticket_count} active tickets
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Notes */}
        <div className="p-4 border-t border-slate-100 bg-slate-50/30">
          <label className="block text-xs font-medium text-slate-700 mb-1">Internal Instructions / Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add internal instructions for the developer..."
            className="w-full text-xs p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          />
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 bg-white flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={handleAssign}
            disabled={submitting || !selectedDevId}
            className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1.5 disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
            Confirm Assignment
          </button>
        </div>
      </div>
    </div>
  );
};
