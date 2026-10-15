import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = 'md',
}) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const widthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain"
    >
      <div className="flex min-h-screen min-h-[100dvh] items-end justify-center p-0 text-center sm:items-center sm:p-4">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm transition-opacity"
          aria-hidden="true"
          onClick={onClose}
        />

        {/* Dialog Box */}
        <div
          className={`relative max-h-[calc(100dvh-env(safe-area-inset-top))] w-full overflow-y-auto overscroll-contain rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] text-left shadow-2xl transition-all sm:my-8 sm:max-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:pb-0 ${widthClasses[maxWidth]} border border-navy-200 dark:border-navy-800 dark:bg-navy-900`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-white px-4 py-3 border-b border-navy-100 dark:border-navy-800 dark:bg-navy-900 sm:px-6 sm:py-4">
            <div>
              <h3
                id="modal-title"
                className="text-lg font-semibold text-navy-900 dark:text-navy-50"
              >
                {title}
              </h3>
              {description && (
                <p className="text-xs text-navy-500 dark:text-navy-400 mt-0.5">{description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-navy-400 hover:text-navy-700 hover:bg-navy-100 dark:hover:text-navy-200 dark:hover:bg-navy-800 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="p-4 sm:p-6">{children}</div>

          {footer && (
            <div className="safe-area-bottom flex flex-wrap items-center justify-end gap-3 border-t border-navy-100 bg-navy-50/50 px-4 py-4 dark:border-navy-800 dark:bg-navy-950/50 sm:px-6">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
