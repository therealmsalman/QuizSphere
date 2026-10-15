import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, GraduationCap, LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ThemeToggle } from '../common/ThemeToggle';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { InstallAppButton } from '../common/InstallAppButton';
import { BrandMark } from '../common/BrandMark';

export const Navbar: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const { isAuthenticated, profile, role, signOut } = useAuth();

  const navLinks = [
    { label: 'Home', path: '/' },
    { label: 'Join room', path: '/join' },
    ...(isAuthenticated && (role === 'teacher' || role === 'admin')
      ? [
          { label: 'Dashboard', path: '/dashboard' },
          { label: 'Question banks', path: '/question-banks' },
        ]
      : []),
    ...(isAuthenticated && role === 'admin' ? [{ label: 'Administration', path: '/admin' }] : []),
  ];

  return (
    <nav className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-white/90 dark:bg-navy-950/90 backdrop-blur-md border-b border-navy-200/80 dark:border-navy-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-10 w-10 rounded-xl border border-navy-200 bg-white p-0.5 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform dark:border-navy-700">
              <BrandMark className="h-full w-full rounded-lg" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-navy-950 dark:text-white">
                Quiz<span className="text-brand-600 dark:text-brand-400">Sphere</span>
              </span>
              <span className="hidden sm:inline-block ml-2 text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                Live
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => {
              const isActive = location.pathname === link.path ||
                (link.path !== '/' && location.pathname.startsWith(`${link.path}/`));
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300 font-semibold'
                      : 'text-navy-600 hover:text-navy-950 hover:bg-navy-50 dark:text-navy-300 dark:hover:text-white dark:hover:bg-navy-900'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Right Action Controls */}
          <div className="hidden md:flex items-center gap-3">
            <InstallAppButton />
            <ThemeToggle />

            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 pl-2 border-l border-navy-200 dark:border-navy-800">
                  <div className="text-right">
                    <p className="text-xs font-bold text-navy-900 dark:text-white leading-tight">
                      {profile?.full_name || 'Active User'}
                    </p>
                    <Badge
                      variant={role === 'admin' ? 'danger' : role === 'teacher' ? 'teal' : 'navy'}
                      size="sm"
                    >
                      {role.toUpperCase()}
                    </Badge>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => signOut()}
                  leftIcon={<LogOut className="h-4 w-4" />}
                  title="Sign out"
                >
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button variant="ghost" size="sm" leftIcon={<LogIn className="h-4 w-4" />}>
                    Sign In
                  </Button>
                </Link>
                <Link to="/join">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<GraduationCap className="h-4 w-4" />}
                    className="shadow-sm shadow-brand-500/20"
                  >
                    Join as Student
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="flex md:hidden items-center gap-1">
            <ThemeToggle />
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-navy-600 dark:text-navy-300 hover:bg-navy-100 dark:hover:bg-navy-900"
              aria-label="Toggle navigation menu"
              aria-expanded={isOpen}
              aria-controls="mobile-navigation"
            >
              {isOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu dropdown */}
      {isOpen && (
        <div id="mobile-navigation" className="md:hidden border-b border-navy-200 dark:border-navy-800 bg-white dark:bg-navy-950 px-4 pt-2 pb-4 space-y-1 safe-area-bottom">
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 items-center px-3 py-2 rounded-lg text-base font-medium text-navy-700 dark:text-navy-200 hover:bg-navy-50 dark:hover:bg-navy-900"
            >
              {link.label}
            </Link>
          ))}
          <div className="flex justify-end pt-2">
            <InstallAppButton compact />
          </div>
          <div className="pt-3 border-t border-navy-100 dark:border-navy-800 flex flex-col gap-2">
            {isAuthenticated ? (
              <div className="flex items-center justify-between py-2">
                <div>
                  <p className="text-sm font-bold text-navy-900 dark:text-white">
                    {profile?.full_name}
                  </p>
                  <p className="text-xs text-navy-500">{profile?.email}</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => signOut()}>
                  Sign Out
                </Button>
              </div>
            ) : (
              <>
                <Link to="/login" onClick={() => setIsOpen(false)}>
                  <Button variant="outline" size="sm" className="w-full">
                    Sign In
                  </Button>
                </Link>
                <Link to="/join" onClick={() => setIsOpen(false)}>
                  <Button variant="primary" size="sm" className="w-full">
                    Enter Room Code
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};
