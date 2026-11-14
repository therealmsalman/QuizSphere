import React from 'react';
import { HelpCircle } from 'lucide-react';
import { Button } from './Button';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) => {
  return (
    <div
      className={`card-3d flex flex-col items-center justify-center p-10 text-center rounded-3xl border border-dashed border-navy-200/90 dark:border-navy-800 bg-gradient-to-b from-white to-navy-50/40 dark:from-navy-900/80 dark:to-navy-950/40 ${className}`}
    >
      <div className="icon-3d-orb h-14 w-14 rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100/80 dark:from-brand-950 dark:to-brand-900/60 border border-brand-200/80 dark:border-brand-800 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-4">
        {icon || <HelpCircle className="h-6 w-6" />}
      </div>
      <h4 className="text-base font-bold tracking-tight text-navy-950 dark:text-navy-100">{title}</h4>
      <p className="text-sm text-navy-500 dark:text-navy-400 max-w-sm mt-1.5 mb-6 leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
