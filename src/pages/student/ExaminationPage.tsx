import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import {
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Save,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Lock,
  Hourglass,
  RefreshCw,
  Award,
  ShieldCheck,
  ShieldAlert,
  Maximize2,
  PhoneIncoming,
  ListOrdered,
  X,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card, CardContent } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Question, LiveSession, Participant, Attempt, Result, ReleasedAttemptReview } from '../../types';
import { sessionService, JoinSessionResponse, StudentAnswerPayload } from '../../services/sessionService';
import {
  attachExamLockdownGuards,
  isFullscreenActive,
  LockdownReason,
  requestExamFullscreen,
} from '../../lib/examLockdown';

const MAX_LOCKDOWN_VIOLATIONS = 3;
type AutoSubmitReason = 'time_expired' | 'session_ended' | 'lockdown_violations';

export const ExaminationPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Location state from StudentJoinPage joinLiveSession
  const joinState = location.state as JoinSessionResponse | undefined;

  if (!joinState) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-navy-50/50 dark:bg-navy-950/60">
        <div className="max-w-md w-full text-center space-y-4 p-8 rounded-2xl bg-white dark:bg-navy-900 border border-navy-200 dark:border-navy-800 shadow-xl">
          <div className="h-12 w-12 rounded-2xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
            <Hourglass className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-navy-900 dark:text-white">
            No Active Assessment Joined
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            You have not joined an active examination session. Please enter the room code provided by your instructor to begin.
          </p>
          <div className="pt-2">
            <Link to="/join">
              <Button variant="primary" size="md" className="w-full">
                Enter Room Code
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [session, setSession] = useState<LiveSession>(joinState.session);
  const [participant, setParticipant] = useState<Participant>(joinState.participant);
  const [attempt, setAttempt] = useState<Attempt>(joinState.attempt);
  const [questions] = useState<Question[]>(joinState.questions || []);
  const questionPositionKey = `quizsphere-question-position-${joinState.attempt.id}`;
  const [currentIndex, setCurrentIndex] = useState(() => {
    const savedIndex = Number(sessionStorage.getItem(questionPositionKey));
    return Number.isInteger(savedIndex) && savedIndex >= 0 && savedIndex < joinState.questions.length
      ? savedIndex
      : 0;
  });
  const [hasStartedExam, setHasStartedExam] = useState(joinState.hasStarted);
  const [acknowledgmentChecked, setAcknowledgmentChecked] = useState(false);
  const [isStartingExam, setIsStartingExam] = useState(false);
  const [startExamError, setStartExamError] = useState<string | null>(null);

  // Answers State: questionId -> value (option ID, array of IDs, or text string)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string | string[]>>(() => {
    // 1. First preference: savedAnswers from server reconnection
    if (joinState?.savedAnswers) {
      const restored: Record<string, string | string[]> = {};
      Object.entries(joinState.savedAnswers).forEach(([qId, ans]) => {
        if (ans.selected_option_ids && ans.selected_option_ids.length > 0) {
          restored[qId] = ans.selected_option_ids.length === 1 ? ans.selected_option_ids[0]! : ans.selected_option_ids;
        } else if (ans.text_response) {
          restored[qId] = ans.text_response;
        }
      });
      return restored;
    }

    // 2. Second preference: localStorage cache
    const cached = localStorage.getItem(`quizsphere-answers-${session.room_code}`);
    return cached ? JSON.parse(cached) : {};
  });

  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>(() => {
    const cached = localStorage.getItem(`quizsphere-flagged-${session.room_code}`);
    return cached ? JSON.parse(cached) : {};
  });

  // Timer State (authoritative wall-clock deadline + timed/untimed flag)
  const initialHasTimeLimit =
    typeof joinState.assessment.hasTimeLimit === 'boolean'
      ? joinState.assessment.hasTimeLimit
      : (joinState.assessment.timeLimitMinutes || 0) > 0 || Boolean(joinState.session.expires_at);
  const [hasTimeLimit, setHasTimeLimit] = useState<boolean>(initialHasTimeLimit);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number>(joinState.remainingSeconds);

  const [autosaveIndicator, setAutosaveIndicator] = useState<'saved' | 'saving' | 'error'>('saved');
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isLeaveExamModalOpen, setIsLeaveExamModalOpen] = useState(false);
  const [isQuestionDrawerOpen, setIsQuestionDrawerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<Result | null>(null);
  const [releasedReview, setReleasedReview] = useState<ReleasedAttemptReview | null>(null);
  const [autoSubmitReason, setAutoSubmitReason] = useState<AutoSubmitReason | null>(null);
  const [autoSubmitError, setAutoSubmitError] = useState<string | null>(null);

  // Exam Lockdown & Scroll State
  const examContainerRef = useRef<HTMLDivElement>(null);
  const examScrollRef = useRef<HTMLDivElement>(null);
  const [isLockdownFullscreen, setIsLockdownFullscreen] = useState<boolean>(() => isFullscreenActive());
  const [isWakeLockActive, setIsWakeLockActive] = useState<boolean>(false);
  const [lockdownViolations, setLockdownViolations] = useState<number>(0);
  const [lockdownShieldReason, setLockdownShieldReason] = useState<LockdownReason | null>(null);

  useEffect(() => {
    sessionStorage.setItem(questionPositionKey, String(currentIndex));
    if (examScrollRef.current) {
      examScrollRef.current.scrollTop = 0;
    }
  }, [currentIndex, questionPositionKey]);

  useEffect(() => {
    if (!isQuestionDrawerOpen) return;
    const handleDrawerKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsQuestionDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleDrawerKeyDown);
    return () => window.removeEventListener('keydown', handleDrawerKeyDown);
  }, [isQuestionDrawerOpen]);

  const autosaveDebounceRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const queuedAnswerPayloadsRef = useRef<Map<string, StudentAnswerPayload>>(new Map());
  const activeAnswerWritesRef = useRef<Map<string, Promise<void>>>(new Map());
  const deadlineAtMsRef = useRef<number | null>(
    joinState.hasStarted && initialHasTimeLimit
      ? Date.now() + Math.max(0, joinState.remainingSeconds) * 1000
      : null
  );
  const isAutoSubmittingRef = useRef<boolean>(false);
  const hasSubmittedRef = useRef<boolean>(false);

  // Android browser/hardware back emits popstate. Keep a guard entry on the
  // history stack so a back press opens our in-app confirmation instead of
  // immediately leaving the exam. Native confirm dialogs are unreliable in
  // some Android browsers and installed PWAs.
  useEffect(() => {
    if (!hasStartedExam || attempt.status !== 'in_progress' || submissionResult) return;

    const examUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const addGuardEntry = () => window.history.pushState({ quizsphereExamGuard: true }, '', examUrl);
    addGuardEntry();

    const guardExamBackNavigation = (event: PopStateEvent) => {
      // React Router also listens for popstate; stop it from committing the
      // browser's back navigation before the student confirms leaving.
      event.stopImmediatePropagation();
      addGuardEntry();
      setIsLeaveExamModalOpen(true);
    };

    window.addEventListener('popstate', guardExamBackNavigation, true);
    return () => window.removeEventListener('popstate', guardExamBackNavigation, true);
  }, [attempt.status, hasStartedExam, submissionResult]);

  const leaveExam = () => {
    setIsLeaveExamModalOpen(false);
    navigate('/join', { replace: true });
  };

  async function persistQueuedAnswer(questionId: string): Promise<void> {
    const activeWrite = activeAnswerWritesRef.current.get(questionId);
    if (activeWrite) {
      await activeWrite;
      if (queuedAnswerPayloadsRef.current.has(questionId)) {
        await persistQueuedAnswer(questionId);
      }
      return;
    }

    const payload = queuedAnswerPayloadsRef.current.get(questionId);
    if (!payload) return;

    const write = sessionService.autosaveAnswer(attempt.id, questionId, payload).then(() => {
      if (queuedAnswerPayloadsRef.current.get(questionId) === payload) {
        queuedAnswerPayloadsRef.current.delete(questionId);
      }
      setAutosaveIndicator(queuedAnswerPayloadsRef.current.size > 0 ? 'saving' : 'saved');
    });
    activeAnswerWritesRef.current.set(questionId, write);
    try {
      await write;
    } catch (error) {
      setAutosaveIndicator('error');
      throw error;
    } finally {
      if (activeAnswerWritesRef.current.get(questionId) === write) {
        activeAnswerWritesRef.current.delete(questionId);
      }
    }

    if (queuedAnswerPayloadsRef.current.has(questionId)) {
      await persistQueuedAnswer(questionId);
    }
  }

  async function flushPendingAnswers(): Promise<void> {
    autosaveDebounceRef.current.forEach((timer) => clearTimeout(timer));
    autosaveDebounceRef.current.clear();
    await Promise.all([...queuedAnswerPayloadsRef.current.keys()].map(persistQueuedAnswer));
    await Promise.all(activeAnswerWritesRef.current.values());
  }

  useEffect(() => () => {
    autosaveDebounceRef.current.forEach((timer) => clearTimeout(timer));
    autosaveDebounceRef.current.clear();
  }, []);

  // A post-exam or teacher-triggered release can happen after this student
  // submits. Refresh the result record so the completed screen updates without
  // requiring the student to leave and rejoin.
  useEffect(() => {
    if (!submissionResult || submissionResult.is_released_to_student) return;

    let isCurrent = true;
    const refreshReleasedResult = async () => {
      const refreshed = await sessionService
        .getReleasedResultForParticipant(attempt.id, participant.id)
        .catch(() => null);
      if (isCurrent && refreshed?.is_released_to_student) {
        const review = await sessionService
          .getReleasedAttemptReview(attempt.id, participant.id)
          .catch(() => null);
        if (!isCurrent) return;
        setSubmissionResult(review?.result ?? refreshed);
        if (review) setReleasedReview(review);
      }
    };

    void refreshReleasedResult();
    const interval = setInterval(() => void refreshReleasedResult(), 3000);
    return () => {
      isCurrent = false;
      clearInterval(interval);
    };
  }, [attempt.id, participant.id, submissionResult]);

  const timeLeftRef = useRef<number>(timeLeftSeconds);
  timeLeftRef.current = timeLeftSeconds;

  const handleAutoSubmit = useCallback(
    async (reason: AutoSubmitReason = 'time_expired') => {
      if (isAutoSubmittingRef.current || hasSubmittedRef.current) return;
      isAutoSubmittingRef.current = true;
      setIsSubmitting(true);
      setAutoSubmitReason(reason);
      setAutoSubmitError(null);
      setIsSubmitModalOpen(false);
      setIsQuestionDrawerOpen(false);
      setLockdownShieldReason(null);

      try {
        try {
          await flushPendingAnswers();
        } catch {
          // If the server deadline passed moments before flush completed, still submit immediately.
        }
        const res = await sessionService.submitAttempt(attempt.id);
        hasSubmittedRef.current = true;
        setAttempt((prev) => ({ ...prev, status: 'submitted' }));
        localStorage.removeItem(`quizsphere-answers-${session.room_code}`);
        localStorage.removeItem(`quizsphere-flagged-${session.room_code}`);
        setSubmissionResult(res);
        if (res.is_released_to_student) {
          const review = await sessionService
            .getReleasedAttemptReview(attempt.id, participant.id)
            .catch(() => null);
          if (review) {
            setSubmissionResult(review.result);
            setReleasedReview(review);
          }
        }
      } catch (err) {
        isAutoSubmittingRef.current = false;
        setAutoSubmitError(
          err instanceof Error
            ? err.message
            : 'Automatic submission could not reach the server. Tap Retry Submit below.'
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [attempt.id, participant.id, session.room_code]
  );

  // 1. Polling for waiting room approval, teacher question stepping, pause/end, and tighter deadlines
  useEffect(() => {
    if (submissionResult || session.status === 'completed' || session.status === 'archived') {
      return;
    }

    const pollIntervalMs =
      session.status === 'waiting' || !participant.is_approved || session.mode === 'teacher_paced'
        ? 2000
        : 3500;

    const interval = setInterval(async () => {
      try {
        const freshSession = await sessionService.getSessionById(session.id);
        if (freshSession) {
          setSession(freshSession);
          if (freshSession.mode === 'teacher_paced') {
            setCurrentIndex(freshSession.current_question_index);
          }
          if (freshSession.expires_at && hasTimeLimit) {
            const serverExpiryMs = new Date(freshSession.expires_at).getTime();
            if (Number.isFinite(serverExpiryMs)) {
              deadlineAtMsRef.current =
                deadlineAtMsRef.current === null
                  ? serverExpiryMs
                  : Math.min(deadlineAtMsRef.current, serverExpiryMs);
            }
          }
          if (freshSession.status === 'completed' || freshSession.status === 'archived') {
            void handleAutoSubmit('session_ended');
          }
        }
        if (session.status === 'waiting' || !participant.is_approved) {
          const participants = await sessionService.getSessionParticipants(session.id);
          const currentPart = participants.find((p) => p.id === participant.id);
          if (currentPart) {
            setParticipant(currentPart);
          }
        }
      } catch {
        // ignore background polling blips
      }
    }, pollIntervalMs);

    return () => clearInterval(interval);
  }, [
    session.id,
    session.status,
    session.mode,
    participant.id,
    participant.is_approved,
    submissionResult,
    hasTimeLimit,
    handleAutoSubmit,
  ]);

  // 2. Wall-Clock Synchronized Countdown Timer (accurate across mobile sleep & throttling)
  useEffect(() => {
    if (!hasStartedExam || attempt.status !== 'in_progress' || submissionResult || !hasTimeLimit) {
      return;
    }

    if (session.status === 'paused') {
      deadlineAtMsRef.current = null;
      return;
    }

    if (deadlineAtMsRef.current === null) {
      deadlineAtMsRef.current = Date.now() + Math.max(0, timeLeftRef.current) * 1000;
    }

    const syncCountdown = () => {
      if (deadlineAtMsRef.current === null || hasSubmittedRef.current) return;
      const remaining = Math.max(0, Math.ceil((deadlineAtMsRef.current - Date.now()) / 1000));
      setTimeLeftSeconds(remaining);
      if (remaining <= 0) {
        void handleAutoSubmit('time_expired');
      }
    };

    syncCountdown();
    const timer = setInterval(syncCountdown, 250);
    const handleWakeSync = () => syncCountdown();
    document.addEventListener('visibilitychange', handleWakeSync);
    window.addEventListener('focus', handleWakeSync);
    window.addEventListener('pageshow', handleWakeSync);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleWakeSync);
      window.removeEventListener('focus', handleWakeSync);
      window.removeEventListener('pageshow', handleWakeSync);
    };
  }, [
    attempt.status,
    hasStartedExam,
    submissionResult,
    hasTimeLimit,
    session.status,
    handleAutoSubmit,
  ]);

  // 3. Mobile & Browser Exam Lockdown Guards (Fullscreen, Wake Lock, Clipboard, Focus/Drawer Shield)
  useEffect(() => {
    if (!hasStartedExam || attempt.status !== 'in_progress' || submissionResult) {
      return;
    }

    return attachExamLockdownGuards({
      targetElement: examContainerRef.current,
      skipHistoryTrap: true,
      startupGraceMs: 900,
      onFullscreenChange: setIsLockdownFullscreen,
      onWakeLockChange: setIsWakeLockActive,
      onInterruption: (reason) => {
        if (hasSubmittedRef.current || isAutoSubmittingRef.current) return;
        setLockdownShieldReason(reason);
        setLockdownViolations((prev) => {
          const next = prev + 1;
          if (next >= MAX_LOCKDOWN_VIOLATIONS) {
            void handleAutoSubmit('lockdown_violations');
          }
          return next;
        });
      },
    });
  }, [hasStartedExam, attempt.status, submissionResult, handleAutoSubmit]);

  // 3. Trigger Autosave on Answer Change
  const triggerAutosave = useCallback(
    (questionId: string, answerVal: string | string[], isFlagged = false) => {
      setAutosaveIndicator('saving');

      // Local storage backup for refresh resilience
      localStorage.setItem(
        `quizsphere-answers-${session.room_code}`,
        JSON.stringify({ ...selectedAnswers, [questionId]: answerVal })
      );
      localStorage.setItem(
        `quizsphere-flagged-${session.room_code}`,
        JSON.stringify({ ...flaggedQuestions, [questionId]: isFlagged })
      );

      const question = questions.find((item) => item.id === questionId);
      if (!question) return;

      const isChoiceQuestion = [
        'single_choice',
        'multiple_select',
        'true_false',
        'image_based',
        'clinical_case',
      ].includes(question.type);
      const textValue = typeof answerVal === 'string' ? answerVal : undefined;
      const parsedNumber = question.type === 'numeric' && textValue?.trim()
        ? Number(textValue.trim())
        : undefined;
      const payload: StudentAnswerPayload = {
        selected_option_ids: isChoiceQuestion
          ? Array.isArray(answerVal) ? answerVal : textValue ? [textValue] : []
          : [],
        text_response: ['short_answer', 'fill_in_the_blank'].includes(question.type)
          ? textValue
          : undefined,
        numeric_response: parsedNumber !== undefined && Number.isFinite(parsedNumber)
          ? parsedNumber
          : undefined,
        is_flagged_for_review: isFlagged,
      };
      queuedAnswerPayloadsRef.current.set(questionId, payload);

      const existingTimer = autosaveDebounceRef.current.get(questionId);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        autosaveDebounceRef.current.delete(questionId);
        void persistQueuedAnswer(questionId).catch((err: unknown) => {
          console.warn('[ExamArena] Autosave failed; the answer remains queued for retry:', err);
        });
      }, 800);
      autosaveDebounceRef.current.set(questionId, timer);
    },
    [attempt.id, session.room_code, selectedAnswers, flaggedQuestions, questions]
  );

  const handleSelectOption = (questionId: string, optionId: string, isMultiple = false) => {
    let nextVal: string | string[];

    if (!isMultiple) {
      nextVal = optionId;
      setSelectedAnswers((prev) => ({ ...prev, [questionId]: nextVal }));
    } else {
      const current = Array.isArray(selectedAnswers[questionId])
        ? (selectedAnswers[questionId] as string[])
        : [];
      nextVal = current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId];
      setSelectedAnswers((prev) => ({ ...prev, [questionId]: nextVal }));
    }

    triggerAutosave(questionId, nextVal, Boolean(flaggedQuestions[questionId]));
  };

  const handleTextChange = (questionId: string, text: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: text }));
    triggerAutosave(questionId, text, Boolean(flaggedQuestions[questionId]));
  };

  const toggleFlag = (questionId: string) => {
    const nextFlag = !flaggedQuestions[questionId];
    setFlaggedQuestions((prev) => ({ ...prev, [questionId]: nextFlag }));
    triggerAutosave(questionId, selectedAnswers[questionId] || '', nextFlag);
  };

  const handleSubmit = async () => {
    if (hasSubmittedRef.current || isAutoSubmittingRef.current) return;
    setIsSubmitting(true);
    setAutoSubmitError(null);
    try {
      try {
        await flushPendingAnswers();
      } catch {
        // Proceed with submission even if pending flush encountered a cutoff edge.
      }
      const res = await sessionService.submitAttempt(attempt.id);
      hasSubmittedRef.current = true;
      setAttempt((prev) => ({ ...prev, status: 'submitted' }));
      localStorage.removeItem(`quizsphere-answers-${session.room_code}`);
      localStorage.removeItem(`quizsphere-flagged-${session.room_code}`);
      setSubmissionResult(res);
      if (res.is_released_to_student) {
        const review = await sessionService
          .getReleasedAttemptReview(attempt.id, participant.id)
          .catch(() => null);
        if (review) {
          setSubmissionResult(review.result);
          setReleasedReview(review);
        }
      }
      setIsSubmitModalOpen(false);
    } catch (err) {
      alert((err as Error).message || 'Submission failed. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStartExam = async () => {
    if (!acknowledgmentChecked || isStartingExam) return;
    setIsStartingExam(true);
    setStartExamError(null);
    // Request immersive fullscreen immediately on the student's tap (required by mobile browsers)
    void requestExamFullscreen(examContainerRef.current);
    try {
      const startInfo = await sessionService.startStudentAssessment(attempt.id, participant.id, {
        timeLimitMinutes: joinState.assessment.timeLimitMinutes,
        expiresAt: session.expires_at,
      });
      setHasTimeLimit(startInfo.hasTimeLimit);
      deadlineAtMsRef.current = startInfo.hasTimeLimit
        ? Date.now() + startInfo.remainingSeconds * 1000
        : null;
      setTimeLeftSeconds(startInfo.remainingSeconds);
      setHasStartedExam(true);
    } catch (error) {
      setStartExamError(error instanceof Error ? error.message : 'Could not start the assessment.');
    } finally {
      setIsStartingExam(false);
    }
  };

  const currentQ = questions[currentIndex];
  const isTeacherPaced = session.mode === 'teacher_paced';
  const allowPreviousEditing = joinState.assessment.allowPreviousEditing;
  const goToQuestion = (index: number) => {
    const boundedIndex = Math.max(0, Math.min(index, questions.length - 1));
    if (isTeacherPaced || (!allowPreviousEditing && boundedIndex < currentIndex)) return;
    sessionStorage.setItem(questionPositionKey, String(boundedIndex));
    setCurrentIndex(boundedIndex);
    if (examScrollRef.current) {
      examScrollRef.current.scrollTop = 0;
    }
  };
  const answeredCount = Object.keys(selectedAnswers).filter((k) => {
    const val = selectedAnswers[k];
    return Array.isArray(val) ? val.length > 0 : Boolean(val);
  }).length;
  const unansweredCount = questions.length - answeredCount;
  const flaggedCount = Object.values(flaggedQuestions).filter(Boolean).length;

  // 4. WAITING ROOM VIEW: If session is waiting or participant pending approval
  if (session.status === 'waiting' || !participant.is_approved) {
    return (
      <div className="exam-results-print min-h-screen bg-navy-50/50 dark:bg-navy-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full space-y-6">
          <div className="relative mx-auto w-20 h-20 rounded-3xl bg-brand-500/10 dark:bg-brand-500/20 flex items-center justify-center text-brand-600 dark:text-brand-400">
            <span className="animate-ping absolute inline-flex h-16 w-16 rounded-full bg-brand-400 opacity-25" />
            <Hourglass className="h-10 w-10 animate-pulse" />
          </div>

          <div className="space-y-2">
            <Badge variant="teal">VIRTUAL WAITING ROOM</Badge>
            <h1 className="text-2xl font-black tracking-tight text-navy-950 dark:text-white">
              Waiting for Instructor to Begin
            </h1>
            <p className="text-sm text-navy-600 dark:text-navy-400">
              You are signed in as <strong className="text-brand-600 dark:text-brand-400">{participant.student_name}</strong> for Room <span className="font-mono font-bold">{session.room_code}</span>.
            </p>
          </div>

          <Card className="border-brand-200 dark:border-brand-900 bg-white/80 dark:bg-navy-900/80 backdrop-blur">
            <CardContent className="p-5 space-y-3 text-xs text-navy-600 dark:text-navy-300">
              <div className="flex items-center justify-between pb-2 border-b border-navy-100 dark:border-navy-800">
                <span className="text-navy-400 font-semibold uppercase">Assessment Mode</span>
                <span className="font-bold uppercase text-navy-800 dark:text-navy-100">{session.mode.replace('_', ' ')}</span>
              </div>
              <div className="flex items-center justify-between pb-2 border-b border-navy-100 dark:border-navy-800">
                <span className="text-navy-400 font-semibold uppercase">Waiting Room Gate</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {participant.is_approved ? 'Approved by Teacher' : 'Pending Instructor Admission'}
                </span>
              </div>
              <p className="text-[11px] text-navy-400 pt-1">
                Keep this window open. The assessment questions will automatically unlock as soon as your instructor launches the activity.
              </p>
            </CardContent>
          </Card>

          <div className="flex items-center justify-center gap-2 text-xs text-navy-400 font-mono">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-brand-500" />
            <span>Listening for live classroom start signal...</span>
          </div>
        </div>
      </div>
    );
  }

  // 5. POST-EXAM RESULTS CARD: If attempt is submitted
  if (submissionResult) {
    return (
      <div className="min-h-screen bg-navy-50/50 dark:bg-navy-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-lg w-full space-y-6">
          <div className="mx-auto w-20 h-20 rounded-3xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
            <Award className="h-10 w-10 text-emerald-600" />
          </div>

          <div className="space-y-2">
            <Badge variant={autoSubmitReason ? 'warning' : 'success'}>
              {autoSubmitReason ? 'AUTO-SUBMITTED & RECORDED' : 'ASSESSMENT COMPLETED & RECORDED'}
            </Badge>
            <h1 className="text-3xl font-black text-navy-950 dark:text-white">
              Official Attempt Submitted
            </h1>
            <p className="text-sm text-navy-500">
              Student: {participant.student_name} &bull; Room {session.room_code}
            </p>
          </div>

          {autoSubmitReason && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left text-xs leading-relaxed text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 shadow-sm flex items-start gap-3"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div>
                <p className="font-bold text-sm">
                  {autoSubmitReason === 'time_expired'
                    ? 'Time Over — Assessment Automatically Submitted'
                    : autoSubmitReason === 'lockdown_violations'
                    ? 'Lockdown Limit Reached — Assessment Automatically Submitted'
                    : 'Session Ended — Assessment Automatically Submitted'}
                </p>
                <p className="mt-1">
                  {autoSubmitReason === 'time_expired'
                    ? 'Your timer reached 00:00, so all saved responses were automatically submitted and locked on the server.'
                    : autoSubmitReason === 'lockdown_violations'
                    ? 'Multiple exits from Locked Exam Mode were detected, so your saved responses were automatically submitted.'
                    : 'Your instructor ended this assessment room, so your saved responses were automatically submitted.'}
                </p>
              </div>
            </div>
          )}

          <Card className="border-emerald-200 dark:border-emerald-900 bg-white dark:bg-navy-900 shadow-xl">
            <CardContent className="p-6 space-y-5">
              {submissionResult.is_released_to_student ? (
                <div>
                  <div className="text-5xl font-black text-emerald-600 dark:text-emerald-400">
                    {submissionResult.percentage}%
                  </div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-navy-400 mt-1">
                    Official Score: {submissionResult.total_score} / {submissionResult.max_possible_score} Points
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-2 pt-4 border-t border-navy-100 dark:border-navy-800 text-xs">
                    <div>
                      <span className="text-navy-400 block">Correct</span>
                      <strong className="text-emerald-600 text-base">{submissionResult.correct_count}</strong>
                    </div>
                    <div>
                      <span className="text-navy-400 block">Incorrect</span>
                      <strong className="text-red-600 text-base">{submissionResult.incorrect_count}</strong>
                    </div>
                    <div>
                      <span className="text-navy-400 block">Status</span>
                      <strong className={submissionResult.passed ? 'text-emerald-600 text-base' : 'text-amber-600 text-base'}>
                        {submissionResult.passed ? 'PASSED' : 'NOT PASSED'}
                      </strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2 py-4">
                  <RefreshCw className="h-8 w-8 mx-auto animate-spin text-brand-600" />
                  <h3 className="text-base font-bold text-navy-900 dark:text-white">Waiting for your result</h3>
                  <p className="text-xs text-navy-500">
                    Your paper was submitted successfully. We’re preparing your score and question review. This page will update automatically as soon as your result is ready.
                  </p>
                </div>
              )}

              <Link to="/join">
                <Button variant="primary" size="md" className="print-hidden w-full mt-4">
                  Return to Student Portal
                </Button>
              </Link>
            </CardContent>
          </Card>

          {submissionResult.is_released_to_student && (
            <Card className="text-left border-navy-200 dark:border-navy-800 bg-white dark:bg-navy-900 shadow-xl">
              <CardContent className="p-5 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-navy-950 dark:text-white">Question Review</h2>
                  <p className="text-xs text-navy-500 dark:text-navy-400 mt-1">
                    Review every question, your submitted selections, correct answers, and earned marks.
                  </p>
                </div>

                <div className="print-hidden flex flex-col gap-2 rounded-xl bg-navy-50 p-3 dark:bg-navy-950 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-navy-500">To save a PDF, choose <strong>Save as PDF</strong> in your device’s print menu.</p>
                  <Button variant="outline" size="sm" onClick={() => window.print()} leftIcon={<Download className="h-4 w-4" />}>
                    Download paper as PDF
                  </Button>
                </div>

                {!releasedReview ? (
                  <p className="rounded-xl border border-navy-200 dark:border-navy-800 bg-navy-50 dark:bg-navy-950 p-4 text-sm text-navy-600 dark:text-navy-300">
                    Your score is available. Question-by-question review is loading or unavailable right now.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {questions.map((question, index) => {
                      const answer = releasedReview.answers.find((item) => item.question_id === question.id);
                      const isPending = answer?.is_correct === null && !answer?.is_unanswered;
                      const status = answer?.is_unanswered
                        ? 'Unanswered'
                        : isPending
                          ? 'Awaiting review'
                          : answer?.is_correct
                            ? 'Correct'
                            : answer?.is_partial
                              ? 'Partial credit'
                              : 'Incorrect';
                      const responseText = answer?.selected_option_ids.length
                        ? question.options
                            ?.filter((option) => answer.selected_option_ids.includes(option.id))
                            .map((option) => option.option_text)
                            .join(', ') || 'Selected response'
                        : answer?.text_response ??
                          (answer?.numeric_response !== undefined ? String(answer.numeric_response) : null) ??
                          (answer?.matching_pairs && Object.keys(answer.matching_pairs).length > 0
                            ? Object.entries(answer.matching_pairs).map(([left, right]) => `${left} → ${right}`).join(', ')
                            : null);
                      const selectedOptionIds = answer?.selected_option_ids ?? [];
                      const correctOptionLabels = question.options
                        ?.filter((option) => answer?.correct_option_ids.includes(option.id))
                        .map((option) => option.option_text) ?? [];
                      const correctMatchingPairs = Array.isArray(answer?.correct_matching_pairs)
                        ? answer.correct_matching_pairs.map((entry) => {
                            if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return '';
                            const pair = entry as Record<string, unknown>;
                            return `${String(pair.left_id ?? '')} → ${String(pair.right_option_id ?? '')}`;
                          }).filter(Boolean).join(', ')
                        : '';
                      const correctAnswerText = correctOptionLabels.length > 0
                        ? correctOptionLabels.join(', ')
                        : answer?.accepted_text_answers.length
                          ? answer.accepted_text_answers.join(' / ')
                          : answer?.numeric_target !== undefined
                            ? `${answer.numeric_target}${answer.numeric_tolerance ? ` (±${answer.numeric_tolerance})` : ''}`
                            : correctMatchingPairs || null;

                      return (
                        <div key={question.id} className="rounded-xl border border-navy-200 dark:border-navy-800 p-4 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wide text-navy-500">Question {index + 1}</span>
                            <div className="flex items-center gap-2">
                              <Badge variant={answer?.is_correct ? 'success' : answer?.is_partial ? 'warning' : answer?.is_unanswered ? 'outline' : 'danger'}>
                                {status}
                              </Badge>
                              <span className="text-xs font-semibold text-navy-700 dark:text-navy-200">
                                {answer?.score_awarded ?? 0} / {answer?.max_marks ?? question.marks} marks
                              </span>
                            </div>
                          </div>
                          <p className="text-sm font-semibold text-navy-900 dark:text-white">{question.prompt}</p>
                          <p className="text-xs text-navy-600 dark:text-navy-300">
                            <span className="font-semibold">Your answer:</span> {responseText || 'No answer submitted'}
                          </p>
                          {question.options && question.options.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">All answer options</p>
                              {question.options.map((option, optionIndex) => {
                                const isSelected = selectedOptionIds.includes(option.id);
                                const isCorrect = answer?.correct_option_ids.includes(option.id) ?? false;
                                return (
                                  <div key={option.id} className={`flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-xs ${isCorrect ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200' : isSelected ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-200' : 'border-navy-100 text-navy-600 dark:border-navy-800 dark:text-navy-300'}`}>
                                    <span>{String.fromCharCode(65 + optionIndex)}. {option.option_text}</span>
                                    <span className="shrink-0 font-bold">{[isSelected && 'Your selection', isCorrect && 'Correct answer'].filter(Boolean).join(' · ')}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          {correctAnswerText && !question.options?.length && (
                            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                              <span className="font-bold">Correct answer:</span> {correctAnswerText}
                            </p>
                          )}
                          {question.explanation && !answer?.is_correct && (
                            <p className="rounded-lg bg-brand-50 dark:bg-brand-950/40 p-3 text-xs text-brand-800 dark:text-brand-200">
                              <span className="font-bold">Explanation:</span> {question.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    );
  }

  if (!hasStartedExam) {
    const totalMarks = questions.reduce((total, question) => total + question.marks, 0);
    return (
      <main className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-navy-50/50 dark:bg-navy-950 p-4 sm:p-6">
        <div className="w-full max-w-2xl space-y-5">
          <header className="text-center space-y-2">
            <Badge variant="teal">ROOM {session.room_code}</Badge>
            <h1 className="text-2xl font-black text-navy-950 dark:text-white sm:text-3xl">Read before you begin</h1>
            <p className="text-sm text-navy-500">Review the assessment details, then acknowledge the exam rules to start your timer.</p>
          </header>

          <Card className="border-brand-200 dark:border-brand-900 shadow-xl">
            <CardContent className="p-5 sm:p-7 space-y-5">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">{joinState.assessment.topic || 'Assessment'}</p>
                <h2 className="mt-1 text-xl font-bold text-navy-950 dark:text-white">{joinState.assessment.title}</h2>
                {joinState.assessment.description && (
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-navy-600 dark:text-navy-300">{joinState.assessment.description}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-navy-50 p-3 dark:bg-navy-950">
                  <span className="block text-[10px] uppercase tracking-wide text-navy-400">Time limit</span>
                  <strong className="text-sm text-navy-900 dark:text-white">
                    {hasTimeLimit && joinState.assessment.timeLimitMinutes > 0
                      ? `${joinState.assessment.timeLimitMinutes} min`
                      : hasTimeLimit
                      ? `${Math.max(1, Math.ceil(timeLeftSeconds / 60))} min`
                      : 'Untimed'}
                  </strong>
                </div>
                <div className="rounded-xl bg-navy-50 p-3 dark:bg-navy-950"><span className="block text-[10px] uppercase tracking-wide text-navy-400">Questions</span><strong className="text-sm text-navy-900 dark:text-white">{questions.length}</strong></div>
                <div className="rounded-xl bg-navy-50 p-3 dark:bg-navy-950"><span className="block text-[10px] uppercase tracking-wide text-navy-400">Total marks</span><strong className="text-sm text-navy-900 dark:text-white">{totalMarks}</strong></div>
                <div className="rounded-xl bg-navy-50 p-3 dark:bg-navy-950"><span className="block text-[10px] uppercase tracking-wide text-navy-400">Difficulty</span><strong className="text-sm capitalize text-navy-900 dark:text-white">{joinState.assessment.difficulty}</strong></div>
              </div>

              <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" />
                  Exam Timer &amp; Mobile Lockdown Active
                </p>
                <p>
                  Your answers are saved automatically as you work. When the timer reaches <strong>00:00</strong>, your assessment submits automatically with a warning notice.
                </p>
                <p>
                  Starting enters <strong>Locked Fullscreen Mode</strong> (hides system navigation bars, locks back button, pull-to-refresh, copy/paste, and keeps screen awake). Exiting fullscreen or pulling down notifications counts toward the <strong>{MAX_LOCKDOWN_VIOLATIONS}-interruption limit</strong>. Incoming phone calls stay reachable — answer if needed and immediately tap <strong>Re-enter Locked Exam Mode</strong> when back. On Android browsers, enable Android <strong>App Pinning</strong> for OS-level button pinning.
                </p>
              </div>

              <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-navy-200 p-4 text-sm text-navy-700 dark:border-navy-700 dark:text-navy-200">
                <input
                  type="checkbox"
                  checked={acknowledgmentChecked}
                  onChange={(event) => setAcknowledgmentChecked(event.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-brand-600"
                />
                <span>I have read the instructions and am ready to begin this assessment.</span>
              </label>

              {startExamError && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{startExamError}</p>}

              <Button variant="primary" size="lg" className="w-full" disabled={!acknowledgmentChecked} isLoading={isStartingExam} onClick={handleStartExam}>
                {isStartingExam ? 'Starting assessment…' : 'Acknowledge & Enter Paper'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  if (!currentQ) {
    return (
      <main className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-navy-50/50 dark:bg-navy-950 p-4 sm:p-6">
        <Card className="w-full max-w-md border-amber-200 dark:border-amber-900">
          <CardContent className="p-6 text-center space-y-3">
            <AlertCircle className="h-9 w-9 mx-auto text-amber-500" />
            <h1 className="text-lg font-bold text-navy-900 dark:text-white">Questions aren’t available</h1>
            <p className="text-sm text-navy-600 dark:text-navy-400">
              This assessment currently has no saved questions. Ask your teacher to check the quiz, then try joining again.
            </p>
            <p className="text-xs text-navy-400">Room {session.room_code}</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const getLockdownInterruptionMessage = (reason: LockdownReason) => {
    switch (reason) {
      case 'fullscreen_exit':
        return 'Fullscreen immersive exam mode was exited (system navigation bar or screen unlock).';
      case 'tab_switch':
        return 'You navigated away from the exam screen or locked the display.';
      case 'window_blur':
        return 'Focus left the locked exam window (notification drawer, pop-up overlay, or incoming call).';
      case 'blocked_shortcut':
        return 'Blocked copy, print, or developer shortcut attempt was intercepted.';
      case 'back_button':
      default:
        return 'Hardware/browser back navigation was blocked during your assessment.';
    }
  };

  return (
    <div
      ref={examContainerRef}
      className="exam-lockdown-active h-screen h-[100dvh] max-h-[100dvh] overflow-hidden bg-[#fafbfc] dark:bg-navy-950 bg-spatial-grid flex flex-col text-navy-900 dark:text-navy-50 relative"
    >
      {/* 3D Floating Glass HUD Header */}
      <header className="shrink-0 z-30 bg-white/85 dark:bg-navy-900/85 backdrop-blur-xl border-b border-navy-200/80 dark:border-navy-800 shadow-[0_1px_0_0_rgba(255,255,255,0.8),0_8px_24px_-6px_rgba(15,23,42,0.05)] px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-4 sm:py-3">
        <div className="max-w-5xl mx-auto flex min-w-0 items-center justify-between gap-2 sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-700 dark:from-brand-950 dark:to-brand-900/60 dark:text-brand-300 border border-brand-200/90 dark:border-brand-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                {session.room_code}
              </span>
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-navy-950 dark:text-white truncate max-w-[9rem] sm:max-w-md">
                Assessment Arena
              </h2>
            </div>
            <div className="hidden sm:flex items-center gap-3 text-xs text-navy-500 mt-0.5">
              <span className="truncate max-w-48 font-medium">{participant.student_name}</span>
              <span>•</span>
              <span className="capitalize">{session.mode.replace('_', ' ')}</span>
              {isWakeLockActive && (
                <>
                  <span>•</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Screen Awake Locked</span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {/* Lockdown Pill / Quick Re-lock Button */}
            <button
              type="button"
              onClick={() => void requestExamFullscreen(examContainerRef.current)}
              title={isLockdownFullscreen ? 'Locked Fullscreen Mode Active' : 'Tap to re-enter Locked Fullscreen Mode'}
              aria-label={isLockdownFullscreen ? 'Locked Fullscreen Mode Active' : 'Re-enter Locked Fullscreen Mode'}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 min-h-11 rounded-xl text-xs font-semibold border transition-colors ${
                isLockdownFullscreen
                  ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
              }`}
            >
              {isLockdownFullscreen ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Locked</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Re-Lock</span>
                </>
              )}
            </button>

            {/* Autosave Status Pill */}
            <div className="hidden sm:flex items-center gap-1.5 text-xs">
              {autosaveIndicator === 'saved' ? (
                <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Autosaved
                </span>
              ) : autosaveIndicator === 'error' ? (
                <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 text-amber-700 dark:text-amber-400 font-semibold">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Save pending
                </span>
              ) : (
                <span className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-50 dark:bg-brand-950/50 border border-brand-200 text-brand-700 dark:text-brand-400 font-semibold">
                  <Save className="h-3.5 w-3.5 animate-pulse" />
                  Saving...
                </span>
              )}
            </div>

            {/* 3D Tactile Countdown Display */}
            <div
              data-testid="exam-timer"
              className={`flex min-h-11 items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-xl font-mono font-extrabold text-xs sm:text-sm border shadow-keycap dark:shadow-keycap-dark ${
                !hasTimeLimit
                  ? 'bg-white dark:bg-navy-800 text-navy-700 dark:text-navy-200 border-navy-200/90 dark:border-navy-700'
                  : timeLeftSeconds <= 60
                  ? 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border-red-300 animate-pulse'
                  : timeLeftSeconds <= 300
                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-300'
                  : 'bg-white dark:bg-navy-800 text-navy-900 dark:text-navy-100 border-navy-200/90 dark:border-navy-700'
              }`}
            >
              <Clock className="h-4 w-4 text-brand-600 dark:text-brand-400 shrink-0" />
              <span>{hasTimeLimit ? formatTimer(timeLeftSeconds) : 'Untimed'}</span>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsSubmitModalOpen(true)}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              Submit
            </Button>
          </div>
        </div>
      </header>

      {/* Top Warning & Mode Banners */}
      <div className="shrink-0 z-20">
        {/* Low-Time Auto-Submit Warning Banner (Final 60s) */}
        {hasTimeLimit && timeLeftSeconds > 0 && timeLeftSeconds <= 60 && !autoSubmitError && (
          <div
            role="alert"
            className="bg-red-600 text-white text-xs sm:text-sm font-bold py-2.5 px-4 text-center flex items-center justify-center gap-2 shadow-sm animate-pulse"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Final Warning: {timeLeftSeconds}s remaining — your assessment will automatically submit at 00:00!
            </span>
          </div>
        )}

        {/* Time-Over Auto-Submitting / Error Recovery Banner */}
        {(autoSubmitReason || autoSubmitError) && (
          <div
            role="alert"
            className={`${
              autoSubmitError ? 'bg-red-700' : 'bg-amber-600'
            } text-white text-xs sm:text-sm font-bold py-3 px-4 flex flex-wrap items-center justify-center gap-3 shadow-md`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {autoSubmitError
                ? `Auto-submit warning: ${autoSubmitError}`
                : 'Time expired — automatically submitting and grading your assessment...'}
            </span>
            {autoSubmitError && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleAutoSubmit(autoSubmitReason || 'time_expired')}
                isLoading={isSubmitting}
              >
                Retry Auto-Submit
              </Button>
            )}
          </div>
        )}

        {/* Session Paused by Instructor Banner */}
        {session.status === 'paused' && (
          <div
            role="status"
            className="bg-amber-500 text-navy-950 text-xs sm:text-sm font-bold py-2 px-4 text-center flex items-center justify-center gap-2 shadow-sm"
          >
            <Hourglass className="h-4 w-4 shrink-0" />
            <span>Session paused by your instructor. Wait here — your answers remain saved.</span>
          </div>
        )}

        {/* Teacher-Paced Locked Banner */}
        {isTeacherPaced && (
          <div className="bg-gradient-to-r from-brand-600 via-teal-600 to-brand-600 text-white text-xs font-semibold py-2 px-4 text-center flex items-center justify-center gap-2 shadow-sm">
            <Lock className="h-3.5 w-3.5" />
            <span>Teacher-Paced Mode Active — Question navigation is controlled synchronously by your instructor.</span>
          </div>
        )}
      </div>

      {/* Lockdown Interruption Shield Overlay */}
      {lockdownShieldReason && !isSubmitting && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exam Lockdown Interruption Warning"
          className="fixed inset-0 z-50 bg-navy-950/95 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-3xl border border-amber-400/40 bg-navy-900 p-6 sm:p-7 text-center text-white shadow-2xl space-y-5">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <ShieldAlert className="h-9 w-9" />
            </div>

            <div className="space-y-2">
              <Badge variant="warning">
                LOCKDOWN WARNING {lockdownViolations} OF {MAX_LOCKDOWN_VIOLATIONS}
              </Badge>
              <h2 className="text-xl font-black tracking-tight text-white">
                Exam Screen Interrupted
              </h2>
              <p className="text-sm text-navy-200 leading-relaxed">
                {getLockdownInterruptionMessage(lockdownShieldReason)}
              </p>
            </div>

            <div className="rounded-2xl bg-navy-950/80 border border-navy-800 p-3.5 text-left text-xs text-navy-300 flex items-start gap-2.5">
              <PhoneIncoming className="h-4 w-4 text-teal-400 shrink-0 mt-0.5" />
              <span>
                Answering an urgent call? Return immediately and tap below to lock fullscreen again. Reaching{' '}
                <strong className="text-white">{MAX_LOCKDOWN_VIOLATIONS} interruptions</strong> automatically submits your paper.
              </span>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              leftIcon={<Maximize2 className="h-4 w-4" />}
              onClick={() => {
                void requestExamFullscreen(examContainerRef.current);
                setLockdownShieldReason(null);
              }}
            >
              Re-enter Locked Exam Mode
            </Button>
          </div>
        </div>
      )}

      {/* Main Arena Content — Dedicated Vertical Scroll Region (Fullscreen, Mobile Touch & Laptop Safe) */}
      <div
        ref={examScrollRef}
        data-testid="exam-scroll-region"
        tabIndex={-1}
        className="exam-scroll-region flex-1 min-h-0 focus:outline-none"
      >
        <main className="min-w-0 max-w-4xl w-full mx-auto px-3 py-4 pb-8 sm:p-6 space-y-4 sm:space-y-6">
          {/* 3D Recessed Progress Bar */}
          <div className="space-y-2 p-3 sm:p-3.5 rounded-2xl card-3d">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-navy-600 dark:text-navy-300">
              <span>
                Question {currentIndex + 1} of {questions.length}
              </span>
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="text-brand-600 dark:text-brand-400">
                  {answeredCount} of {questions.length} Answered ({Math.round((answeredCount / questions.length) * 100)}%)
                </span>
                <button
                  type="button"
                  onClick={() => setIsQuestionDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-2.5 py-1 text-[11px] font-bold text-navy-700 dark:text-navy-200 hover:border-brand-400 hover:text-brand-600 transition-colors"
                >
                  <ListOrdered className="h-3.5 w-3.5 shrink-0" />
                  <span>Questions</span>
                </button>
              </div>
            </div>
            <div className="h-2.5 w-full bg-navy-100 dark:bg-navy-800 rounded-full overflow-hidden shadow-inner p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-600 to-teal-400 transition-all duration-300 shadow-[0_0_8px_rgba(20,184,166,0.5)]"
                style={{ width: `${(answeredCount / questions.length) * 100}%` }}
              />
            </div>
          </div>

          {/* Current Question 3D Stage Card */}
          <div className="p-1.5 rounded-3xl bg-gradient-to-b from-navy-100/80 to-navy-200/40 dark:from-navy-800/70 dark:to-navy-950 border border-navy-200/80 dark:border-navy-800 shadow-3d-md">
            <Card className="rounded-[1.25rem]">
              <CardContent className="min-w-0 p-4 sm:p-8 space-y-4 sm:space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge variant="teal">{currentQ.type.replace('_', ' ')}</Badge>
                    <span className="text-xs font-bold text-navy-500 dark:text-navy-400">
                      {currentQ.marks} {currentQ.marks === 1 ? 'Mark' : 'Marks'}
                    </span>
                    {currentQ.negative_marks > 0 && (
                      <span className="text-xs font-semibold text-red-500">
                        (-{currentQ.negative_marks} on error)
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFlag(currentQ.id)}
                    className={`btn-3d-outline shrink-0 px-3 py-1.5 rounded-xl border transition-all flex items-center gap-1.5 text-xs font-bold ${
                      flaggedQuestions[currentQ.id]
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 text-amber-700 dark:text-amber-300'
                        : 'border-navy-200 dark:border-navy-700 text-navy-500 hover:text-navy-900 dark:hover:text-white'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {flaggedQuestions[currentQ.id] ? 'Flagged for Review' : 'Flag Question'}
                    </span>
                  </button>
                </div>

                {/* Clinical Vignette if applicable */}
                {currentQ.clinical_scenario && (
                  <div className="min-w-0 p-4 rounded-2xl bg-gradient-to-b from-amber-50 to-amber-50/50 dark:from-amber-950/40 dark:to-amber-950/20 border border-amber-200/90 dark:border-amber-800/80 text-xs sm:text-sm text-navy-900 dark:text-navy-100 shadow-sm leading-relaxed break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                    <strong className="block text-amber-800 dark:text-amber-300 font-bold mb-1 uppercase text-xs tracking-wider">
                      Clinical Vignette
                    </strong>
                    {currentQ.clinical_scenario}
                  </div>
                )}

                {/* Diagnostic Image if applicable */}
                {currentQ.media_url && (
                  <div className="max-h-72 overflow-hidden rounded-2xl border border-navy-200 dark:border-navy-800 flex justify-center bg-white dark:bg-navy-950 p-2 shadow-inner">
                    <img
                      src={currentQ.media_url}
                      alt="Question Diagram"
                      className="max-h-64 w-auto object-contain rounded-xl"
                    />
                  </div>
                )}

                {/* Question Prompt */}
                <h3 className="text-base sm:text-xl font-extrabold tracking-tight text-navy-950 dark:text-white leading-relaxed break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {currentQ.prompt}
                </h3>

              {/* QUESTION RESPONSE INTERFACES — 3D Mechanical Keycap Choices */}

              {/* 1. Choice Options (Single Choice, Multiple Select, Image Based, Clinical Case) */}
              {['single_choice', 'multiple_select', 'true_false', 'image_based', 'clinical_case'].includes(
                currentQ.type
              ) && currentQ.options && (
                <div className="space-y-3 pt-2">
                  {currentQ.options.map((opt, oIdx) => {
                    const isMultiple = currentQ.type === 'multiple_select';
                    const isSelected = isMultiple
                      ? Array.isArray(selectedAnswers[currentQ.id]) &&
                        (selectedAnswers[currentQ.id] as string[]).includes(opt.id)
                      : selectedAnswers[currentQ.id] === opt.id;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectOption(currentQ.id, opt.id, isMultiple)}
                        className={`min-h-14 w-full p-3.5 sm:p-4 text-left rounded-2xl border transition-all duration-200 cursor-pointer flex items-start sm:items-center gap-3.5 touch-manipulation ${
                          isSelected
                            ? 'border-brand-500 bg-gradient-to-b from-brand-50/90 to-brand-100/50 dark:from-brand-950/60 dark:to-brand-900/30 text-navy-950 dark:text-white ring-2 ring-brand-500/30 shadow-[0_2px_0_0_#0d9488,0_8px_20px_-4px_rgba(20,184,166,0.2)] -translate-y-0.5'
                            : 'btn-3d-outline border-navy-200/90 dark:border-navy-800 bg-white dark:bg-navy-900 hover:border-navy-300 dark:hover:border-navy-700 text-navy-800 dark:text-navy-200'
                        }`}
                      >
                        <div
                          className={`mt-0.5 sm:mt-0 h-8 w-8 rounded-xl flex items-center justify-center font-mono font-extrabold text-xs shrink-0 transition-all ${
                            isSelected
                              ? 'btn-3d-primary text-white'
                              : 'bg-navy-100/80 dark:bg-navy-800 text-navy-700 dark:text-navy-300 border border-navy-200/80 dark:border-navy-700 shadow-keycap dark:shadow-keycap-dark'
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </div>
                        <span className="min-w-0 flex-1 text-sm font-semibold leading-relaxed break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {opt.option_text}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 2. Short Answer / Fill in the blank */}
              {['short_answer', 'fill_in_the_blank'].includes(currentQ.type) && (
                <div className="pt-2">
                  <input
                    type="text"
                    value={(selectedAnswers[currentQ.id] as string) || ''}
                    onChange={(e) => handleTextChange(currentQ.id, e.target.value)}
                    placeholder="Type your answer here..."
                    className="input-3d w-full rounded-2xl border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-950 p-4 text-base text-navy-950 dark:text-white focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/20"
                  />
                </div>
              )}

              {/* 3. Numeric response */}
              {currentQ.type === 'numeric' && (
                <div className="pt-2">
                  <input
                    type="number"
                    step="any"
                    value={(selectedAnswers[currentQ.id] as string) || ''}
                    onChange={(e) => handleTextChange(currentQ.id, e.target.value)}
                    placeholder="Enter numeric response (e.g. 9.81)..."
                    className="input-3d w-full max-w-xs rounded-2xl border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-950 p-4 text-lg font-mono font-bold text-navy-950 dark:text-white focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/20"
                  />
                </div>
              )}
              </CardContent>
            </Card>
          </div>
        </main>
      </div>

      {/* Persistent Docked Bottom Exam Controls — Next/Previous & Drawer Always Visible */}
      <footer
        data-testid="exam-bottom-nav"
        className="shrink-0 z-20 bg-white/95 dark:bg-navy-900/95 backdrop-blur-xl border-t border-navy-200/80 dark:border-navy-800 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 shadow-[0_-8px_24px_-6px_rgba(15,23,42,0.06)]"
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          <Button
            variant="outline"
            size="md"
            className="shrink-0 px-3 sm:px-4"
            onClick={() => {
              if (allowPreviousEditing) goToQuestion(currentIndex - 1);
            }}
            disabled={currentIndex === 0 || isTeacherPaced || !allowPreviousEditing}
            leftIcon={<ChevronLeft className="h-4 w-4" />}
          >
            Previous
          </Button>

          <button
            type="button"
            data-testid="open-question-drawer-button"
            onClick={() => setIsQuestionDrawerOpen(true)}
            aria-label={`Open question navigator drawer, Question ${currentIndex + 1} of ${questions.length}`}
            className="btn-3d-outline min-h-11 px-3 sm:px-4 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs sm:text-sm font-bold text-navy-700 dark:text-navy-200 hover:border-brand-400 hover:text-brand-600 transition-colors flex items-center justify-center gap-1.5 shrink-0"
          >
            <ListOrdered className="h-4 w-4 text-brand-600 dark:text-brand-400 shrink-0" />
            <span>
              {currentIndex + 1} / {questions.length}
            </span>
          </button>

          <Button
            variant="primary"
            size="md"
            className="shrink-0 px-3 sm:px-5"
            onClick={() => {
              if (currentIndex < questions.length - 1) {
                goToQuestion(currentIndex + 1);
              } else {
                setIsSubmitModalOpen(true);
              }
            }}
            disabled={isTeacherPaced}
            rightIcon={
              currentIndex < questions.length - 1 ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <Send className="h-4 w-4" />
              )
            }
          >
            {currentIndex < questions.length - 1 ? 'Next Question' : 'Review & Submit'}
          </Button>
        </div>
      </footer>

      {/* Vertical Question Drawer — Scrollable Bottom Sheet on Mobile, Full-Height Side Drawer on Laptop */}
      {isQuestionDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vertical Question Navigator Drawer"
          data-testid="vertical-question-drawer"
          className="fixed inset-0 z-40 flex items-end justify-center sm:items-stretch sm:justify-end"
        >
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
            onClick={() => setIsQuestionDrawerOpen(false)}
          />

          <div className="relative z-10 flex flex-col w-full h-[78vh] h-[78dvh] max-h-[85dvh] rounded-t-3xl sm:h-full sm:max-h-full sm:w-full sm:max-w-md sm:rounded-none sm:rounded-l-3xl bg-white dark:bg-navy-900 border-t sm:border-t-0 sm:border-l border-navy-200/90 dark:border-navy-800 shadow-3d-lg overflow-hidden">
            {/* Mobile Grab Handle */}
            <div className="pt-2.5 pb-1 sm:hidden shrink-0">
              <div className="mx-auto h-1.5 w-11 rounded-full bg-navy-200 dark:bg-navy-700" />
            </div>

            {/* Pinned Drawer Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4 border-b border-navy-100 dark:border-navy-800">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-navy-950 dark:text-white">
                  Questions ({answeredCount}/{questions.length})
                </h3>
                <p className="text-xs text-navy-500 dark:text-navy-400">
                  {unansweredCount} remaining • {flaggedCount} flagged
                </p>
              </div>
              <button
                type="button"
                aria-label="Close question drawer"
                onClick={() => setIsQuestionDrawerOpen(false)}
                className="btn-3d-outline flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-200 dark:border-navy-700 text-navy-600 dark:text-navy-300 hover:text-navy-950 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Vertically Scrollable Question List */}
            <div
              data-testid="question-drawer-list"
              className="exam-scroll-region flex-1 min-h-0 p-3 sm:p-4 space-y-2"
            >
              {questions.map((questionItem, idx) => {
                const rawAns = selectedAnswers[questionItem.id];
                const isItemAnswered = Array.isArray(rawAns) ? rawAns.length > 0 : Boolean(rawAns);
                const isItemFlagged = Boolean(flaggedQuestions[questionItem.id]);
                const isCurrentItem = idx === currentIndex;
                const isLockedItem =
                  isTeacherPaced || (!allowPreviousEditing && idx < currentIndex);

                return (
                  <button
                    key={questionItem.id}
                    type="button"
                    disabled={isLockedItem}
                    onClick={() => {
                      goToQuestion(idx);
                      setIsQuestionDrawerOpen(false);
                    }}
                    className={`w-full min-h-12 p-3 rounded-2xl border text-left flex items-start gap-3 transition-all ${
                      isCurrentItem
                        ? 'border-brand-500 bg-brand-50/90 dark:bg-brand-950/60 ring-2 ring-brand-500/25'
                        : isLockedItem
                        ? 'border-navy-100 dark:border-navy-800/70 bg-navy-50/60 dark:bg-navy-950/40 opacity-55 cursor-not-allowed'
                        : 'border-navy-200/80 dark:border-navy-800 bg-white dark:bg-navy-900/90 hover:border-brand-400'
                    }`}
                  >
                    <span
                      className={`mt-0.5 h-7 w-7 rounded-xl shrink-0 flex items-center justify-center font-mono text-xs font-extrabold ${
                        isCurrentItem
                          ? 'bg-brand-600 text-white'
                          : isItemAnswered
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300/70 dark:border-emerald-800'
                          : 'bg-navy-100 text-navy-600 dark:bg-navy-800 dark:text-navy-300'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-navy-900 dark:text-navy-100 line-clamp-2 break-words">
                        {questionItem.prompt || 'Untitled Question'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-navy-500 dark:text-navy-400">
                        <span>{questionItem.marks} {questionItem.marks === 1 ? 'mark' : 'marks'}</span>
                        <span>•</span>
                        <span className={isItemAnswered ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''}>
                          {isItemAnswered ? 'Answered' : 'Unanswered'}
                        </span>
                        {isItemFlagged && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                            • Flagged
                          </span>
                        )}
                        {isLockedItem && (
                          <span className="inline-flex items-center gap-1 text-navy-400">
                            • Locked
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 mt-1 flex items-center gap-1">
                      {isItemFlagged && <Flag className="h-3.5 w-3.5 text-amber-500" />}
                      {isLockedItem ? (
                        <Lock className="h-3.5 w-3.5 text-navy-400" />
                      ) : isItemAnswered ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pinned Drawer Footer */}
            <div className="shrink-0 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4 border-t border-navy-100 dark:border-navy-800 bg-navy-50/60 dark:bg-navy-950/60 flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => setIsQuestionDrawerOpen(false)}
              >
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="flex-1"
                leftIcon={<Send className="h-3.5 w-3.5" />}
                onClick={() => {
                  setIsQuestionDrawerOpen(false);
                  setIsSubmitModalOpen(true);
                }}
              >
                Review &amp; Submit
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Submission Confirmation Modal */}
      <Modal
        isOpen={isSubmitModalOpen}
        onClose={() => setIsSubmitModalOpen(false)}
        title="Confirm Examination Submission"
        maxWidth="md"
        footer={
          <div className="flex w-full sm:w-auto justify-end gap-2">
            <Button variant="ghost" size="sm" className="flex-1 sm:flex-initial" onClick={() => setIsSubmitModalOpen(false)}>
              Keep Reviewing
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="flex-1 sm:flex-initial"
              onClick={handleSubmit}
              isLoading={isSubmitting}
              rightIcon={<Send className="h-4 w-4" />}
            >
              {isSubmitting ? 'Grading & Submitting...' : 'Yes, Finalize Submission'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-navy-600 dark:text-navy-300">
            Are you ready to submit your official assessment answers? This action will finalize your attempt and calculate official marks on the server.
          </p>

          <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900/60 border border-navy-200 dark:border-navy-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-navy-500">Answered Questions:</span>
              <strong className="text-emerald-600 font-bold">{answeredCount}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-navy-500">Unanswered Questions:</span>
              <strong className={unansweredCount > 0 ? 'text-amber-600 font-bold' : 'text-navy-600'}>
                {unansweredCount}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-navy-500">Questions Flagged for Review:</span>
              <strong className="text-brand-600 font-bold">
                {Object.values(flaggedQuestions).filter(Boolean).length}
              </strong>
            </div>
          </div>

          {unansweredCount > 0 && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>You have {unansweredCount} unanswered questions. Unanswered questions receive 0 marks.</span>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        isOpen={isLeaveExamModalOpen}
        onClose={() => setIsLeaveExamModalOpen(false)}
        title="Leave this exam?"
        description="Your saved answers will remain recorded."
        maxWidth="sm"
        footer={
          <div className="flex w-full sm:w-auto flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" size="sm" onClick={() => setIsLeaveExamModalOpen(false)}>
              Stay in exam
            </Button>
            <Button variant="primary" size="sm" onClick={leaveExam}>
              Leave exam
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-navy-600 dark:text-navy-300">
            You are in the middle of an assessment. Do you want to leave the exam now?
          </p>
        </div>
      </Modal>
    </div>
  );
};
