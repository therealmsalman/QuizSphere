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
    <nav className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-white/80 dark:bg-navy-950/80 backdrop-blur-xl border-b border-navy-200/70 dark:border-navy-800/80 shadow-[0_1px_0_0_rgba(255,255,255,0.8),0_4px_20px_-4px_rgba(15,23,42,0.04)] dark:shadow-[0_4px_24px_-4px_rgba(0,0,0,0.5)] transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* 3D Brand Logo */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="icon-3d-orb h-10 w-10 rounded-xl border border-navy-200/90 bg-gradient-to-b from-white to-navy-50 p-1 flex items-center justify-center group-hover:-translate-y-0.5 transition-all duration-200 dark:border-navy-700 dark:from-navy-800 dark:to-navy-900">
              <BrandMark className="h-full w-full rounded-lg" />
            </div>
            <div className="flex items-center">
              <span className="text-xl font-extrabold tracking-[-0.03em] text-navy-950 dark:text-white">
                Quiz<span className="bg-gradient-to-r from-brand-600 to-teal-500 bg-clip-text text-transparent dark:from-brand-400 dark:to-teal-300">Sphere</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 ml-2.5 text-[10px] uppercase tracking-[0.12em] font-bold px-2 py-0.5 rounded-full bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-700 dark:from-brand-950 dark:to-brand-900/60 dark:text-brand-300 border border-brand-200/90 dark:border-brand-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500 animate-pulse" />
                Live
              </span>
            </div>
          </Link>

          {/* Desktop 3D Recessed Pill Navigation */}
          <div className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-navy-100/70 dark:bg-navy-900/80 border border-navy-200/70 dark:border-navy-800/80 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
            {navLinks.map((link) => {
              const isActive =
                location.pathname === link.path ||
                (link.path !== '/' && location.pathname.startsWith(`${link.path}/`));
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold tracking-tight transition-all duration-200 ${
                    isActive
                      ? 'bg-white text-navy-950 dark:bg-navy-800 dark:text-white shadow-[0_1px_3px_rgba(15,23,42,0.08),0_1px_0_0_#cbd5e1,inset_0_1px_0_#ffffff] dark:shadow-[0_2px_6px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]'
                      : 'text-navy-600 hover:text-navy-950 dark:text-navy-400 dark:hover:text-white'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Right Action Controls */}
          <div className="hidden md:flex items-center gap-2.5">
            <InstallAppButton />
            <ThemeToggle />

            {isAuthenticated ? (
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2.5 pl-3 border-l border-navy-200/80 dark:border-navy-800">
                  <div className="text-right">
                    <p className="text-xs font-bold text-navy-900 dark:text-white leading-tight">
                      {profile?.full_name || 'Active User'}
                    </p>
                    <div className="mt-0.5">
                      <Badge
                        variant={role === 'admin' ? 'danger' : role === 'teacher' ? 'teal' : 'navy'}
                        size="sm"
                      >
                        {role.toUpperCase()}
                      </Badge>
                    </div>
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
                  >
                    Join as Student
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu button */}
          <div className="flex md:hidden items-center gap-1.5">
            <ThemeToggle />
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="btn-3d-outline flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-200/80 dark:border-navy-700/80 text-navy-700 dark:text-navy-200"
              aria-label="Toggle navigation menu"
              aria-expanded={isOpen}
              aria-controls="mobile-navigation"
            >
              {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu dropdown */}
      {isOpen && (
        <div
          id="mobile-navigation"
          className="md:hidden border-b border-navy-200/80 dark:border-navy-800 bg-white/95 dark:bg-navy-950/95 backdrop-blur-xl px-4 pt-2 pb-4 space-y-1.5 safe-area-bottom shadow-xl"
        >
          {navLinks.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 items-center px-3.5 py-2 rounded-xl text-sm font-semibold text-navy-800 dark:text-navy-100 hover:bg-navy-100/70 dark:hover:bg-navy-900"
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
