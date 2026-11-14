import React from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Home } from 'lucide-react';
import { Button } from '../components/common/Button';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16 text-center">
      <div className="max-w-md w-full p-8 rounded-3xl card-3d space-y-6">
        <div className="icon-3d-orb h-16 w-16 mx-auto rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-600 dark:from-brand-950 dark:to-brand-900/60 dark:text-brand-400 border border-brand-200/80 dark:border-brand-800 flex items-center justify-center">
          <HelpCircle className="h-8 w-8" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-navy-950 dark:text-white">
          404 — Page Not Found
        </h1>
        <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
          The requested assessment room, quiz view, or URL does not exist or has been relocated.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to="/">
            <Button variant="primary" size="md" leftIcon={<Home className="h-4 w-4" />}>
              Return to Homepage
            </Button>
          </Link>
          <Link to="/join">
            <Button variant="outline" size="md">
              Join Live Room
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
