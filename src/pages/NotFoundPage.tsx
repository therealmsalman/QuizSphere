import React from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Home } from 'lucide-react';
import { Button } from '../components/common/Button';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16 bg-navy-50/50 dark:bg-navy-950/60 text-center">
      <div className="max-w-md space-y-6">
        <div className="h-16 w-16 mx-auto rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 flex items-center justify-center">
          <HelpCircle className="h-8 w-8" />
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight text-navy-950 dark:text-white">
          404 — Page Not Found
        </h1>
        <p className="text-sm text-navy-600 dark:text-navy-400">
          The requested assessment room, quiz view, or URL does not exist or has been relocated.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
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
