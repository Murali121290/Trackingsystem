import React from 'react';
import { LucideIcon } from 'lucide-react';

interface Props {
  title: string;
  count: number;
  icon: LucideIcon;
  colorClass: string;
  active?: boolean;
  onClick?: () => void;
}

export const StatCard: React.FC<Props> = ({
  title,
  count,
  icon: Icon,
  colorClass,
  active,
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      className={`p-4 rounded-xl border bg-white shadow-sm transition-all cursor-pointer ${
        active ? 'ring-2 ring-blue-500 border-blue-400' : 'hover:border-slate-300 hover:shadow'
      }`}
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{title}</p>
          <h3 className="text-2xl font-bold text-slate-800 mt-1">{count}</h3>
        </div>
        <div className={`p-2.5 rounded-lg ${colorClass}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
};
