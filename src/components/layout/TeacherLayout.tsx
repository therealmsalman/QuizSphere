import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FileQuestion,
  Database,
  Users,
  PlusCircle,
  Sparkles,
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
  ];

  return (
    <div className="flex-1 flex flex-col md:flex-row max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 gap-8">
      {/* Sidebar navigation */}
      <aside className="w-full md:w-64 shrink-0">
        <div className="sticky top-24 space-y-6">
          <div className="p-4 rounded-xl bg-gradient-to-br from-brand-50 to-teal-100/50 dark:from-brand-950/40 dark:to-teal-900/20 border border-brand-200 dark:border-brand-800/80">
            <div className="flex items-center gap-2 text-brand-700 dark:text-brand-300 font-semibold text-sm mb-1">
              <Sparkles className="h-4 w-4" />
              <span>Teacher Workspace</span>
            </div>
            <p className="text-xs text-navy-600 dark:text-navy-300">
              Manage evaluations, author questions, and launch live rooms.
            </p>
          </div>

          <nav className="space-y-1">
            {teacherNav.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-sm shadow-brand-500/20 font-semibold'
                      : 'text-navy-700 hover:text-navy-950 hover:bg-navy-100 dark:text-navy-300 dark:hover:text-white dark:hover:bg-navy-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-navy-200 dark:border-navy-800">
            <div className="flex items-center justify-between text-xs text-navy-500 dark:text-navy-400 px-3">
              <span>Active Room</span>
              <span className="font-mono font-bold text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 rounded border border-brand-200 dark:border-brand-800">
                BIO99
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content body */}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
};
