import React, { ErrorInfo, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { Button } from './Button';

interface ExamErrorBoundaryProps {
  children: ReactNode;
}

interface ExamErrorBoundaryState {
  error: Error | null;
}

export class ExamErrorBoundary extends React.Component<
  ExamErrorBoundaryProps,
  ExamErrorBoundaryState
> {
  state: ExamErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ExamErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('[ExamArena] Failed to render the assessment screen:', error, errorInfo);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <main className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-navy-50/50 dark:bg-navy-950 p-4 sm:p-6">
        <section className="w-full max-w-md rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-navy-900 p-6 text-center shadow-lg">
          <AlertCircle className="h-9 w-9 mx-auto text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-navy-900 dark:text-white">We couldn’t open this assessment</h1>
          <p className="mt-2 text-sm text-navy-600 dark:text-navy-400">
            Return to the room entry page and try again. If the issue continues, share this message with your teacher.
          </p>
          <p className="mt-3 break-words rounded-lg bg-navy-50 dark:bg-navy-950 p-3 text-left text-xs text-navy-500" role="status">
            {error.message || 'Unexpected assessment display error.'}
          </p>
          <Link to="/join" className="mt-4 block">
            <Button variant="primary" className="w-full">Return to room entry</Button>
          </Link>
        </section>
      </main>
    );
  }
}
