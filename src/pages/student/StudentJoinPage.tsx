import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  GraduationCap,
  ArrowRight,
  User,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardContent } from '../../components/common/Card';
import { sessionService } from '../../services/sessionService';
import { useAuth } from '../../context/AuthContext';
import { StudentAssessmentHistoryItem } from '../../types';
import { Badge } from '../../components/common/Badge';

export const StudentJoinPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [roomCode, setRoomCode] = useState(searchParams.get('code') || '');
  const [studentName, setStudentName] = useState(
    profile?.full_name || ''
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [studentAttempts, setStudentAttempts] = useState<StudentAssessmentHistoryItem[]>([]);
  const [isLoadingAttempts, setIsLoadingAttempts] = useState(false);
  const [attemptsError, setAttemptsError] = useState('');

  useEffect(() => {
    const codeFromUrl = searchParams.get('code');
    if (codeFromUrl) {
      setRoomCode(codeFromUrl.toUpperCase());
    }
    if (profile?.full_name) {
      setStudentName(profile.full_name);
    }
  }, [searchParams, profile]);

  useEffect(() => {
    if (!profile?.id) {
      setStudentAttempts([]);
      return;
    }
    const fetchAttempts = async () => {
      setIsLoadingAttempts(true);
      setAttemptsError('');
      try {
        setStudentAttempts(await sessionService.getStudentAssessmentHistory());
      } catch (error) {
        setStudentAttempts([]);
        setAttemptsError(error instanceof Error ? error.message : 'Unable to load assessment history.');
      } finally {
        setIsLoadingAttempts(false);
      }
    };
    fetchAttempts();
  }, [profile?.id]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setErrorMessage('');

    const formattedCode = roomCode.trim().toUpperCase();
    if (!formattedCode) {
      setErrorMessage('Please enter an active classroom room PIN.');
      return;
    }

    if (!studentName.trim()) {
      setErrorMessage('Please provide your name to enter the assessment.');
      return;
    }

    setIsLoading(true);

    try {
      const joinData = await sessionService.joinLiveSession(formattedCode, studentName.trim());
      navigate('/exam', { state: joinData });
    } catch (err) {
      setErrorMessage((err as Error).message || 'Unable to join assessment session. Please verify PIN.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-14">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2.5">
          <div className="inline-flex h-14 w-14 rounded-2xl btn-3d-primary text-white items-center justify-center border border-brand-400/50">
            <GraduationCap className="h-7 w-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-navy-950 dark:text-white pt-1">
            Join Assessment Arena
          </h1>
          <p className="text-sm text-navy-600 dark:text-navy-400">
            Enter the room PIN code provided by your instructor to begin.
          </p>
        </div>

        <div className="p-1.5 rounded-3xl bg-gradient-to-b from-navy-100/80 to-navy-200/40 dark:from-navy-800/70 dark:to-navy-950 border border-navy-200/80 dark:border-navy-800 shadow-3d-md">
          <Card className="rounded-[1.25rem]">
            <CardContent className="p-6 space-y-5">
              <form onSubmit={handleJoin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-navy-700 dark:text-navy-300 mb-1.5">
                    Room PIN Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={roomCode}
                    onChange={(e) => {
                      setRoomCode(e.target.value.toUpperCase());
                      setErrorMessage('');
                    }}
                    placeholder="e.g. BIO101"
                    className="input-3d w-full text-center font-mono font-extrabold tracking-[0.2em] text-2xl py-3.5 rounded-2xl border border-navy-200/90 dark:border-navy-700 bg-navy-50/50 dark:bg-navy-950 text-navy-950 dark:text-white focus:border-brand-500 focus:bg-white dark:focus:bg-navy-900 focus:outline-none focus:ring-4 focus:ring-brand-500/20 placeholder:text-navy-300 dark:placeholder:text-navy-600 uppercase transition-all"
                  />
                </div>

                <Input
                  label="Student Full Name"
                  required
                  value={studentName}
                  onChange={(e) => {
                    setStudentName(e.target.value);
                    setErrorMessage('');
                  }}
                  placeholder="First & Last Name"
                  leftIcon={<User className="h-4 w-4" />}
                />

                {errorMessage && (
                  <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  isLoading={isLoading}
                  rightIcon={!isLoading ? <ArrowRight className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
                >
                  {isLoading ? 'Verifying Classroom PIN...' : 'Enter Assessment'}
                </Button>
              </form>

              <div className="pt-5 border-t border-navy-100 dark:border-navy-800 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-navy-500 dark:text-navy-400">
                  Assessment History
                </h3>
                {isLoadingAttempts ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-4 w-4 animate-spin text-navy-400" />
                  </div>
                ) : !profile ? (
                  <p className="rounded-xl bg-navy-50/80 border border-navy-200/60 p-3.5 text-center text-xs text-navy-500 dark:border-navy-800 dark:bg-navy-950/60 dark:text-navy-400">
                    Sign in with a student account to keep your assessment history linked to you. Guest attempts are not tied to a permanent account.
                  </p>
                ) : attemptsError ? (
                  <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-center text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
                    <p>Assessment history could not be loaded: {attemptsError}</p>
                    <Button variant="outline" size="sm" onClick={() => void sessionService.getStudentAssessmentHistory().then(setStudentAttempts).catch((error: unknown) => setAttemptsError(error instanceof Error ? error.message : 'Unable to load assessment history.'))}>
                      Retry
                    </Button>
                  </div>
                ) : studentAttempts.length === 0 ? (
                  <div className="text-center py-4">
                    <p className="text-sm text-navy-500 dark:text-navy-400">
                      No examination attempts yet.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {studentAttempts.map((att) => (
                      <div
                        key={att.attempt_id}
                        className="space-y-2 rounded-xl border border-navy-200/80 bg-gradient-to-b from-white to-navy-50/50 p-3.5 text-xs shadow-sm dark:border-navy-800 dark:from-navy-900 dark:to-navy-950/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-navy-900 dark:text-white">{att.quiz_title}</p>
                            <p className="mt-0.5 text-[10px] text-navy-500">
                              {new Date(att.submitted_at || att.started_at).toLocaleString()}
                              {att.room_code ? ` · Room ${att.room_code}` : ''}
                              {att.attempt_number > 1 ? ` · Attempt ${att.attempt_number}` : ''}
                            </p>
                          </div>
                          <Badge variant={att.status === 'submitted' || att.status === 'graded' ? 'success' : att.status === 'in_progress' ? 'warning' : 'outline'}>
                            {att.status.replace('_', ' ')}
                          </Badge>
                        </div>
                        {att.result_released ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-navy-200/70 pt-2 dark:border-navy-800">
                            <span className="font-bold text-navy-800 dark:text-navy-200">
                              {att.total_score} / {att.max_possible_score} points · {att.percentage}%
                            </span>
                            <span className="text-navy-500">
                              {att.correct_count} correct · {att.incorrect_count} incorrect · {att.passed ? 'Passed' : 'Not passed'}
                            </span>
                          </div>
                        ) : (
                          <p className="border-t border-navy-200/70 pt-2 text-navy-500 dark:border-navy-800">
                            {att.status === 'in_progress' ? 'Assessment in progress' : 'Score and review not released yet'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
