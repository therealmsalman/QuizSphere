import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowLeft, Send, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { BrandMark } from '../../components/common/BrandMark';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { resetPassword, error, clearError } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    clearError();
    setIsLoading(true);
    const result = await resetPassword(email.trim());
    setIsLoading(false);

    if (result.success) {
      setIsSubmitted(true);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2.5">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="h-11 w-11 rounded-2xl border border-navy-200/80 dark:border-navy-700/80 bg-gradient-to-b from-white to-navy-50 dark:from-navy-800 dark:to-navy-900 p-1 flex items-center justify-center shadow-3d-sm transition-transform duration-300 group-hover:scale-105">
              <BrandMark className="h-full w-full rounded-xl" />
            </div>
            <span className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white">
              Quiz<span className="text-brand-600 dark:text-brand-400">Sphere</span>
            </span>
          </Link>
          <h2 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white pt-1">
            Reset Password
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            Enter your email to receive secure recovery instructions
          </p>
        </div>

        <div className="p-1.5 rounded-3xl bg-gradient-to-b from-navy-200/50 via-navy-100/30 to-navy-200/50 dark:from-navy-800/80 dark:via-navy-900/50 dark:to-navy-950 shadow-3d-md">
          <Card className="rounded-[20px]">
            <CardContent className="pt-6">
              {isSubmitted ? (
                <div className="text-center space-y-4 py-4">
                  <div className="h-12 w-12 rounded-2xl icon-3d-orb text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-navy-900 dark:text-white">
                    Recovery Link Dispatched
                  </h3>
                  <p className="text-xs text-navy-600 dark:text-navy-400">
                    If an account exists for <strong className="text-navy-900 dark:text-white">{email}</strong>,
                    you will receive an email containing a link to reset your credentials.
                  </p>
                  <div className="pt-2">
                    <Link to="/login">
                      <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                        Return to Sign In
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {error && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}

                  <Input
                    label="Registered Email Address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    leftIcon={<Mail className="h-4 w-4" />}
                    placeholder="teacher@institution.edu"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    isLoading={isLoading}
                    rightIcon={<Send className="h-4 w-4" />}
                  >
                    Send Recovery Link
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        <p className="text-center text-sm text-navy-600 dark:text-navy-400">
          Remember your credentials?{' '}
          <Link
            to="/login"
            className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            Back to Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
