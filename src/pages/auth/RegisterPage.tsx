import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  User,
  GraduationCap,
  School,
  Shield,
  UserPlus,
  KeyRound,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { BrandMark } from '../../components/common/BrandMark';
import { Card, CardContent } from '../../components/common/Card';
import { adminService } from '../../services/adminService';

export const RegisterPage: React.FC = () => {
  // Role Selection State
  const [role, setRole] = useState<'student' | 'teacher' | 'admin'>('student');

  // Common Form Fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);

  // Teacher / Student Specific Fields
  const [institution, setInstitution] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');

  // Administrator Provisioning Fields
  const [adminAuthType, setAdminAuthType] = useState<'setup_key' | 'invitation_token'>('setup_key');
  const [setupKey, setSetupKey] = useState('');
  const [invitationToken, setInvitationToken] = useState('');
  const [isFirstAdminAvailable, setIsFirstAdminAvailable] = useState<boolean | null>(null);

  // Form Validation & Feedback
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const { signUp, error: authError, isLoading, clearError } = useAuth();
  const navigate = useNavigate();

  // Check if first-time admin setup is currently available
  useEffect(() => {
    adminService
      .isFirstAdminSetupAvailable()
      .then((available) => {
        setIsFirstAdminAvailable(available);
        if (!available) {
          setAdminAuthType('invitation_token');
        }
      })
      .catch(() => {
        setIsFirstAdminAvailable(false);
      });
  }, []);

  const validatePassword = (pwd: string): string | null => {
    if (pwd.length < 8) {
      return 'Password must be at least 8 characters in length.';
    }
    if (!/[A-Za-z]/.test(pwd) || !/[0-9]/.test(pwd)) {
      return 'Password must contain both letters and numbers.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationError(null);

    // 1. Validation Checks
    if (!fullName.trim()) {
      setValidationError('Full name is required.');
      return;
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setValidationError('Please enter a valid email address.');
      return;
    }

    const pwdErr = validatePassword(password);
    if (pwdErr) {
      setValidationError(pwdErr);
      return;
    }

    if (password !== confirmPassword) {
      setValidationError('Passwords do not match.');
      return;
    }

    if (!agreeTerms) {
      setValidationError('You must accept the QuizSphere terms of service to create an account.');
      return;
    }

    // Administrator Token Validation
    if (role === 'admin') {
      if (adminAuthType === 'setup_key' && !setupKey.trim()) {
        setValidationError(
          'A master setup key is required to provision the initial administrator account.'
        );
        return;
      }
      if (adminAuthType === 'invitation_token' && !invitationToken.trim()) {
        setValidationError(
          'An authorized administrator invitation token is required to register.'
        );
        return;
      }
    }

    // 2. Submit to Supabase
    const result = await signUp({
      fullName: fullName.trim(),
      email: email.trim(),
      password,
      role,
      institution: institution.trim() || undefined,
      studentIdNumber: studentIdNumber.trim() || undefined,
      setupKey: role === 'admin' && adminAuthType === 'setup_key' ? setupKey.trim() : undefined,
      invitationToken:
        role === 'admin' && adminAuthType === 'invitation_token' ? invitationToken.trim() : undefined,
    });

    if (result.success) {
      setSuccessNotice('Account created successfully! Redirecting...');
      setTimeout(() => {
        if (role === 'admin') {
          navigate('/admin');
        } else if (role === 'teacher') {
          navigate('/dashboard');
        } else {
          navigate('/join');
        }
      }, 1000);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12 bg-navy-50/50 dark:bg-navy-950/60">
      <div className="w-full max-w-xl space-y-6">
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
            Create your QuizSphere account
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            Select your account type to proceed with registration
          </p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Error & Success Feedback */}
              {(validationError || authError) && (
                <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div>{validationError || authError}</div>
                </div>
              )}

              {successNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <div>{successNotice}</div>
                </div>
              )}

              {/* 3 Account Types Selection */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-400 mb-2">
                  Account Type
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {/* Student Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setRole('student');
                      setValidationError(null);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                      role === 'student'
                        ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 ring-2 ring-brand-500/20 shadow-sm font-semibold'
                        : 'border-navy-200 dark:border-navy-700 hover:bg-navy-50 dark:hover:bg-navy-800 text-navy-700 dark:text-navy-300 font-medium'
                    }`}
                  >
                    <GraduationCap className="h-5 w-5 mb-1 text-brand-600 dark:text-brand-400" />
                    <span className="text-sm">Student</span>
                    <span className="text-[10px] text-navy-400 mt-0.5">Take exams</span>
                  </button>

                  {/* Teacher Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setRole('teacher');
                      setValidationError(null);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                      role === 'teacher'
                        ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 ring-2 ring-brand-500/20 shadow-sm font-semibold'
                        : 'border-navy-200 dark:border-navy-700 hover:bg-navy-50 dark:hover:bg-navy-800 text-navy-700 dark:text-navy-300 font-medium'
                    }`}
                  >
                    <School className="h-5 w-5 mb-1 text-teal-600 dark:text-teal-400" />
                    <span className="text-sm">Teacher</span>
                    <span className="text-[10px] text-navy-400 mt-0.5">Author & Grade</span>
                  </button>

                  {/* Administrator Option */}
                  <button
                    type="button"
                    onClick={() => {
                      setRole('admin');
                      setValidationError(null);
                    }}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                      role === 'admin'
                        ? 'border-purple-500 bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 ring-2 ring-purple-500/20 shadow-sm font-semibold'
                        : 'border-navy-200 dark:border-navy-700 hover:bg-navy-50 dark:hover:bg-navy-800 text-navy-700 dark:text-navy-300 font-medium'
                    }`}
                  >
                    <Shield className="h-5 w-5 mb-1 text-purple-600 dark:text-purple-400" />
                    <span className="text-sm">Administrator</span>
                    <span className="text-[10px] text-navy-400 mt-0.5">Secured Setup</span>
                  </button>
                </div>
              </div>

              {/* Administrator Security Notice */}
              {role === 'admin' && (
                <div className="p-4 rounded-xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-900 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-purple-900 dark:text-purple-200">
                    <Shield className="h-4 w-4 text-purple-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Privileged Role Protection:</span> Anyone can select
                      Administrator, but administrator privileges can only be activated with a valid server
                      verification token.
                    </div>
                  </div>

                  {/* Switch between Initial Setup Key and Invitation Token */}
                  <div className="flex gap-2 pt-1 border-t border-purple-200/60 dark:border-purple-800/60">
                    {isFirstAdminAvailable !== false && (
                      <button
                        type="button"
                        onClick={() => setAdminAuthType('setup_key')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          adminAuthType === 'setup_key'
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'bg-white dark:bg-navy-900 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                        }`}
                      >
                        First-Time Setup Key
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAdminAuthType('invitation_token')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                        adminAuthType === 'invitation_token'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'bg-white dark:bg-navy-900 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                      }`}
                    >
                      Admin Invitation Token
                    </button>
                  </div>

                  {adminAuthType === 'setup_key' ? (
                    <Input
                      label="Initial Setup Master Key"
                      type="password"
                      required
                      value={setupKey}
                      onChange={(e) => setSetupKey(e.target.value)}
                      leftIcon={<KeyRound className="h-4 w-4" />}
                      placeholder="Enter server bootstrap key"
                      helperText="One-time secret used to initialize the first administrator. Permanently locked once used."
                    />
                  ) : (
                    <Input
                      label="Administrator Invitation Token"
                      type="text"
                      required
                      value={invitationToken}
                      onChange={(e) => setInvitationToken(e.target.value)}
                      leftIcon={<KeyRound className="h-4 w-4" />}
                      placeholder="e.g. QS-ADM-ABC123XYZ..."
                      helperText="Issued by an existing administrator to your registered email address."
                    />
                  )}
                </div>
              )}

              {/* Common Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  leftIcon={<User className="h-4 w-4" />}
                  placeholder={role === 'teacher' ? 'Dr. Jane Doe' : 'Jane Doe'}
                />

                <Input
                  label="Email Address"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftIcon={<Mail className="h-4 w-4" />}
                  placeholder="jane@university.edu"
                />
              </div>

              {/* Role-Specific Fields */}
              {role === 'student' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Student ID (Optional)"
                    type="text"
                    value={studentIdNumber}
                    onChange={(e) => setStudentIdNumber(e.target.value)}
                    leftIcon={<GraduationCap className="h-4 w-4" />}
                    placeholder="e.g. STU-2026-904"
                  />
                  <Input
                    label="School / Institution (Optional)"
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    leftIcon={<School className="h-4 w-4" />}
                    placeholder="e.g. Apex High School"
                  />
                </div>
              )}

              {role === 'teacher' && (
                <Input
                  label="School or Organization (Optional)"
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  leftIcon={<School className="h-4 w-4" />}
                  placeholder="e.g. Apex Academy Department of Biology"
                />
              )}

              {/* Password Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  leftIcon={<Lock className="h-4 w-4" />}
                  placeholder="At least 8 characters"
                  helperText="Min. 8 characters with letters & numbers"
                />

                <Input
                  label="Confirm Password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  leftIcon={<Lock className="h-4 w-4" />}
                  placeholder="Re-enter password"
                />
              </div>

              {/* Terms of Service Acceptance */}
              <div className="flex items-start gap-2.5 pt-1">
                <input
                  id="agree-terms"
                  type="checkbox"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <label
                  htmlFor="agree-terms"
                  className="text-xs text-navy-600 dark:text-navy-300 leading-normal"
                >
                  I agree to the QuizSphere{' '}
                  <span className="text-brand-600 dark:text-brand-400 font-semibold cursor-pointer hover:underline">
                    Terms of Service
                  </span>{' '}
                  and acknowledge that all assessment responses are evaluated under academic integrity policies.
                </label>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                isLoading={isLoading}
                rightIcon={<UserPlus className="h-4 w-4" />}
              >
                {role === 'admin'
                  ? 'Verify Token & Create Admin Account'
                  : `Complete ${role === 'teacher' ? 'Teacher' : 'Student'} Registration`}
              </Button>
            </form>

            <div className="mt-6 text-center text-xs text-navy-500 dark:text-navy-400">
              Already have a QuizSphere account?{' '}
              <Link
                to="/login"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Sign in here
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
