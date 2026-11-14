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
          className="fixed inset-0 bg-navy-950/65 backdrop-blur-md transition-opacity"
          aria-hidden="true"
          onClick={onClose}
        />

        {/* 3D Spatial Dialog Box */}
        <div
          className={`card-3d relative max-h-[calc(100dvh-env(safe-area-inset-top))] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] text-left shadow-3d-lg transition-all sm:my-8 sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl sm:pb-0 ${widthClasses[maxWidth]} border border-navy-200/90 dark:border-navy-800 dark:bg-navy-900`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-white/95 backdrop-blur-md px-5 py-4 border-b border-navy-100/80 dark:border-navy-800/80 dark:bg-navy-900/95 sm:px-6 sm:py-4">
            <div>
              <h3
                id="modal-title"
                className="text-lg font-bold tracking-tight text-navy-950 dark:text-navy-50"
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
              className="btn-3d-outline flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-200/80 dark:border-navy-700 text-navy-500 hover:text-navy-900 dark:text-navy-400 dark:hover:text-white transition-all"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-5 sm:p-6">{children}</div>

          {footer && (
            <div className="safe-area-bottom flex flex-wrap items-center justify-end gap-3 border-t border-navy-100/80 bg-navy-50/60 px-5 py-4 dark:border-navy-800/80 dark:bg-navy-950/60 sm:px-6">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
