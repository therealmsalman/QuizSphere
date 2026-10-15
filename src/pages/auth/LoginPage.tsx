import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, LogIn, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { BrandMark } from '../../components/common/BrandMark';
import { supabase } from '../../lib/supabase';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { signIn, error, isLoading, clearError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const fromLocation = (location.state as { from?: { pathname: string } })?.from?.pathname;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();

    if (!email.trim() || !password) {
      return;
    }

    const result = await signIn(email.trim(), password);
    if (result.success) {
      // Determine destination based on user profile role
      if (fromLocation && fromLocation !== '/login' && fromLocation !== '/register') {
        navigate(fromLocation, { replace: true });
        return;
      }

      // Look up current profile to route to the appropriate dashboard
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();

          if (profile?.role === 'admin') {
            navigate('/admin', { replace: true });
          } else if (profile?.role === 'teacher') {
            navigate('/dashboard', { replace: true });
          } else {
            navigate('/join', { replace: true });
          }
          return;
        }
      } catch {
        // Fallback default
      }
      navigate('/dashboard', { replace: true });
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-navy-50/50 dark:bg-navy-950/60">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="h-10 w-10 rounded-xl border border-navy-200 bg-white p-0.5 flex items-center justify-center shadow-sm dark:border-navy-700">
              <BrandMark className="h-full w-full rounded-lg" />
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

        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>{error}</div>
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
