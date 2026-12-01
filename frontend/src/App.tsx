import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Shield, User, Users, ChevronDown } from 'lucide-react';
import { DashboardPage } from './pages/DashboardPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { UserProvider, useCurrentUser } from './context/UserContext';

function Header() {
  const { currentUser, isAdmin } = useCurrentUser();

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
      <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-8 px-2.5 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center font-extrabold text-xs tracking-wider shadow-xs">
            S4C
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900 text-sm tracking-tight">S4C CRM</span>
            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-mono font-medium">
              v1.0
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
          {/* User Profile */}
          <div className="relative flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
            <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-[11px]">
              {currentUser.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div className="text-left">
              <div className="text-[11px] font-bold text-slate-800 leading-tight">
                {currentUser.full_name}
              </div>
              <div className="text-[10px] text-slate-400 leading-none">
                {currentUser.username}
              </div>
            </div>

            {(() => {
              const roleLabel = (currentUser.role || 'Employee').trim();
              const roleLower = roleLabel.toLowerCase();
              const badgeStyle =
                roleLower === 'admin'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : roleLower === 'manager'
                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                  : 'bg-slate-100 text-slate-700 border border-slate-200';
              return (
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider ${badgeStyle}`}>
                  {roleLabel}
                </span>
              );
            })()}
          </div>

          <a
            href="http://localhost:8085/portal"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors"
            title="Return to Ninja Inkflow Portal"
          >
            ← Ninja Portal
          </a>
        </div>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <UserProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-slate-50 flex flex-col">
          <Header />
          {/* Content */}
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/tickets/:ticketId" element={<TicketDetailPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </UserProvider>
  );
}
