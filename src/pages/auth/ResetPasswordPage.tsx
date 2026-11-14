import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { BrandMark } from '../../components/common/BrandMark';

export const ResetPasswordPage: React.FC = () => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { updatePassword, error, clearError } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    clearError();

    if (newPassword.length < 8) {
      setFormError('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    const result = await updatePassword(newPassword);
    setIsLoading(false);

    if (result.success) {
      setIsSuccess(true);
      setTimeout(() => navigate('/dashboard'), 2000);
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
            Set New Password
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            Create a secure new password for your account
          </p>
        </div>

        <div className="p-1.5 rounded-3xl bg-gradient-to-b from-navy-200/50 via-navy-100/30 to-navy-200/50 dark:from-navy-800/80 dark:via-navy-900/50 dark:to-navy-950 shadow-3d-md">
          <Card className="rounded-[20px]">
            <CardContent className="pt-6">
              {isSuccess ? (
                <div className="text-center space-y-4 py-4">
                  <div className="h-12 w-12 rounded-2xl icon-3d-orb text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h3 className="text-base font-bold text-navy-900 dark:text-white">
                    Password Updated Successfully
                  </h3>
                  <p className="text-xs text-navy-600 dark:text-navy-400">
                    Your credentials have been securely updated. Redirecting you to your dashboard...
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {(formError || error) && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                      {formError || error}
                    </div>
                  )}

                  <Input
                    label="New Password"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    leftIcon={<Lock className="h-4 w-4" />}
                    placeholder="Minimum 8 characters"
                  />

                  <Input
                    label="Confirm New Password"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    leftIcon={<Lock className="h-4 w-4" />}
                    placeholder="Re-enter password"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    isLoading={isLoading}
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Save New Password
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
