import React from 'react';
import { Loader2 } from 'lucide-react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
  className?: string;
}

export const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  label = 'Loading content...',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8',
    xl: 'h-12 w-12',
  };

  return (
    <div
      role="status"
      aria-label={label}
      className={`inline-flex flex-col items-center justify-center gap-2 ${className}`}
    >
      <Loader2
        className={`${sizeClasses[size]} animate-spin text-brand-600 dark:text-brand-400`}
        aria-hidden="true"
      />
      {label && <span className="text-xs text-navy-500 dark:text-navy-400">{label}</span>}
      <span className="sr-only">{label}</span>
    </div>
  );
};
