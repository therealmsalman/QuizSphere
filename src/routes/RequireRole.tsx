import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { Button } from '../components/common/Button';
import { Spinner } from '../components/common/Spinner';

export interface RequireRoleProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const RequireRole: React.FC<RequireRoleProps> = ({ allowedRoles, children }) => {
  const { role, isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-navy-950">
        <Spinner size="lg" label="Verifying permissions..." />
      </div>
    );
  }

  if (!isAuthenticated || !allowedRoles.includes(role)) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center min-h-[60vh]">
        <div className="max-w-md p-8 rounded-3xl card-3d space-y-4">
          <div className="icon-3d-orb h-14 w-14 rounded-2xl bg-gradient-to-b from-rose-50 to-rose-100/80 text-rose-600 dark:from-rose-950 dark:to-rose-900/60 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-navy-950 dark:text-white">
            Permission Restricted
          </h2>
          <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
            This workspace requires{' '}
            <span className="font-semibold text-brand-600 dark:text-brand-400">
              {allowedRoles.join(' or ')}
            </span>{' '}
            privileges. Your active profile has role: <span className="font-mono font-bold uppercase">{role}</span>.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link to="/">
              <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Go to Home
              </Button>
            </Link>
            <Link to="/join">
              <Button variant="primary" size="sm">
                Join as Student
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
