import React from 'react';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'teal' | 'navy' | 'success' | 'warning' | 'danger' | 'outline';
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'teal',
  size = 'md',
  className = '',
  ...props
}) => {
  const variantClasses = {
    teal: 'bg-gradient-to-b from-brand-50 to-brand-100/70 text-brand-700 border border-brand-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:from-brand-950/80 dark:to-brand-900/40 dark:text-brand-300 dark:border-brand-800/80',
    navy: 'bg-gradient-to-b from-navy-50 to-navy-100 text-navy-800 border border-navy-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:from-navy-800 dark:to-navy-900 dark:text-navy-200 dark:border-navy-700',
    success: 'bg-gradient-to-b from-emerald-50 to-emerald-100/70 text-emerald-700 border border-emerald-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:from-emerald-950/80 dark:to-emerald-900/40 dark:text-emerald-300 dark:border-emerald-800/80',
    warning: 'bg-gradient-to-b from-amber-50 to-amber-100/70 text-amber-700 border border-amber-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:from-amber-950/80 dark:to-amber-900/40 dark:text-amber-300 dark:border-amber-800/80',
    danger: 'bg-gradient-to-b from-rose-50 to-rose-100/70 text-rose-700 border border-rose-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:from-rose-950/80 dark:to-rose-900/40 dark:text-rose-300 dark:border-rose-800/80',
    outline: 'bg-white/60 dark:bg-navy-900/60 border border-navy-200/90 text-navy-700 dark:border-navy-700 dark:text-navy-300',
  };

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5 rounded-md font-semibold tracking-tight',
    md: 'text-xs px-2.5 py-1 rounded-lg font-semibold tracking-tight',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 leading-none ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
};
