import React, { useState, useEffect } from 'react';
import { X, Send, Mail, User, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { DeveloperItem, fetchDevelopers } from '../api/client';
import axios from 'axios';

interface Props {
  onSuccess: () => void;
  onClose: () => void;
}

export const SimulateEmailModal: React.FC<Props> = ({ onSuccess, onClose }) => {
  const [employees, setEmployees] = useState<DeveloperItem[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);

  // Form fields
  const [senderEmail, setSenderEmail] = useState('employee@s4carlisle.com');
  const [senderName, setSenderName] = useState('Employee Name');
  const [mailbox, setMailbox] = useState<'peoplehub' | 'inkflow'>('peoplehub');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [priority, setPriority] = useState('medium');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadEmployees();
  }, []);

  const loadEmployees = async () => {
    try {
      setLoadingEmployees(true);
      const devs = await fetchDevelopers();
      setEmployees(devs);
    } catch {
      // fallback
    } finally {
      setLoadingEmployees(false);
    }
  };

  const handleSelectEmployee = (empId: number) => {
    const selected = employees.find((e) => e.id === empId);
    if (selected) {
      setSenderName(selected.full_name);
      setSenderEmail(selected.email || `${selected.username}@s4carlisle.com`);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderEmail || !subject.trim() || !bodyText.trim()) {
      setError('Please fill in employee email, subject, and body.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await axios.post('/api/v1/webhook/incoming-email', {
        sender_name: senderName,
        sender_email: senderEmail.trim(),
        subject: subject.trim(),
        body_text: bodyText.trim(),
        mailbox,
        priority,
      });
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to ingest email via webhook.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800">Simulate Incoming Email</h3>
              <p className="text-xs text-slate-400">Trigger webhook email ingestion directly into CRM</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSend} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Select Employee */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Select Existing Employee (from cms_db)
            </label>
            <select
              onChange={(e) => handleSelectEmployee(Number(e.target.value))}
              className="w-full text-xs p-2.5 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">-- Or type custom sender below --</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.email || emp.username}) - {emp.team || 'Staff'}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Sender Name</label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="e.g. John Doe"
                className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Sender Email</label>
              <input
                type="email"
                required
                value={senderEmail}
                onChange={(e) => setSenderEmail(e.target.value)}
                placeholder="employee@s4carlisle.com"
                className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Target Support Mailbox</label>
              <select
                value={mailbox}
                onChange={(e) => setMailbox(e.target.value as any)}
                className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
              >
                <option value="peoplehub">supportpeoplehub@s4carlisle.com</option>
                <option value="inkflow">supportninjainkflow@s4carlisle.com</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full text-xs p-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Unable to submit attendance report"
              className="w-full text-xs px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Body Content</label>
            <textarea
              rows={4}
              required
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Hi Team, I am facing an issue when trying to submit..."
              className="w-full text-xs p-3 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-1.5 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send Simulated Email
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
