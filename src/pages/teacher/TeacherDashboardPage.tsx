import React, { useState, useEffect, useCallback } from 'react';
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
import { quizService } from '../../services/quizService';
import { sessionService } from '../../services/sessionService';
import { classService } from '../../services/classService';
import { questionBankService } from '../../services/questionBankService';
import { useAuth } from '../../context/AuthContext';
import { Quiz, LiveSession, Participant, SessionMode, SessionStatus, ClassGroup } from '../../types';
import { supabase } from '../../lib/supabase';
import { deterministicShuffle } from '../../lib/deterministicShuffle';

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

  // Periodic refresh for active session participants
  useEffect(() => {
    if (!activeSession || activeSession.status === 'completed') return;

    const interval = setInterval(async () => {
      try {
        const updated = await sessionService.getSessionById(activeSession.id);
        if (updated) {
          setActiveSession(updated);
        }
        const parts = await sessionService.getSessionParticipants(activeSession.id);
        setParticipants(parts);
      } catch (err) {
        console.warn('Error polling session state:', err);
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [activeSession]);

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
      setLaunchDuration(targetQuiz.time_limit_minutes || 20);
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
        quizTitle: selectedQuiz?.title,
        mode: launchMode,
        durationMinutes: launchDuration > 0 ? launchDuration : undefined,
        requireWaitingRoom: launchWaitingRoom,
        roomCode: launchRoomCode,
        allowGuestJoin: true,
      });

      // Set to active immediately if waiting room is false, or keep in waiting state
      const activatedSession = await sessionService.updateSessionStatus(newSession.id, 'active');

      setActiveSession(activatedSession);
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
      setActiveSession(updated);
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
  const questionsInSessionOrder = activeQuizForSession?.questions
    ? activeQuizForSession.settings.shuffle_questions && activeSession
      ? deterministicShuffle(activeQuizForSession.questions, `${activeSession.id}:questions`)
      : activeQuizForSession.questions
    : [];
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
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="md"
              onClick={() => handleOpenLaunchModal()}
              leftIcon={<Radio className="h-4 w-4 text-brand-600" />}
            >
              Launch Live Assessment
            </Button>
            <Link to="/quizzes/new">
              <Button variant="primary" size="md" leftIcon={<PlusCircle className="h-4 w-4" />}>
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

                <div className="flex flex-wrap items-center gap-4">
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
                        aria-label="Copy room code"
                        className="p-1 rounded hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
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
          <Card>
              <CardContent className="flex flex-col items-start gap-2 p-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 flex items-center justify-center sm:h-12 sm:w-12">
                <FileQuestion className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Total Quizzes
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">
                  {quizzes.length}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card>
              <CardContent className="flex flex-col items-start gap-2 p-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400 flex items-center justify-center sm:h-12 sm:w-12">
                <Users className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Enrolled Students
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">
                  {classes.reduce((acc, c) => acc + (c.student_count || 0), 0)}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card>
              <CardContent className="flex flex-col items-start gap-2 p-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-navy-100 text-navy-800 dark:bg-navy-800 dark:text-navy-200 flex items-center justify-center sm:h-12 sm:w-12">
                <Sparkles className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Active Banks
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">
                  {banksCount}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card>
              <CardContent className="flex flex-col items-start gap-2 p-3 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="h-10 w-10 shrink-0 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 flex items-center justify-center sm:h-12 sm:w-12">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wide sm:text-xs sm:tracking-wider">
                  Completed Attempts
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">
                  {completedAttemptsCount}
                </h4>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quizzes Management with Active / Archived Tabs */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-navy-200 dark:border-navy-800 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`min-h-11 px-3 py-2 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === 'active'
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-navy-600 dark:text-navy-400 hover:bg-navy-100 dark:hover:bg-navy-800'
                }`}
              >
                <span className="sm:hidden">Active ({quizzes.filter((q) => !q.is_archived).length})</span>
                <span className="hidden sm:inline">Active Quizzes ({quizzes.filter((q) => !q.is_archived).length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('archived')}
                className={`min-h-11 px-3 py-2 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === 'archived'
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-navy-600 dark:text-navy-400 hover:bg-navy-100 dark:hover:bg-navy-800'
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
                        aria-label={quiz.is_published ? 'Unpublish assessment' : 'Publish assessment'}
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-600 dark:text-navy-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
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
                        aria-label={`Duplicate ${quiz.title}`}
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-600 dark:text-navy-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <Copy className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleArchive(quiz)}
                        title={quiz.is_archived ? 'Restore from Archive' : 'Archive Assessment'}
                        aria-label={quiz.is_archived ? `Restore ${quiz.title} from archive` : `Archive ${quiz.title}`}
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-600 dark:text-navy-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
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
                        aria-label={`Delete ${quiz.title}`}
                        className="p-2 rounded-lg border border-navy-200 dark:border-navy-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-navy-400 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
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

      {/* Launch Live Assessment Modal */}
      {showLaunchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-navy-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-navy-200 dark:border-navy-800 space-y-6">
            <div className="flex items-center justify-between border-b border-navy-100 dark:border-navy-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                  <Radio className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-950 dark:text-white">
                    Launch Live Assessment Room
                  </h3>
                  <p className="text-xs text-navy-500">
                    Host a real-time testing session for students with room code
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLaunchModal(false)}
                aria-label="Close launch assessment modal"
                className="p-1 rounded-lg hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-400 hover:text-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleLaunchSubmit} className="space-y-5">
              {/* Quiz Selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
                  Select Assessment
                </label>
                <select
                  value={launchQuizId}
                  onChange={(e) => setLaunchQuizId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm font-semibold text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {quizzes.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.title} ({q.question_count ?? q.questions?.length ?? 0} Qs • {q.difficulty})
                    </option>
                  ))}
                </select>
              </div>

              {/* Assessment Mode */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
                  Assessment Flow Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div
                    onClick={() => setLaunchMode('student_paced')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      launchMode === 'student_paced'
                        ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-1 ring-brand-500'
                        : 'border-navy-200 dark:border-navy-800 hover:border-navy-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-navy-900 dark:text-white">
                      Student-Paced
                    </div>
                    <p className="text-[11px] text-navy-500 mt-1">
                      Students advance at their own pace. Full navigation allowed.
                    </p>
                  </div>

                  <div
                    onClick={() => setLaunchMode('teacher_paced')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      launchMode === 'teacher_paced'
                        ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-1 ring-brand-500'
                        : 'border-navy-200 dark:border-navy-800 hover:border-navy-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-navy-900 dark:text-white">
                      Teacher-Paced
                    </div>
                    <p className="text-[11px] text-navy-500 mt-1">
                      Instructor controls question transitions for all connected students.
                    </p>
                  </div>

                  <div
                    onClick={() => setLaunchMode('practice')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      launchMode === 'practice'
                        ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/40 ring-1 ring-brand-500'
                        : 'border-navy-200 dark:border-navy-800 hover:border-navy-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-navy-900 dark:text-white">Practice</div>
                    <p className="text-[11px] text-navy-500 mt-1">
                      Instant feedback and answers visible after each question.
                    </p>
                  </div>
                </div>
              </div>

              {/* Duration and Room PIN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
                    Time Limit (Minutes)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="180"
                    value={launchDuration}
                    onChange={(e) => setLaunchDuration(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                    placeholder="0 for untimed"
                  />
                  <span className="text-[10px] text-navy-400">Set 0 for unlimited time</span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
                    Create Room Code
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      minLength={4}
                      maxLength={10}
                      pattern="[A-Za-z0-9-]{4,10}"
                      value={launchRoomCode}
                      onChange={(e) => setLaunchRoomCode(e.target.value.toUpperCase())}
                      placeholder="E.G. BIO-101"
                      className="w-full px-3.5 py-2.5 font-mono font-bold tracking-wider uppercase rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm text-brand-600 dark:text-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>
                  <span className="text-[10px] text-navy-400">Use 4–10 letters, numbers, or hyphens. Codes must be unique across the platform.</span>
                </div>
              </div>

              {/* Waiting Room Gate Toggle */}
              <div className="p-3.5 rounded-xl bg-navy-50 dark:bg-navy-950 border border-navy-200 dark:border-navy-800 flex items-start gap-3">
                <input
                  type="checkbox"
                  id="waitingRoomCheck"
                  checked={launchWaitingRoom}
                  onChange={(e) => setLaunchWaitingRoom(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <label htmlFor="waitingRoomCheck" className="text-xs space-y-0.5 cursor-pointer">
                  <span className="font-bold text-navy-900 dark:text-white block">
                    Require Waiting Room Gate
                  </span>
                  <span className="text-navy-500 block">
                    Students will wait in a lobby until you explicitly admit them into the assessment.
                  </span>
                </label>
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => setShowLaunchModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={launchLoading}
                  leftIcon={<Zap className="h-4 w-4" />}
                >
                  Launch Room Now
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Class Modal */}
      {showCreateClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/70 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-navy-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-navy-200 dark:border-navy-800 space-y-5">
            <div className="flex items-center justify-between border-b border-navy-100 dark:border-navy-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-950 dark:text-white">
                    Create New Class
                  </h3>
                  <p className="text-xs text-navy-500">
                    Add a classroom roster group for your students
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateClassModal(false)}
                aria-label="Close create class modal"
                className="p-1 rounded-lg hover:bg-navy-100 dark:hover:bg-navy-800 text-navy-400 hover:text-navy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateClass} className="space-y-4">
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
                  className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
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
                  className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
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
                  className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={() => setShowCreateClassModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isCreatingClass}
                  leftIcon={<PlusCircle className="h-4 w-4" />}
                >
                  Create Class
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </TeacherLayout>
  );
};
