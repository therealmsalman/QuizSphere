import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  ...props
}) => {
  const baseClasses =
    'relative inline-flex min-h-11 items-center justify-center font-semibold tracking-tight rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none touch-manipulation';

  const variantClasses = {
    primary:
      'btn-3d-primary text-white border border-brand-500/80 focus:ring-brand-500',
    secondary:
      'btn-3d-secondary text-white border border-navy-700/80 focus:ring-navy-600 dark:border-navy-700',
    outline:
      'btn-3d-outline border border-navy-200/90 hover:border-navy-300 text-navy-800 focus:ring-brand-500 dark:border-navy-700/90 dark:text-navy-100 dark:hover:border-navy-600',
    ghost:
      'text-navy-600 hover:bg-navy-100/80 hover:text-navy-950 focus:ring-navy-400 dark:text-navy-300 dark:hover:bg-navy-800/70 dark:hover:text-white',
    danger:
      'btn-3d-danger text-white border border-red-500/80 focus:ring-red-500',
  };

  const sizeClasses = {
    sm: 'text-xs px-3.5 py-1.5 gap-1.5',
    md: 'text-sm px-4 py-2 gap-2',
    lg: 'text-sm sm:text-base px-5 py-2.5 gap-2.5',
  };

  return (
    <button
      disabled={disabled || isLoading}
      className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!isLoading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
};
