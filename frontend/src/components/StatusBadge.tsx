import React from 'react';

interface Props {
  status: string;
}

export const StatusBadge: React.FC<Props> = ({ status }) => {
  const getStyle = (s: string) => {
    switch (s.toLowerCase()) {
      case 'new':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'unassigned':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'pending':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'in_progress':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'fixed':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'verification':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'replied':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'resolved':
        return 'bg-slate-100 text-slate-700 border-slate-300';
      case 'reopened':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-200';
    }
  };

  const formatText = (s: string) => {
    return s.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStyle(status)}`}>
      {formatText(status)}
    </span>
  );
};
