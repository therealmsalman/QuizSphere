import React, { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

export const ThemeToggle: React.FC = () => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      localStorage.getItem('quizsphere-theme') === 'dark' ||
      (!('quizsphere-theme' in localStorage) &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('quizsphere-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('quizsphere-theme', 'light');
    }
  }, [isDark]);

  return (
    <button
      type="button"
      onClick={() => setIsDark(!isDark)}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="btn-3d-outline flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-200/80 dark:border-navy-700/80 text-navy-600 hover:text-navy-950 dark:text-navy-300 dark:hover:text-white transition-all"
    >
      {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-navy-700" />}
    </button>
  );
};
