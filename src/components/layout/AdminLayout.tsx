import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, Users, Activity, Settings, AlertTriangle } from 'lucide-react';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const location = useLocation();

  const adminNav = [
    { label: 'System Overview', path: '/admin', icon: Activity },
    { label: 'User Governance', path: '/admin/users', icon: Users },
    { label: 'Security & Audit Logs', path: '/admin/audit', icon: Shield },
    { label: 'Platform Settings', path: '/admin/settings', icon: Settings },
  ];

  return (
    <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 md:py-8 gap-4 md:gap-8 min-w-0">
      {/* 3D Admin Sidebar */}
      <aside className="w-full md:w-64 shrink-0">
        <div className="space-y-3 md:sticky md:top-24 md:space-y-5">
          <div className="hidden md:block p-4 rounded-2xl bg-gradient-to-b from-navy-900 to-navy-950 text-white border border-navy-800 shadow-3d-dark">
            <div className="flex items-center gap-2 text-teal-400 font-bold text-xs uppercase tracking-wider mb-1.5">
              <div className="h-6 w-6 rounded-lg bg-teal-500/15 flex items-center justify-center text-teal-400">
                <Shield className="h-3.5 w-3.5" />
              </div>
              <span>Administrator Portal</span>
            </div>
            <p className="text-xs text-navy-400 leading-relaxed">
              Role provisioning, security audits, and global assessment controls.
            </p>
          </div>

          <nav
            aria-label="Administrator sections"
            className="no-scrollbar flex gap-2 overflow-x-auto pb-1 md:flex-col md:space-y-1.5 md:overflow-visible md:pb-0 md:p-2 md:rounded-2xl md:card-3d"
          >
            {adminNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold tracking-tight transition-all duration-200 md:gap-3 ${
                    isActive
                      ? 'btn-3d-secondary text-white'
                      : 'text-navy-600 hover:text-navy-950 hover:bg-navy-100/70 dark:text-navy-300 dark:hover:text-white dark:hover:bg-navy-800/60'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex p-3.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-gradient-to-b from-amber-50/90 to-amber-50/40 dark:from-amber-950/40 dark:to-amber-950/20 text-amber-800 dark:text-amber-300 text-xs items-start gap-2.5 shadow-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>Privileged actions require verified admin role via Supabase Auth metadata.</span>
          </div>
        </div>
      </aside>

      {/* Admin Main Body */}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
};
