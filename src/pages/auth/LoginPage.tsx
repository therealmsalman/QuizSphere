import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, LogIn, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { BrandMark } from '../../components/common/BrandMark';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { signIn, error, isLoading, clearError } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();

    if (!email.trim() || !password) {
      return;
    }

    const result = await signIn(email.trim(), password);
    if (result.success) {
      navigate('/', { replace: true });
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2.5">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="icon-3d-orb h-11 w-11 rounded-2xl border border-navy-200/90 bg-gradient-to-b from-white to-navy-50 p-1 flex items-center justify-center group-hover:-translate-y-0.5 transition-transform dark:border-navy-700 dark:from-navy-800 dark:to-navy-900">
              <BrandMark className="h-full w-full rounded-xl" />
            </div>
            <span className="text-2xl font-extrabold tracking-[-0.03em] text-navy-950 dark:text-white">
              Quiz<span className="text-brand-600 dark:text-brand-400">Sphere</span>
            </span>
          </Link>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-navy-950 dark:text-white pt-1">
            Welcome back
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            Sign in to access your quizzes, classes, and assessment sessions
          </p>
        </div>

        <div className="p-1.5 rounded-3xl bg-gradient-to-b from-navy-100/80 to-navy-200/40 dark:from-navy-800/70 dark:to-navy-950 border border-navy-200/80 dark:border-navy-800 shadow-3d-md">
          <Card className="rounded-[1.25rem] border-navy-200/60">
            <CardContent className="p-6 sm:p-7">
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

                <div className="flex items-center justify-between text-xs pt-0.5">
                  <label className="flex items-center gap-2 cursor-pointer text-navy-600 dark:text-navy-300 font-medium">
                    <input
                      type="checkbox"
                      defaultChecked
                      className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                    />
                    <span>Remember this device</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full mt-2"
                  isLoading={isLoading}
                  rightIcon={<LogIn className="h-4 w-4" />}
                >
                  Sign In to Account
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <p className="text-center text-sm text-navy-600 dark:text-navy-400">
          Don&apos;t have an account yet?{' '}
          <Link
            to="/register"
            className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
