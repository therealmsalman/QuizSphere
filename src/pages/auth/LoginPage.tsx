import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Sparkles, Mail, Lock, LogIn, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { isSupabaseConfigured } from '../../lib/supabase';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('teacher@quizsphere.edu');
  const [password, setPassword] = useState('teacher-secret-123');
  const { signIn, error, isLoading, clearError, switchDemoRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const fromLocation = (location.state as { from?: { pathname: string } })?.from?.pathname || '/dashboard';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    const result = await signIn(email.trim(), password);
    if (result.success) {
      navigate(fromLocation, { replace: true });
    }
  };

  const handleQuickFill = (role: 'teacher' | 'student' | 'admin') => {
    clearError();
    switchDemoRole(role);
    if (role === 'teacher') {
      setEmail('teacher@quizsphere.edu');
      setPassword('teacher-secret-123');
    } else if (role === 'student') {
      setEmail('alex.rivera@student.edu');
      setPassword('student-secret-123');
    } else {
      setEmail('admin@quizsphere.edu');
      setPassword('admin-secret-123');
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-navy-50/50 dark:bg-navy-950/60">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="h-10 w-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-md">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-navy-950 dark:text-white">
              Quiz<span className="text-brand-600 dark:text-brand-400">Sphere</span>
            </span>
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-navy-900 dark:text-white">
            Welcome back
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            Sign in to access your quizzes, classes, and assessment sessions
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="p-3.5 rounded-xl border border-brand-200 dark:border-brand-900/60 bg-brand-50/70 dark:bg-brand-950/40 text-brand-900 dark:text-brand-200 text-xs flex items-start gap-2.5">
            <Info className="h-4 w-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Local Demonstration Mode</p>
              <p className="text-brand-700 dark:text-brand-300 mt-0.5">
                Supabase credentials not yet configured. Use quick-fill buttons below to preview
                authenticated roles.
              </p>
            </div>
          </div>
        )}

        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <Input
                label="Email Address"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="h-4 w-4" />}
                placeholder="you@institution.edu"
              />

              <Input
                label="Password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" />}
                placeholder="••••••••••••"
              />

              <div className="flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-navy-600 dark:text-navy-300">
                  <input
                    type="checkbox"
                    defaultChecked
                    className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span>Remember this device</span>
                </label>
                <Link
                  to="/forgot-password"
                  className="text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                isLoading={isLoading}
                rightIcon={<LogIn className="h-4 w-4" />}
              >
                Sign In to Account
              </Button>
            </form>

            {/* Quick Demonstration Selectors */}
            <div className="mt-6 pt-6 border-t border-navy-100 dark:border-navy-800 text-center">
              <p className="text-xs text-navy-500 dark:text-navy-400 mb-2 font-medium">
                Demo Quick Fill:
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickFill('teacher')}
                  className="px-2.5 py-1 text-xs rounded-md bg-navy-100 dark:bg-navy-800 text-navy-700 dark:text-navy-300 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                >
                  Teacher
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('student')}
                  className="px-2.5 py-1 text-xs rounded-md bg-navy-100 dark:bg-navy-800 text-navy-700 dark:text-navy-300 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('admin')}
                  className="px-2.5 py-1 text-xs rounded-md bg-navy-100 dark:bg-navy-800 text-navy-700 dark:text-navy-300 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                >
                  Admin
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-navy-600 dark:text-navy-400">
          Don't have an account yet?{' '}
          <Link
            to="/register"
            className="font-medium text-brand-600 dark:text-brand-400 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
