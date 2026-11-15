import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  FileQuestion,
  Users,
  PlusCircle,
  Play,
  Pause,
  Square,
  ChevronLeft,
  ChevronRight,
  Copy,
  Clock,
  Sparkles,
  BarChart3,
  CheckCircle2,
  Trash2,
  Archive,
  ArchiveRestore,
  Globe,
  Lock,
  X,
  Check,
  Zap,
  UserCheck,
  ShieldAlert,
  Radio,
} from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Card, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { quizService } from '../../services/quizService';
import { sessionService } from '../../services/sessionService';
import { classService } from '../../services/classService';
import { questionBankService } from '../../services/questionBankService';
import { useAuth } from '../../context/AuthContext';
import { Quiz, LiveSession, Participant, SessionMode, SessionStatus, ClassGroup } from '../../types';
import { supabase } from '../../lib/supabase';

function formatSessionCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds
      .toString()
      .padStart(2, '0')}`;
  }
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

export const TeacherDashboardPage: React.FC = () => {
  const { profile } = useAuth();
  const teacherId = profile?.id || '';

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [banksCount, setBanksCount] = useState<number>(0);
  const [completedAttemptsCount, setCompletedAttemptsCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Create Class Modal State
  const [showCreateClassModal, setShowCreateClassModal] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassSection, setNewClassSection] = useState('');
  const [newClassDescription, setNewClassDescription] = useState('');
  const [isCreatingClass, setIsCreatingClass] = useState(false);

  // Live session state
  const [activeSession, setActiveSession] = useState<LiveSession | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [showParticipantsList, setShowParticipantsList] = useState(false);
  const [sessionTimeLeftSeconds, setSessionTimeLeftSeconds] = useState<number | null>(null);
  const autoEndingSessionIdRef = useRef<string | null>(null);
  const autoEndRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Launch Live Assessment Modal state
  const [showLaunchModal, setShowLaunchModal] = useState(false);
  const [launchQuizId, setLaunchQuizId] = useState<string>('');
  const [launchMode, setLaunchMode] = useState<SessionMode>('student_paced');
  const [launchDuration, setLaunchDuration] = useState<number>(20);
  const [launchWaitingRoom, setLaunchWaitingRoom] = useState<boolean>(false);
  const [launchRoomCode, setLaunchRoomCode] = useState<string>('');
  const [launchLoading, setLaunchLoading] = useState<boolean>(false);

  const loadQuizzes = useCallback(async () => {
    if (!teacherId) return;
    try {
      const list = await quizService.getQuizzesByTeacher(teacherId, { includeArchived: true });
      setQuizzes(list);
    } catch (err) {
      console.warn('Failed to load teacher quizzes:', err);
    }
  }, [teacherId]);

  const loadClasses = useCallback(async () => {
    if (!teacherId) return;
    try {
      const classList = await classService.getClassesByTeacher(teacherId);
      setClasses(classList);
    } catch (err) {
      console.warn('Failed to load teacher classes:', err);
    }
  }, [teacherId]);

  const loadMetrics = useCallback(async () => {
    if (!teacherId) return;
    try {
      const [banks, { count: attemptsCount }] = await Promise.all([
        questionBankService.getQuestionBanks(teacherId).catch(() => []),
        supabase
          .from('attempts')
          .select('id', { count: 'exact', head: true })
          .in('status', ['submitted', 'graded']),
      ]);
      setBanksCount(banks.length);
      setCompletedAttemptsCount(attemptsCount || 0);
    } catch (err) {
      console.warn('Failed to load teacher metrics:', err);
    }
  }, [teacherId]);

  const loadActiveSession = useCallback(async () => {
    if (!teacherId) return;
    try {
      const sess = await sessionService.getActiveSessionForTeacher(teacherId);
      setActiveSession(sess);
      if (sess) {
        const parts = await sessionService.getSessionParticipants(sess.id);
        setParticipants(parts);
      }
    } catch (err) {
      console.warn('Failed to load active session:', err);
    }
  }, [teacherId]);

  useEffect(() => {
    loadQuizzes();
    loadClasses();
    loadMetrics();
    loadActiveSession();
  }, [loadQuizzes, loadClasses, loadMetrics, loadActiveSession]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim() || !teacherId) return;
    setIsCreatingClass(true);
    try {
      await classService.createClass(teacherId, {
        name: newClassName.trim(),
        section: newClassSection.trim() || undefined,
        description: newClassDescription.trim() || undefined,
      });
      await loadClasses();
      setShowCreateClassModal(false);
      setNewClassName('');
      setNewClassSection('');
      setNewClassDescription('');
      setStatusMessage('✓ Class created successfully!');
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: unknown) {
      setStatusMessage(`Error: ${(err as Error).message}`);
    } finally {
      setIsCreatingClass(false);
    }
  };

  const handleAutoEndExpiredSession = useCallback(
    async (sessionId: string, roomCode?: string) => {
      if (autoEndingSessionIdRef.current === sessionId) return;
      autoEndingSessionIdRef.current = sessionId;

      try {
        const completedSession = await sessionService.updateSessionStatus(sessionId, 'completed');
        setActiveSession((prev) =>
          prev && prev.id === sessionId
            ? { ...completedSession, quiz_title: completedSession.quiz_title || prev.quiz_title }
            : prev
        );
        setSessionTimeLeftSeconds(0);
        setStatusMessage(
          `Time expired for room "${roomCode || completedSession.room_code}" — activity ended automatically and attempts were finalized.`
        );
        await loadMetrics();
      } catch (err) {
        console.warn('Automatic session completion failed:', err);
        setStatusMessage(
          `Time expired, but automatic completion failed: ${
            err instanceof Error ? err.message : 'Network error'
          }. Tap End Activity to close manually.`
        );
        if (autoEndRetryTimerRef.current) {
          clearTimeout(autoEndRetryTimerRef.current);
        }
        autoEndRetryTimerRef.current = setTimeout(() => {
          if (autoEndingSessionIdRef.current === sessionId) {
            autoEndingSessionIdRef.current = null;
          }
        }, 5000);
      }
    },
    [loadMetrics]
  );

  useEffect(() => {
    return () => {
      if (autoEndRetryTimerRef.current) {
        clearTimeout(autoEndRetryTimerRef.current);
      }
    };
  }, []);

  const activeSessionId = activeSession?.id;
  const activeSessionRoomCode = activeSession?.room_code;
  const activeSessionStatus = activeSession?.status;
  const activeSessionExpiresAt = activeSession?.expires_at;
  const activeSessionCreatedAt = activeSession?.created_at;
  const activeSessionPausedRemainingMs = activeSession?.paused_remaining_ms;

  // Periodic refresh for active session status and participants
  useEffect(() => {
    if (!activeSessionId || activeSessionStatus === 'completed' || activeSessionStatus === 'archived') {
      return;
    }

    const interval = setInterval(async () => {
      try {
        const updated = await sessionService.getSessionById(activeSessionId);
        if (updated) {
          setActiveSession((prev) =>
            prev && prev.id === activeSessionId
              ? { ...updated, quiz_title: updated.quiz_title || prev.quiz_title }
              : updated
          );
          if (updated.status === 'completed') {
            await loadMetrics();
            return;
          }
        }
        const parts = await sessionService.getSessionParticipants(activeSessionId);
        setParticipants(parts);
      } catch (err) {
        console.warn('Error polling session state:', err);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [activeSessionId, activeSessionStatus, loadMetrics]);

  // Authoritative wall-clock timer for launched teacher assessment sessions
  useEffect(() => {
    if (!activeSessionId || activeSessionStatus === 'completed' || activeSessionStatus === 'archived') {
      setSessionTimeLeftSeconds(null);
      return;
    }

    if (!activeSessionExpiresAt) {
      setSessionTimeLeftSeconds(null);
      return;
    }

    const deadlineMs = new Date(activeSessionExpiresAt).getTime();
    if (!Number.isFinite(deadlineMs)) {
      setSessionTimeLeftSeconds(null);
      return;
    }

    if (activeSessionStatus === 'paused') {
      const pausedSeconds =
        activeSessionPausedRemainingMs !== undefined
          ? Math.max(0, Math.ceil(activeSessionPausedRemainingMs / 1000))
          : Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSessionTimeLeftSeconds(pausedSeconds);
      return;
    }

    if (activeSessionStatus === 'waiting') {
      if (activeSessionCreatedAt) {
        const durationMs = deadlineMs - new Date(activeSessionCreatedAt).getTime();
        setSessionTimeLeftSeconds(Math.max(0, Math.ceil(durationMs / 1000)));
      } else {
        setSessionTimeLeftSeconds(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
      }
      return;
    }

    const syncCountdown = () => {
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSessionTimeLeftSeconds(remaining);
      if (remaining <= 0) {
        void handleAutoEndExpiredSession(activeSessionId, activeSessionRoomCode);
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
    activeSessionId,
    activeSessionRoomCode,
    activeSessionStatus,
    activeSessionExpiresAt,
    activeSessionCreatedAt,
    activeSessionPausedRemainingMs,
    handleAutoEndExpiredSession,
  ]);

  const handleCopyRoom = () => {
    if (!activeSession) return;
    navigator.clipboard.writeText(activeSession.room_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleOpenLaunchModal = (quiz?: Quiz) => {
    const targetQuiz = quiz || quizzes.find((q) => !q.is_archived) || quizzes[0];
    if (targetQuiz) {
      setLaunchQuizId(targetQuiz.id);
      setLaunchDuration(targetQuiz.time_limit_minutes ?? 20);
    }
    setLaunchMode('student_paced');
    setLaunchWaitingRoom(false);
    setLaunchRoomCode('');
    setShowLaunchModal(true);
  };

  const handleLaunchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!launchQuizId) return;
    const roomCode = launchRoomCode.trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,10}$/.test(roomCode)) {
      setStatusMessage('Choose a room code with 4–10 letters, numbers, or hyphens.');
      return;
    }

    setLaunchLoading(true);
    try {
      const verifiedQuiz = await quizService.getQuizById(launchQuizId);
      if (!verifiedQuiz || !verifiedQuiz.questions?.length) {
        throw new Error('This quiz has no saved questions. Open the quiz, save its questions, and try again.');
      }

      const selectedQuiz = quizzes.find((q) => q.id === launchQuizId);
      const newSession = await sessionService.createLiveSession({
        teacherId,
        quizId: launchQuizId,
        quizTitle: selectedQuiz?.title || verifiedQuiz.title,
        mode: launchMode,
        durationMinutes: launchDuration > 0 ? launchDuration : undefined,
        requireWaitingRoom: launchWaitingRoom,
        roomCode: launchRoomCode,
        allowGuestJoin: true,
      });

      // Set to active immediately if waiting room is false, or keep in waiting state
      const activatedSession = await sessionService.updateSessionStatus(newSession.id, 'active');

      autoEndingSessionIdRef.current = null;
      setActiveSession({
        ...activatedSession,
        quiz_title: activatedSession.quiz_title || selectedQuiz?.title || verifiedQuiz.title,
      });
      setShowLaunchModal(false);
      setStatusMessage(`🚀 Live room "${activatedSession.room_code}" launched successfully!`);
      setTimeout(() => setStatusMessage(null), 4000);
      try {
        const parts = await sessionService.getSessionParticipants(activatedSession.id);
        setParticipants(parts);
      } catch (participantError) {
        console.warn('Room launched, but its participant list could not be loaded:', participantError);
        setStatusMessage(`Room "${activatedSession.room_code}" is live, but its participant list could not be loaded.`);
      }
    } catch (err) {
      console.error(err);
      setStatusMessage(`Error launching session: ${(err as Error).message}`);
    } finally {
      setLaunchLoading(false);
    }
  };

  const handleUpdateStatus = async (status: SessionStatus) => {
    if (!activeSession) return;
    try {
      const updated = await sessionService.updateSessionStatus(activeSession.id, status);
      setActiveSession((prev) => ({
        ...updated,
        quiz_title: updated.quiz_title || prev?.quiz_title,
      }));
      if (status === 'completed') {
        await loadMetrics();
      }
      setStatusMessage(
        status === 'active'
          ? 'Assessment resumed/active.'
          : status === 'paused'
          ? 'Assessment paused.'
          : 'Assessment ended and locked.'
      );
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error(err);
      setStatusMessage((err as Error).message || 'Could not update the session.');
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  const handleAdvanceQuestion = async (direction: 'prev' | 'next') => {
    if (!activeSession) return;
    const currentQuiz = quizzes.find((q) => q.id === activeSession.quiz_id);
    const totalQuestions = currentQuiz?.questions?.length || 5;

    let nextIndex = activeSession.current_question_index;
    if (direction === 'prev' && nextIndex > 0) {
      nextIndex -= 1;
    } else if (direction === 'next' && nextIndex < totalQuestions - 1) {
      nextIndex += 1;
    }

    if (nextIndex !== activeSession.current_question_index) {
      await sessionService.advanceQuestion(activeSession.id, nextIndex);
      setActiveSession({ ...activeSession, current_question_index: nextIndex });
    }
  };

  const handleApproveParticipant = async (participantId: string, isApproved: boolean) => {
    if (!activeSession) return;
    try {
      await sessionService.approveParticipant(activeSession.id, participantId, isApproved);
      const parts = await sessionService.getSessionParticipants(activeSession.id);
      setParticipants(parts);
    } catch (err) {
      console.error(err);
    }
  };

  const handleApproveAll = async () => {
    if (!activeSession) return;
    const pending = participants.filter((p) => !p.is_approved);
    for (const p of pending) {
      await sessionService.approveParticipant(activeSession.id, p.id, true);
    }
    const parts = await sessionService.getSessionParticipants(activeSession.id);
    setParticipants(parts);
  };

  const handleDuplicate = async (quizId: string) => {
    try {
      const copy = await quizService.duplicateQuiz(quizId);
      setStatusMessage(`Duplicated quiz: "${copy.title}"`);
      await loadQuizzes();
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      console.error(err);
    }
  };

  const handleTogglePublish = async (quiz: Quiz) => {
    await quizService.publishQuiz(quiz.id, !quiz.is_published);
    setStatusMessage(
      `Quiz "${quiz.title}" is now ${!quiz.is_published ? 'published' : 'unpublished (draft)'}`
    );
    await loadQuizzes();
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleToggleArchive = async (quiz: Quiz) => {
    await quizService.archiveQuiz(quiz.id, !quiz.is_archived);
    setStatusMessage(
      `Quiz "${quiz.title}" moved to ${!quiz.is_archived ? 'archives' : 'active assessments'}`
    );
    await loadQuizzes();
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleDelete = async (quizId: string, title: string) => {
    if (window.confirm(`Are you sure you want to delete quiz "${title}"?`)) {
      try {
        await quizService.deleteQuiz(quizId);
        if (activeSession && activeSession.quiz_id === quizId) {
          setActiveSession(null);
          setParticipants([]);
        }
        setStatusMessage(`✓ Deleted quiz "${title}" successfully.`);
        await loadQuizzes();
        await loadMetrics();
      } catch (err: unknown) {
        console.error('Failed to delete quiz:', err);
        setStatusMessage(`Error deleting quiz: ${(err as Error).message}`);
      } finally {
        setTimeout(() => setStatusMessage(null), 4000);
      }
    }
  };

  const filteredQuizzes = quizzes.filter((q) =>
    activeTab === 'active' ? !q.is_archived : q.is_archived
  );

  const activeQuizForSession = activeSession
    ? quizzes.find((q) => q.id === activeSession.quiz_id)
    : null;
  const totalQuestionsInSession = activeQuizForSession?.questions?.length || 5;
  const questionsInSessionOrder = activeQuizForSession?.questions || [];
  const currentQuestionPrompt = questionsInSessionOrder[activeSession?.current_question_index || 0]?.prompt;

  const pendingParticipants = participants.filter((p) => !p.is_approved);
  const approvedParticipants = participants.filter((p) => p.is_approved);

  return (
    <TeacherLayout>
      <div className="space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-950 dark:text-white">
              Teacher Command Center
            </h1>
            <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
              Welcome back, {profile?.full_name || 'Dr. Sarah Mitchell'}. Oversee your classes and assessments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <Button
              variant="secondary"
              size="md"
              className="flex-1 sm:flex-initial"
              onClick={() => handleOpenLaunchModal()}
              leftIcon={<Radio className="h-4 w-4 text-brand-400" />}
            >
              Launch Live Assessment
            </Button>
            <Link to="/quizzes/new" className="flex-1 sm:flex-initial">
              <Button variant="primary" size="md" className="w-full sm:w-auto" leftIcon={<PlusCircle className="h-4 w-4" />}>
                Create New Quiz
              </Button>
            </Link>
          </div>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div className="p-3.5 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-xs font-semibold text-brand-700 dark:text-brand-300 flex items-center gap-2 shadow-sm animate-in fade-in">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Live Session Alert / Active Room Controller */}
        {activeSession && activeSession.status !== 'completed' ? (
          <Card className="border-brand-500 dark:border-brand-600 bg-gradient-to-r from-brand-50/50 via-white to-teal-50/30 dark:from-brand-950/40 dark:via-navy-900 dark:to-teal-950/20 shadow-md">
            <CardContent className="p-6 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeSession.status === 'active' && (
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
                      </span>
                    )}
                    {activeSession.status === 'paused' && (
                      <span className="h-3 w-3 rounded-full bg-amber-500 inline-block" />
                    )}
                    {activeSession.status === 'waiting' && (
                      <span className="h-3 w-3 rounded-full bg-blue-500 inline-block" />
                    )}

                    <Badge
                      variant={
                        activeSession.status === 'active'
                          ? 'success'
                          : activeSession.status === 'paused'
                          ? 'warning'
                          : 'teal'
                      }
                    >
                      {activeSession.status === 'active'
                        ? 'LIVE ASSESSMENT ACTIVE'
                        : activeSession.status === 'paused'
                        ? 'SESSION PAUSED'
                        : 'WAITING ROOM OPEN'}
                    </Badge>

                    <Badge variant="navy">
                      {activeSession.mode === 'teacher_paced'
                        ? 'Teacher-Paced'
                        : activeSession.mode === 'practice'
                        ? 'Practice Mode'
                        : 'Student-Paced'}
                    </Badge>

                    {activeSession.require_waiting_room && (
                      <Badge variant="outline" className="border-amber-300 text-amber-700 dark:text-amber-300">
                        Waiting Room Gate
                      </Badge>
                    )}
                  </div>

                  <h3 className="text-xl font-bold text-navy-950 dark:text-white">
                    {activeSession.quiz_title || activeQuizForSession?.title || 'Interactive Assessment'}
                  </h3>
                  <p className="text-sm text-navy-600 dark:text-navy-300">
                    Room is active. Students can connect with PIN or direct link.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                  {/* Live Session Countdown Timer */}
                  <div
                    data-testid="teacher-session-timer"
                    className={`rounded-xl px-4 py-2 text-center shadow-sm border transition-colors ${
                      activeSession.status === 'paused'
                        ? 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                        : activeSession.expires_at && sessionTimeLeftSeconds !== null && sessionTimeLeftSeconds <= 60
                        ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 animate-pulse'
                        : activeSession.expires_at && sessionTimeLeftSeconds !== null && sessionTimeLeftSeconds <= 300
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                        : 'bg-white dark:bg-navy-950 border-brand-200 dark:border-brand-800 text-navy-900 dark:text-white'
                    }`}
                  >
                    <span className="text-[10px] uppercase font-semibold opacity-75 block tracking-wider">
                      {activeSession.status === 'paused'
                        ? 'TIME PAUSED'
                        : activeSession.status === 'waiting'
                        ? 'READY DURATION'
                        : 'TIME REMAINING'}
                    </span>
                    <div className="flex items-center justify-center gap-1.5 mt-0.5">
                      <Clock className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                      <span className="text-xl sm:text-2xl font-mono font-extrabold tabular-nums">
                        {activeSession.expires_at && sessionTimeLeftSeconds !== null
                          ? formatSessionCountdown(sessionTimeLeftSeconds)
                          : 'Untimed'}
                      </span>
                    </div>
                  </div>

                  {/* Room PIN Pill */}
                  <div className="bg-white dark:bg-navy-950 border border-brand-200 dark:border-brand-800 rounded-xl px-4 py-2 text-center shadow-sm">
                    <span className="text-[10px] uppercase font-semibold text-navy-400 block tracking-wider">
                      ROOM PIN
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl font-mono font-extrabold text-brand-600 dark:text-brand-400">
                        {activeSession.room_code}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyRoom}
                        title="Copy room code"
                        className="p-1 rounded hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-500 transition-colors"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    {activeSession.status === 'waiting' && (
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => handleUpdateStatus('active')}
                        leftIcon={<Play className="h-4 w-4" />}
                      >
                        Start Assessment
                      </Button>
                    )}

                    {activeSession.status === 'active' && (
                      <Button
                        variant="outline"
                        size="md"
                        onClick={() => handleUpdateStatus('paused')}
                        leftIcon={<Pause className="h-4 w-4" />}
                      >
                        Pause Session
                      </Button>
                    )}

                    {activeSession.status === 'paused' && (
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => handleUpdateStatus('active')}
                        leftIcon={<Play className="h-4 w-4" />}
                      >
                        Resume Session
                      </Button>
                    )}

                    <Button
                      variant="danger"
                      size="md"
                      onClick={() => {
                        if (
                          window.confirm(
                            'Are you sure you want to end this live assessment? Students will be locked out and attempts finalized.'
                          )
                        ) {
                          handleUpdateStatus('completed');
                        }
                      }}
                      leftIcon={<Square className="h-4 w-4" />}
                    >
                      End Activity
                    </Button>

                    <Link to={`/results/${activeSession.id}`}>
                      <Button variant="secondary" size="md" leftIcon={<BarChart3 className="h-4 w-4" />}>
                        Live Matrix
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>

              {copiedCode && (
                <p className="text-xs text-brand-600 dark:text-brand-400 font-medium">
                  ✓ Room code copied to clipboard! Share with students.
                </p>
              )}

              {/* Teacher-Paced Step Controller */}
              {activeSession.mode === 'teacher_paced' && (
                <div className="p-4 rounded-xl bg-white dark:bg-navy-950 border border-brand-200 dark:border-brand-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                        Teacher-Paced Active Controller
                      </span>
                      <p className="text-sm font-semibold text-navy-900 dark:text-white">
                        Question {activeSession.current_question_index + 1} of {totalQuestionsInSession}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activeSession.current_question_index === 0}
                        onClick={() => handleAdvanceQuestion('prev')}
                        leftIcon={<ChevronLeft className="h-4 w-4" />}
                      >
                        Prev Question
                      </Button>
                      <span className="font-mono text-xs font-bold px-2 py-1 bg-navy-100 dark:bg-navy-800 rounded">
                        Q{activeSession.current_question_index + 1} / Q{totalQuestionsInSession}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={activeSession.current_question_index >= totalQuestionsInSession - 1}
                        onClick={() => handleAdvanceQuestion('next')}
                        rightIcon={<ChevronRight className="h-4 w-4" />}
                      >
                        Next Question
                      </Button>
                    </div>
                  </div>

                  {currentQuestionPrompt && (
                    <div className="p-3 bg-navy-50 dark:bg-navy-900 rounded-lg text-xs text-navy-700 dark:text-navy-300 font-medium border border-navy-100 dark:border-navy-800">
                      <span className="font-bold text-navy-900 dark:text-white mr-1">Current Question:</span>
                      {currentQuestionPrompt}
                    </div>
                  )}
                </div>
              )}

              {/* Participants & Waiting Room Banner */}
              <div className="pt-2 border-t border-navy-100 dark:border-navy-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-navy-600 dark:text-navy-300">
                  <span className="flex items-center gap-1 font-semibold">
                    <Users className="h-4 w-4 text-brand-500" />
                    {approvedParticipants.length} Connected Testing
                  </span>
                  {pendingParticipants.length > 0 && (
                    <Badge variant="warning" size="sm">
                      {pendingParticipants.length} Waiting in Lobby
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {pendingParticipants.length > 0 && (
                    <Button variant="outline" size="sm" onClick={handleApproveAll} leftIcon={<UserCheck className="h-3.5 w-3.5" />}>
                      Admit All ({pendingParticipants.length})
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowParticipantsList(!showParticipantsList)}
                    className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    {showParticipantsList ? 'Hide Participant Roster' : 'Manage Participants & Lobby'} &rarr;
                  </button>
                </div>
              </div>

              {/* Collapsible Participant List & Waiting Room Review */}
              {showParticipantsList && (
                <div className="p-4 rounded-xl bg-navy-50/50 dark:bg-navy-900/50 border border-navy-200 dark:border-navy-800 space-y-4">
                  {pendingParticipants.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldAlert className="h-4 w-4" />
                        Waiting Room Gate (Pending Approval)
                      </h5>
                      <div className="divide-y divide-navy-200 dark:divide-navy-800 bg-white dark:bg-navy-950 rounded-lg border border-navy-200 dark:border-navy-800 overflow-hidden">
                        {pendingParticipants.map((p) => (
                          <div key={p.id} className="p-3 flex items-center justify-between gap-4">
                            <div>
                              <p className="text-sm font-bold text-navy-900 dark:text-white">
                                {p.student_name}
                              </p>
                              <span className="text-[11px] text-navy-400">
                                Joined {new Date(p.joined_at).toLocaleTimeString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => handleApproveParticipant(p.id, true)}
                                leftIcon={<Check className="h-3.5 w-3.5" />}
                              >
                                Admit
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleApproveParticipant(p.id, false)}
                                leftIcon={<X className="h-3.5 w-3.5" />}
                              >
                                Decline
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <h5 className="text-xs font-bold text-navy-600 dark:text-navy-400 uppercase tracking-wider">
                      Connected Participants ({approvedParticipants.length})
                    </h5>
                    {approvedParticipants.length === 0 ? (
                      <p className="text-xs text-navy-400 py-2">No students have entered the room yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        {approvedParticipants.map((p) => (
                          <div
                            key={p.id}
                            className="p-2.5 rounded-lg bg-white dark:bg-navy-950 border border-navy-200 dark:border-navy-800 flex items-center justify-between text-xs"
                          >
                            <span className="font-semibold text-navy-800 dark:text-navy-200 truncate">
                              {p.student_name}
                            </span>
                            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          /* Empty / Launch Ready Banner */
          <Card className="border-dashed border-2 border-navy-200 dark:border-navy-800">
            <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="navy">STANDBY</Badge>
                  <span className="text-xs text-navy-500">No active sessions.</span>
                </div>
                <h4 className="text-base font-bold text-navy-900 dark:text-white">
                  Ready to test your classroom in real time?
                </h4>
                <p className="text-xs text-navy-500 max-w-xl">
                  Create a room code your students can use from the platform join page. Choose between student-paced, teacher-controlled or practice modes.
                </p>
              </div>
              <Button
                variant="primary"
                size="md"
                onClick={() => handleOpenLaunchModal()}
                leftIcon={<Radio className="h-4 w-4" />}
              >
                Launch Live Assessment
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Metric Cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-600 dark:from-brand-950 dark:to-brand-900/60 dark:text-brand-400 border border-brand-200/80 dark:border-brand-800 flex items-center justify-center sm:h-12 sm:w-12">
                <FileQuestion className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Total Quizzes
                </p>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-0.5">
                  {quizzes.length}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-teal-50 to-teal-100/80 text-teal-600 dark:from-teal-950 dark:to-teal-900/60 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800 flex items-center justify-center sm:h-12 sm:w-12">
                <Users className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Enrolled Students
                </p>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-0.5">
                  {classes.reduce((acc, c) => acc + (c.student_count || 0), 0)}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-navy-50 to-navy-100 text-navy-800 dark:from-navy-800 dark:to-navy-900 dark:text-navy-200 border border-navy-200/80 dark:border-navy-700 flex items-center justify-center sm:h-12 sm:w-12">
                <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Active Banks
                </p>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-0.5">
                  {banksCount}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-emerald-50 to-emerald-100/80 text-emerald-600 dark:from-emerald-950 dark:to-emerald-900/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-center sm:h-12 sm:w-12">
                <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Completed Attempts
                </p>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-0.5">
                  {completedAttemptsCount}
                </h4>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quizzes Management with Active / Archived Tabs */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-navy-200/80 dark:border-navy-800 pb-3">
            <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-navy-100/80 dark:bg-navy-900 border border-navy-200/70 dark:border-navy-800">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`min-h-10 px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                  activeTab === 'active'
                    ? 'btn-3d-primary text-white'
                    : 'text-navy-600 dark:text-navy-400 hover:text-navy-950 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">Active ({quizzes.filter((q) => !q.is_archived).length})</span>
                <span className="hidden sm:inline">Active Quizzes ({quizzes.filter((q) => !q.is_archived).length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('archived')}
                className={`min-h-10 px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all ${
                  activeTab === 'archived'
                    ? 'btn-3d-primary text-white'
                    : 'text-navy-600 dark:text-navy-400 hover:text-navy-950 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">Archived ({quizzes.filter((q) => q.is_archived).length})</span>
                <span className="hidden sm:inline">Archived Quizzes ({quizzes.filter((q) => q.is_archived).length})</span>
              </button>
            </div>

            <Link to="/quizzes/new">
              <Button variant="outline" size="sm" leftIcon={<PlusCircle className="h-3.5 w-3.5" />}>
                Create New Assessment
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {filteredQuizzes.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-navy-200 dark:border-navy-800 rounded-2xl text-navy-500">
                <FileQuestion className="h-10 w-10 mx-auto text-navy-400 mb-2" />
                <p className="font-semibold text-navy-800 dark:text-navy-200">
                  {quizzes.length === 0
                    ? "You haven't created any quizzes yet."
                    : activeTab === 'active'
                    ? 'No active assessments'
                    : 'No archived assessments'}
                </p>
                <p className="text-xs text-navy-400 mt-1">
                  {quizzes.length === 0
                    ? 'Build your first assessment with automated server grading.'
                    : activeTab === 'active'
                    ? 'Create your first quiz or duplicate one to get started.'
                    : 'Archived quizzes will appear here.'}
                </p>
                {quizzes.length === 0 && (
                  <div className="pt-3">
                    <Link to="/quizzes/new">
                      <Button variant="primary" size="sm" leftIcon={<PlusCircle className="h-4 w-4" />}>
                        Create Quiz
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              filteredQuizzes.map((quiz) => (
                <Card key={quiz.id} hoverEffect>
                  <CardContent className="p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold text-navy-900 dark:text-white">
                          {quiz.title}
                        </h4>
                        <Badge variant={quiz.is_published ? 'success' : 'warning'}>
                          {quiz.is_published ? 'Published' : 'Draft'}
                        </Badge>
                        <Badge variant="navy">{quiz.topic || 'General'}</Badge>
                        <Badge variant="outline">{quiz.difficulty}</Badge>
                      </div>
                      <p className="text-sm text-navy-600 dark:text-navy-400 line-clamp-1">
                        {quiz.description || 'No description provided.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-navy-500 pt-1">
                        <span className="flex items-center gap-1">
                          <FileQuestion className="h-3.5 w-3.5" />
                          {quiz.question_count ?? quiz.questions?.length ?? 0} Questions
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {quiz.time_limit_minutes ? `${quiz.time_limit_minutes} Mins` : 'Untimed'}
                        </span>
                        <span>Pass Benchmark: {quiz.passing_score}%</span>
                        {quiz.available_from && (
                          <span className="text-brand-600 font-medium">
                            Starts: {new Date(quiz.available_from).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 self-start md:self-center shrink-0">
                      {/* Launch Live Room directly for this quiz */}
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleOpenLaunchModal(quiz)}
                        leftIcon={<Zap className="h-3.5 w-3.5" />}
                      >
                        Launch Live
                      </Button>

                      <Link to={`/quizzes/${quiz.id}/edit`}>
                        <Button variant="outline" size="sm">
                          Edit
                        </Button>
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleTogglePublish(quiz)}
                        title={quiz.is_published ? 'Unpublish (make draft)' : 'Publish to Students'}
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-600 dark:text-navy-300"
                      >
                        {quiz.is_published ? (
                          <Globe className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Lock className="h-4 w-4 text-amber-500" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicate(quiz.id)}
                        title="Duplicate Assessment"
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-600 dark:text-navy-300"
                      >
                        <Copy className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleArchive(quiz)}
                        title={quiz.is_archived ? 'Restore from Archive' : 'Archive Assessment'}
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-600 dark:text-navy-300"
                      >
                        {quiz.is_archived ? (
                          <ArchiveRestore className="h-4 w-4 text-brand-600" />
                        ) : (
                          <Archive className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(quiz.id, quiz.title)}
                        title="Delete Assessment"
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-navy-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>

                      <Link to="/exam">
                        <Button variant="secondary" size="sm" leftIcon={<Play className="h-3.5 w-3.5" />}>
                          Preview
                        </Button>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>

        {/* Class Overview */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-navy-950 dark:text-white">Class Roster</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCreateClassModal(true)}
              leftIcon={<PlusCircle className="h-3.5 w-3.5" />}
            >
              Create Class
            </Button>
          </div>

          {classes.length === 0 ? (
            <div className="text-center py-10 border-2 border-dashed border-navy-200 dark:border-navy-800 rounded-2xl p-6 space-y-3">
              <Users className="h-10 w-10 mx-auto text-navy-400" />
              <p className="font-semibold text-navy-800 dark:text-navy-200">
                No classes created yet.
              </p>
              <p className="text-xs text-navy-400 max-w-sm mx-auto">
                Organize your students into classes to assign targeted assessments and monitor group mastery.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowCreateClassModal(true)}
                leftIcon={<PlusCircle className="h-4 w-4" />}
              >
                Create Class
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {classes.map((cls) => (
                <Card key={cls.id}>
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="font-bold text-navy-900 dark:text-white">{cls.name}</h4>
                        <p className="text-xs text-navy-500">{cls.section || 'General'}</p>
                      </div>
                      <Badge variant="teal">Join PIN: {cls.join_code}</Badge>
                    </div>
                    <p className="text-xs text-navy-600 dark:text-navy-400">
                      {cls.description || 'No description provided.'}
                    </p>
                    <div className="pt-2 border-t border-navy-100 dark:border-navy-800 flex items-center justify-between text-xs text-navy-500">
                      <span>{cls.student_count} Enrolled Students</span>
                      <span className="text-brand-600 dark:text-brand-400 font-medium">
                        Active Group
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Launch Live Assessment Modal — Native Mobile Bottom-Sheet with Pinned Footer */}
      <Modal
        isOpen={showLaunchModal}
        onClose={() => setShowLaunchModal(false)}
        title="Launch Live Assessment Room"
        description="Host a real-time testing session for students with room code"
        maxWidth="xl"
        footer={
          <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="flex-1 sm:flex-initial"
              onClick={() => setShowLaunchModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="launch-assessment-form"
              variant="primary"
              size="md"
              className="flex-1 sm:flex-initial"
              isLoading={launchLoading}
              leftIcon={<Zap className="h-4 w-4" />}
            >
              Launch Room Now
            </Button>
          </div>
        }
      >
        <form id="launch-assessment-form" onSubmit={handleLaunchSubmit} className="space-y-4 sm:space-y-5">
          {/* Quiz Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
              Select Assessment
            </label>
            <select
              value={launchQuizId}
              onChange={(e) => {
                const nextQuizId = e.target.value;
                setLaunchQuizId(nextQuizId);
                const pickedQuiz = quizzes.find((q) => q.id === nextQuizId);
                if (pickedQuiz) {
                  setLaunchDuration(pickedQuiz.time_limit_minutes ?? 20);
                }
              }}
              className="input-3d w-full px-3.5 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm font-semibold text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {quizzes.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title} ({q.question_count ?? q.questions?.length ?? 0} Qs • {q.difficulty})
                </option>
              ))}
            </select>
          </div>

          {/* Assessment Mode */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
              Assessment Flow Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div
                onClick={() => setLaunchMode('student_paced')}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  launchMode === 'student_paced'
                    ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/50 ring-1 ring-brand-500 shadow-[0_2px_0_0_#0d9488]'
                    : 'border-navy-200 dark:border-navy-800 hover:border-navy-300 bg-white dark:bg-navy-950/60'
                }`}
              >
                <div className="font-bold text-xs text-navy-900 dark:text-white">
                  Student-Paced
                </div>
                <p className="text-[11px] text-navy-500 mt-0.5 leading-snug">
                  Students advance at their own pace. Full navigation allowed.
                </p>
              </div>

              <div
                onClick={() => setLaunchMode('teacher_paced')}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  launchMode === 'teacher_paced'
                    ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/50 ring-1 ring-brand-500 shadow-[0_2px_0_0_#0d9488]'
                    : 'border-navy-200 dark:border-navy-800 hover:border-navy-300 bg-white dark:bg-navy-950/60'
                }`}
              >
                <div className="font-bold text-xs text-navy-900 dark:text-white">
                  Teacher-Paced
                </div>
                <p className="text-[11px] text-navy-500 mt-0.5 leading-snug">
                  Instructor controls question transitions for all connected students.
                </p>
              </div>

              <div
                onClick={() => setLaunchMode('practice')}
                className={`p-3 rounded-xl border cursor-pointer transition-all ${
                  launchMode === 'practice'
                    ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/50 ring-1 ring-brand-500 shadow-[0_2px_0_0_#0d9488]'
                    : 'border-navy-200 dark:border-navy-800 hover:border-navy-300 bg-white dark:bg-navy-950/60'
                }`}
              >
                <div className="font-bold text-xs text-navy-900 dark:text-white">Practice</div>
                <p className="text-[11px] text-navy-500 mt-0.5 leading-snug">
                  Instant feedback and answers visible after each question.
                </p>
              </div>
            </div>
          </div>

          {/* Duration and Room PIN — 2 columns even on mobile for compact Android layout */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300 block">
                Time Limit (Mins)
              </label>
              <input
                type="number"
                min="0"
                max="180"
                value={launchDuration}
                onChange={(e) => setLaunchDuration(Number(e.target.value))}
                className="input-3d w-full px-3 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                placeholder="0 for untimed"
              />
              <span className="text-[10px] text-navy-400 block">0 = unlimited time</span>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300 block">
                Room Code
              </label>
              <input
                type="text"
                required
                minLength={4}
                maxLength={10}
                pattern="[A-Za-z0-9-]{4,10}"
                value={launchRoomCode}
                onChange={(e) => setLaunchRoomCode(e.target.value.toUpperCase())}
                placeholder="E.G. BIO-101"
                className="input-3d w-full px-3 py-2.5 font-mono font-bold tracking-wider uppercase rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm text-brand-600 dark:text-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <span className="text-[10px] text-navy-400 block">4–10 chars, unique</span>
            </div>
          </div>

          {/* Waiting Room Gate Toggle */}
          <div className="p-3 rounded-xl bg-navy-50 dark:bg-navy-950 border border-navy-200 dark:border-navy-800 flex items-start gap-3">
            <input
              type="checkbox"
              id="waitingRoomCheck"
              checked={launchWaitingRoom}
              onChange={(e) => setLaunchWaitingRoom(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-navy-300 text-brand-600 focus:ring-brand-500 shrink-0"
            />
            <label htmlFor="waitingRoomCheck" className="text-xs space-y-0.5 cursor-pointer">
              <span className="font-bold text-navy-900 dark:text-white block">
                Require Waiting Room Gate
              </span>
              <span className="text-navy-500 block leading-snug">
                Students wait in a lobby until you explicitly admit them.
              </span>
            </label>
          </div>
        </form>
      </Modal>

      {/* Create Class Modal — Native Mobile Bottom-Sheet with Pinned Footer */}
      <Modal
        isOpen={showCreateClassModal}
        onClose={() => setShowCreateClassModal(false)}
        title="Create New Class"
        description="Add a classroom roster group for your students"
        maxWidth="md"
        footer={
          <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="flex-1 sm:flex-initial"
              onClick={() => setShowCreateClassModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-class-form"
              variant="primary"
              size="md"
              className="flex-1 sm:flex-initial"
              isLoading={isCreatingClass}
              leftIcon={<PlusCircle className="h-4 w-4" />}
            >
              Create Class
            </Button>
          </div>
        }
      >
        <form id="create-class-form" onSubmit={handleCreateClass} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-navy-700 dark:text-navy-300 uppercase mb-1">
              Class Name *
            </label>
            <input
              type="text"
              required
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="e.g. Advanced Biology"
              className="input-3d w-full px-3 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-navy-700 dark:text-navy-300 uppercase mb-1">
              Section / Period (Optional)
            </label>
            <input
              type="text"
              value={newClassSection}
              onChange={(e) => setNewClassSection(e.target.value)}
              placeholder="e.g. Period 2 or Fall 2026"
              className="input-3d w-full px-3 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-navy-700 dark:text-navy-300 uppercase mb-1">
              Description (Optional)
            </label>
            <textarea
              value={newClassDescription}
              onChange={(e) => setNewClassDescription(e.target.value)}
              rows={3}
              placeholder="e.g. Cellular mechanics, molecular genetics, and biochemical pathways"
              className="input-3d w-full px-3 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </form>
      </Modal>
    </TeacherLayout>
  );
};
