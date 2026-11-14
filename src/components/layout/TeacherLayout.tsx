import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileQuestion,
  Database,
  Users,
  PlusCircle,
  Sparkles,
  History,
} from 'lucide-react';

interface TeacherLayoutProps {
  children: React.ReactNode;
}

export const TeacherLayout: React.FC<TeacherLayoutProps> = ({ children }) => {
  const location = useLocation();

  const teacherNav = [
    { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Quiz Library', path: '/quizzes', icon: FileQuestion },
    { label: 'Create Quiz', path: '/quizzes/new', icon: PlusCircle },
    { label: 'Question Bank', path: '/question-banks', icon: Database },
    { label: 'Class Management', path: '/classes', icon: Users },
    { label: 'Quiz History', path: '/teacher/history', icon: History },
  ];

  return (
    <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 md:py-8 gap-4 md:gap-8 min-w-0">
      {/* 3D Floating Sidebar Navigation */}
      <aside className="w-full md:w-64 shrink-0">
        <div className="space-y-3 md:sticky md:top-24 md:space-y-5">
          <div className="hidden md:block p-4 rounded-2xl card-3d bg-gradient-to-br from-white via-brand-50/40 to-teal-50/40 dark:from-navy-900 dark:via-brand-950/30 dark:to-navy-900 border border-brand-200/80 dark:border-brand-800/60">
            <div className="flex items-center gap-2 text-brand-700 dark:text-brand-300 font-bold text-xs uppercase tracking-wider mb-1.5">
              <div className="h-6 w-6 rounded-lg bg-brand-500/10 flex items-center justify-center text-brand-600 dark:text-brand-400">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <span>Teacher Workspace</span>
            </div>
            <p className="text-xs text-navy-600 dark:text-navy-400 leading-relaxed">
              Manage evaluations, author questions, and launch live rooms.
            </p>
          </div>

          <nav
            aria-label="Teacher workspace"
            className="no-scrollbar flex gap-2 overflow-x-auto pb-1 md:flex-col md:space-y-1.5 md:overflow-visible md:pb-0 md:p-2 md:rounded-2xl md:card-3d"
          >
            {teacherNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold tracking-tight transition-all duration-200 md:gap-3 ${
                    isActive
                      ? 'btn-3d-primary text-white'
                      : 'text-navy-600 hover:text-navy-950 hover:bg-navy-100/70 dark:text-navy-300 dark:hover:text-white dark:hover:bg-navy-800/60'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main content body */}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
};
