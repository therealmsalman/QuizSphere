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
      {/* Sidebar navigation */}
      <aside className="w-full md:w-64 shrink-0">
        <div className="space-y-3 md:sticky md:top-24 md:space-y-6">
          <div className="hidden md:block p-4 rounded-xl bg-gradient-to-br from-brand-50 to-teal-100/50 dark:from-brand-950/40 dark:to-teal-900/20 border border-brand-200 dark:border-brand-800/80">
            <div className="flex items-center gap-2 text-brand-700 dark:text-brand-300 font-semibold text-sm mb-1">
              <Sparkles className="h-4 w-4" />
              <span>Teacher Workspace</span>
            </div>
            <p className="text-xs text-navy-600 dark:text-navy-300">
              Manage evaluations, author questions, and launch live rooms.
            </p>
          </div>

          <nav aria-label="Teacher workspace" className="no-scrollbar flex gap-2 overflow-x-auto pb-1 md:flex-col md:space-y-1 md:overflow-visible md:pb-0">
            {teacherNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors md:gap-3 md:px-3.5 ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-500/20 font-semibold'
                      : 'text-navy-700 hover:text-navy-950 hover:bg-navy-100 dark:text-navy-300 dark:hover:text-white dark:hover:bg-navy-900'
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
