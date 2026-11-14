import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Award,
  Download,
  Printer,
  ArrowLeft,
  Eye,
  EyeOff,
  Search,
  Check,
  BarChart3,
  Lock,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { analyticsService } from '../../services/analyticsService';
import { quizService } from '../../services/quizService';
import { useAuth } from '../../context/AuthContext';
import {
  SessionAnalytics,
  Quiz,
  Question,
  StudentMatrixAnswerCell,
} from '../../types';

export const ResultsPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { profile } = useAuth();
  const isTeacherUser = profile?.role === 'teacher' || profile?.role === 'admin';

  const [viewMode, setViewMode] = useState<'teacher' | 'student'>(
    isTeacherUser ? 'teacher' : 'student'
  );
  const [analytics, setAnalytics] = useState<SessionAnalytics | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [loading, setLoading] = useState(true);

  // Teacher Matrix View States
  const [anonymizeNames, setAnonymizeNames] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterPassStatus, setFilterPassStatus] = useState<'all' | 'passed' | 'review'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Student Scorecard Selector
  const [selectedStudentIndex, setSelectedStudentIndex] = useState(0);

  // Manual Grading Modal State
  const [gradingModalData, setGradingModalData] = useState<{
    studentName: string;
    question: Question;
    answer: StudentMatrixAnswerCell;
  } | null>(null);
  const [manualScoreInput, setManualScoreInput] = useState<number>(0);
  const [manualFeedbackInput, setManualFeedbackInput] = useState<string>('');
  const [isSavingScore, setIsSavingScore] = useState(false);

  const loadData = useCallback(async () => {
    if (!sessionId || sessionId === 'demo-session') {
      setLoading(false);
      setAnalytics(null);
      return;
    }
    setLoading(true);
    try {
      const data = await analyticsService.getSessionAnalytics(sessionId);
      setAnalytics(data);

      const foundQuiz = await quizService.getQuizById(data.quiz_id);
      if (foundQuiz) {
        setQuiz(foundQuiz);
      }
    } catch (err) {
      console.warn('Failed to load session analytics:', err);
      setAnalytics(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleExportCsv = () => {
    if (!analytics || !quiz) return;
    const csvContent = analyticsService.exportResultsToCsv(analytics, quiz);
    const filename = `QuizSphere-Results-${analytics.room_code}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    analyticsService.downloadCsv(filename, csvContent);
    showToast('✓ CSV report downloaded successfully!');
  };

  const handleToggleRelease = async () => {
    if (!analytics) return;
    const currentlyReleased = analytics.matrix.some((m) => m.is_released_to_student);
    const nextState = !currentlyReleased;
    await analyticsService.releaseSessionResults(analytics.session_id, nextState);
    await loadData();
    showToast(
      nextState
        ? '✓ Official grades and feedback are now RELEASED to students.'
        : '🔒 Results are now WITHHELD from students.'
    );
  };

  const handleOpenGradingModal = (
    studentName: string,
    question: Question,
    answer: StudentMatrixAnswerCell
  ) => {
    setGradingModalData({ studentName, question, answer });
    setManualScoreInput(answer.manual_score !== undefined ? answer.manual_score : answer.score_awarded);
    setManualFeedbackInput(answer.manual_feedback || '');
  };

  const handleSaveManualScore = async () => {
    if (!gradingModalData) return;
    setIsSavingScore(true);
    try {
      await analyticsService.overrideAnswerScore(
        gradingModalData.answer.answer_id,
        manualScoreInput,
        manualFeedbackInput
      );
      await loadData();
      showToast(
        `✓ Score updated to ${manualScoreInput} pts for ${gradingModalData.studentName}`
      );
      setGradingModalData(null);
    } catch (err) {
      alert(`Error updating manual score: ${(err as Error).message}`);
    } finally {
      setIsSavingScore(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-50/50 dark:bg-navy-950 flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="h-8 w-8 text-brand-600 animate-spin mb-3" />
        <p className="text-sm font-semibold text-navy-700 dark:text-navy-300">
          Calculating classroom telemetry and matrix...
        </p>
      </div>
    );
  }

  if (!analytics || !quiz) {
    return (
      <div className="min-h-screen bg-navy-50/50 dark:bg-navy-950 flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full p-8 rounded-2xl bg-white dark:bg-navy-900 border border-navy-200 dark:border-navy-800 shadow-xl space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto">
            <BarChart3 className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-navy-900 dark:text-white">
            No results available yet.
          </h2>
          <p className="text-sm text-navy-500 dark:text-navy-400">
            There are no evaluation marks or assessment submissions recorded for this session.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link to="/dashboard">
              <Button variant="primary" size="md">
                Go to Dashboard
              </Button>
            </Link>
            <Link to="/join">
              <Button variant="outline" size="md">
                Join a Room
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Filter student rows for matrix
  const filteredMatrix = analytics.matrix.filter((row) => {
    const matchesQuery = row.student_name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesQuery) return false;
    if (filterPassStatus === 'passed') return row.passed;
    if (filterPassStatus === 'review') return !row.passed;
    return true;
  });

  const selectedStudent = analytics.matrix[selectedStudentIndex] || analytics.matrix[0];
  const isResultsReleased = analytics.matrix.some((r) => r.is_released_to_student);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 p-4 rounded-xl bg-navy-900 text-white dark:bg-white dark:text-navy-950 text-xs font-bold shadow-2xl flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header & View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <Link to="/dashboard">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
            Back to Command Center
          </Button>
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          {/* View Mode Toggle */}
          <div className="flex w-full flex-col items-stretch gap-1 p-1 rounded-xl bg-navy-100 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 text-xs font-semibold sm:w-auto sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => setViewMode('teacher')}
              className={`min-h-11 w-full px-3 py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1.5 sm:w-auto sm:px-3.5 ${
                viewMode === 'teacher'
                  ? 'bg-white dark:bg-navy-800 text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-navy-600 dark:text-navy-400'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Teacher Live Matrix &amp; Analytics
            </button>
            <button
              type="button"
              onClick={() => setViewMode('student')}
              className={`min-h-11 w-full px-3 py-1.5 rounded-lg transition-colors flex items-center justify-center gap-1.5 sm:w-auto sm:px-3.5 ${
                viewMode === 'student'
                  ? 'bg-white dark:bg-navy-800 text-brand-700 dark:text-brand-300 shadow-sm'
                  : 'text-navy-600 dark:text-navy-400'
              }`}
            >
              <Award className="h-3.5 w-3.5" />
              Individual Student Scorecard
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            leftIcon={<Printer className="h-4 w-4" />}
          >
            Print Report
          </Button>
        </div>
      </div>

      {/* Printable Report Header */}
      <div className="hidden print:block border-b pb-4 mb-6">
        <h1 className="text-2xl font-bold">QuizSphere Assessment Report</h1>
        <p className="text-sm text-gray-600">
          Quiz: {analytics.quiz_title} • Room: {analytics.room_code} • Date: {new Date().toLocaleDateString()}
        </p>
      </div>

      {viewMode === 'teacher' ? (
        /* ========================================================================= */
        /* TEACHER LIVE MATRIX & CLASS ANALYTICS VIEW                                */
        /* ========================================================================= */
        <div className="space-y-8">
          {/* Header & Controls Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 card-3d p-6">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="teal">ROOM {analytics.room_code}</Badge>
                <Badge variant={isResultsReleased ? 'success' : 'warning'}>
                  {isResultsReleased ? 'Results Released' : 'Results Withheld'}
                </Badge>
              </div>
              <h2 className="text-2xl font-black tracking-tight text-navy-950 dark:text-white">
                {analytics.quiz_title}
              </h2>
              <p className="text-xs text-navy-500">
                {analytics.total_submissions} of {analytics.total_participants} students submitted • Passing Benchmark: {analytics.passing_score}%
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Release / Withhold Toggle Button */}
              <Button
                variant={isResultsReleased ? 'secondary' : 'primary'}
                size="md"
                onClick={handleToggleRelease}
                leftIcon={isResultsReleased ? <Lock className="h-4 w-4 text-amber-400" /> : <Sparkles className="h-4 w-4" />}
              >
                {isResultsReleased ? 'Withhold Results from Students' : 'Release Results to Students'}
              </Button>

              {/* Anonymize Names Toggle for Projector display */}
              <Button
                variant="outline"
                size="md"
                onClick={() => setAnonymizeNames(!anonymizeNames)}
                leftIcon={anonymizeNames ? <Eye className="h-4 w-4 text-brand-600" /> : <EyeOff className="h-4 w-4" />}
              >
                {anonymizeNames ? 'Show Names' : 'Projector Mode (Hide Names)'}
              </Button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
            <Card hoverEffect>
              <CardContent className="p-5">
                <span className="text-xs font-bold text-navy-500 uppercase tracking-wider">
                  Class Average
                </span>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-1">
                  {analytics.class_average_percentage}%
                </h4>
                <p className="text-xs text-emerald-600 mt-1 font-semibold">
                  Median: {analytics.median_percentage}%
                </p>
              </CardContent>
            </Card>

            <Card hoverEffect>
              <CardContent className="p-5">
                <span className="text-xs font-bold text-navy-500 uppercase tracking-wider">
                  Pass Rate
                </span>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-1">
                  {analytics.pass_rate_percentage}%
                </h4>
                <p className="text-xs text-navy-500 mt-1">
                  Benchmark: &ge; {analytics.passing_score}%
                </p>
              </CardContent>
            </Card>

            <Card hoverEffect>
              <CardContent className="p-5">
                <span className="text-xs font-bold text-navy-500 uppercase tracking-wider">
                  Score Range
                </span>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-1">
                  {analytics.lowest_score}% – {analytics.highest_score}%
                </h4>
                <p className="text-xs text-navy-500 mt-1">
                  Spread: {Math.round((analytics.highest_score - analytics.lowest_score) * 10) / 10}%
                </p>
              </CardContent>
            </Card>

            <Card hoverEffect>
              <CardContent className="p-5">
                <span className="text-xs font-bold text-navy-500 uppercase tracking-wider">
                  Submissions
                </span>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-1">
                  {analytics.total_submissions} / {analytics.total_participants}
                </h4>
                <p className="text-xs text-navy-500 mt-1">
                  {analytics.total_participants > 0
                    ? Math.round((analytics.total_submissions / analytics.total_participants) * 100)
                    : 0}% Completion
                </p>
              </CardContent>
            </Card>

            <Card hoverEffect>
              <CardContent className="p-5">
                <span className="text-xs font-bold text-navy-500 uppercase tracking-wider">
                  Avg. Time Taken
                </span>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-1">
                  {Math.floor(analytics.average_duration_seconds / 60)}m {analytics.average_duration_seconds % 60}s
                </h4>
                <p className="text-xs text-navy-500 mt-1">
                  Timed Assessment
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Socrative-style Live Student Response Matrix Table */}
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-navy-100 dark:border-navy-800">
              <div>
                <CardTitle>Live Student Response Matrix</CardTitle>
                <p className="text-xs text-navy-500 mt-0.5">
                  Click any student answer cell to view student response, rubric, or manually adjust score.
                </p>
              </div>

              {/* Matrix Search & Filters */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="h-4 w-4 absolute left-3 top-2.5 text-navy-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student..."
                    className="pl-9 pr-3 py-1.5 text-xs rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-navy-100 dark:bg-navy-900 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setFilterPassStatus('all')}
                    className={`px-2.5 py-1 rounded-md ${
                      filterPassStatus === 'all'
                        ? 'bg-white dark:bg-navy-800 font-bold shadow-sm'
                        : 'text-navy-500'
                    }`}
                  >
                    All ({analytics.matrix.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPassStatus('passed')}
                    className={`px-2.5 py-1 rounded-md ${
                      filterPassStatus === 'passed'
                        ? 'bg-white dark:bg-navy-800 font-bold text-emerald-600 shadow-sm'
                        : 'text-navy-500'
                    }`}
                  >
                    Passed
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPassStatus('review')}
                    className={`px-2.5 py-1 rounded-md ${
                      filterPassStatus === 'review'
                        ? 'bg-white dark:bg-navy-800 font-bold text-amber-600 shadow-sm'
                        : 'text-navy-500'
                    }`}
                  >
                    Needs Review
                  </button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-navy-50 dark:bg-navy-900 text-[11px] font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4 min-w-44">Student Name</th>
                    {quiz.questions?.map((q, idx) => (
                      <th
                        key={q.id}
                        className="py-3 px-2 text-center min-w-16"
                        title={q.prompt}
                      >
                        Q{idx + 1}
                        <span className="block text-[9px] font-normal lowercase text-navy-400">
                          {q.marks} pts
                        </span>
                      </th>
                    ))}
                    <th className="py-3 px-3 text-center min-w-20">Time</th>
                    <th className="py-3 px-4 text-right min-w-24">Total Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-800 font-medium">
                  {filteredMatrix.length === 0 ? (
                    <tr>
                      <td
                        colSpan={(quiz.questions?.length || 0) + 3}
                        className="py-8 text-center text-navy-400"
                      >
                        No students matching the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMatrix.map((row, rIdx) => {
                      const displayName = anonymizeNames
                        ? `Student ${rIdx + 1}`
                        : row.student_name;
                      const timeStr = row.duration_seconds
                        ? `${Math.floor(row.duration_seconds / 60)}m ${row.duration_seconds % 60}s`
                        : 'Active';

                      return (
                        <tr
                          key={row.attempt_id || row.participant_id}
                          className="hover:bg-navy-50/60 dark:hover:bg-navy-900/40 transition-colors"
                        >
                          <td className="py-3 px-4 font-bold text-navy-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span>{displayName}{row.attempt_number ? ` · Attempt ${row.attempt_number}` : ''}</span>
                              <Badge
                                variant={row.passed ? 'success' : 'danger'}
                                size="sm"
                              >
                                {row.passed ? 'Pass' : 'Below threshold'}
                              </Badge>
                            </div>
                          </td>

                          {quiz.questions?.map((q) => {
                            const ans = row.answers[q.id];
                            const isCorrect = ans?.is_correct;
                            const isPartial = ans?.is_partial;
                            const isUnanswered = ans ? ans.is_unanswered : true;
                            const isManual = ans?.is_manually_graded;

                            let pillColor = 'bg-slate-100 text-slate-500 dark:bg-slate-800';
                            let symbol = '-';

                            if (!isUnanswered) {
                              if (isCorrect) {
                                pillColor = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300';
                                symbol = '✓';
                              } else if (isPartial) {
                                pillColor = 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300';
                                symbol = '½';
                              } else {
                                pillColor = 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300';
                                symbol = '✗';
                              }
                            }

                            return (
                              <td key={q.id} className="py-3 px-2 text-center">
                                <button
                                  type="button"
                                  onClick={() => ans && handleOpenGradingModal(displayName, q, ans)}
                                  title={`Click to inspect or manually grade Q: ${q.prompt}`}
                                  className={`px-2 py-1 rounded-lg text-xs font-bold transition-transform hover:scale-110 relative inline-flex items-center gap-1 ${pillColor}`}
                                >
                                  <span>{symbol}</span>
                                  <span className="text-[10px] font-mono opacity-80">
                                    {ans?.score_awarded ?? 0}
                                  </span>
                                  {isManual && (
                                    <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-blue-500" title="Manually graded" />
                                  )}
                                </button>
                              </td>
                            );
                          })}

                          <td className="py-3 px-3 text-center text-navy-500 font-mono text-[11px]">
                            {timeStr}
                          </td>

                          <td className="py-3 px-4 text-right">
                            <span className="font-extrabold text-brand-600 dark:text-brand-400 block text-sm">
                              {row.percentage}%
                            </span>
                            <span className="text-[10px] text-navy-400">
                              {row.total_score} / {row.max_possible_score} pts
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Pedagogical Analytics: Score Distribution & Question Accuracy */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Score Distribution */}
            <Card>
              <CardHeader>
                <CardTitle>Score Distribution</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {analytics.score_distribution.map((bucket) => (
                  <div key={bucket.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-navy-800 dark:text-navy-200">{bucket.label}</span>
                      <span className="text-navy-500">
                        {bucket.count} students ({bucket.percentage}%)
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-full bg-navy-100 dark:bg-navy-800 overflow-hidden">
                      <div
                        className="h-full bg-brand-500 transition-all rounded-full"
                        style={{ width: `${bucket.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Question Accuracy & Frequently Missed Items */}
            <Card>
              <CardHeader>
                <CardTitle>Question Performance &amp; Difficulty</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {analytics.question_accuracies.map((qa) => (
                  <div
                    key={qa.question_id}
                    className="p-3 rounded-xl border border-navy-100 dark:border-navy-800 bg-navy-50/50 dark:bg-navy-900/50 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="text-xs font-bold text-navy-900 dark:text-white">
                          Question {qa.order_index} ({qa.type.replace('_', ' ')})
                        </span>
                        <p className="text-xs text-navy-600 dark:text-navy-400 line-clamp-1">
                          {qa.prompt}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {qa.is_frequently_missed && (
                          <Badge variant="danger" size="sm">
                            Frequently Missed
                          </Badge>
                        )}
                        <span className="text-xs font-bold text-brand-600">
                          {qa.accuracy_percentage}%
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-navy-400">
                      <span>
                        Avg. Score: {qa.average_score} / {qa.marks} pts
                      </span>
                      <span>
                        Correct: {qa.correct_count} • Partial: {qa.partial_count} • Missed: {qa.incorrect_count}
                      </span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* STUDENT INDIVIDUAL SCORECARD VIEW                                         */
        /* ========================================================================= */
        <div className="space-y-6">
          {/* Student Selector (For testing / demonstration / grading verification) */}
          <div className="flex items-center justify-between p-4 bg-white dark:bg-navy-900 rounded-2xl border border-navy-200 dark:border-navy-800">
            <span className="text-xs font-bold text-navy-600 dark:text-navy-300 uppercase tracking-wider">
              Viewing Student Scorecard:
            </span>
            <select
              value={selectedStudentIndex}
              onChange={(e) => setSelectedStudentIndex(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-xs font-bold text-navy-900 dark:text-white"
            >
              {analytics.matrix.map((row, idx) => (
                <option key={row.attempt_id || row.participant_id} value={idx}>
                  {row.student_name}{row.attempt_number ? ` · Attempt ${row.attempt_number}` : ''} ({row.percentage}% • {row.passed ? 'Passed' : 'Not passed'})
                </option>
              ))}
            </select>
          </div>

          {/* RLS Enforcement check: If results withheld from student */}
          {!selectedStudent ? (
            <Card>
              <CardContent className="p-8 text-center text-navy-500">
                No student submissions recorded yet.
              </CardContent>
            </Card>
          ) : !selectedStudent.is_released_to_student && !isTeacherUser ? (
            <Card className="border-amber-300 dark:border-amber-700 shadow-md">
              <CardContent className="p-8 text-center space-y-4">
                <div className="h-16 w-16 mx-auto rounded-3xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                  <Lock className="h-8 w-8" />
                </div>
                <h2 className="text-2xl font-black text-navy-950 dark:text-white">
                  Results Withheld by Instructor
                </h2>
                <p className="text-sm text-navy-600 dark:text-navy-400 max-w-md mx-auto">
                  Your submitted answers for <strong>{analytics.quiz_title}</strong> have been verified and recorded on the server. Your teacher has not released official scorecards yet.
                </p>
                <Badge variant="warning">AWAITING TEACHER RELEASE</Badge>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Scorecard Hero Banner */}
              <Card className="border-t-4 border-t-emerald-500 shadow-md">
                <CardContent className="p-8 text-center space-y-4">
                  <div className="inline-flex h-16 w-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 items-center justify-center shadow-inner">
                    <Award className="h-8 w-8" />
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-950 dark:text-white">
                    Official Assessment Scorecard
                  </h1>
                  <p className="text-sm text-navy-600 dark:text-navy-400 max-w-md mx-auto">
                    Graded results for <strong>{selectedStudent.student_name}</strong> in {analytics.quiz_title}.
                  </p>

                  <div className="pt-4 flex flex-wrap items-center justify-center gap-6">
                    <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                      <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                        Score
                      </span>
                      <span className="text-3xl font-extrabold text-navy-950 dark:text-white">
                        {selectedStudent.total_score} / {selectedStudent.max_possible_score}
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                      <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                        Percentage
                      </span>
                      <span className="text-3xl font-extrabold text-brand-600 dark:text-brand-400">
                        {selectedStudent.percentage}%
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                      <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                        Status
                      </span>
                      <div className="mt-1">
                        <Badge variant={selectedStudent.passed ? 'success' : 'danger'} size="md">
                          {selectedStudent.passed ? 'PASSED (Benchmark Met)' : 'NEEDS IMPROVEMENT'}
                        </Badge>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-900 border border-navy-200 dark:border-navy-800 min-w-36">
                      <span className="text-xs text-navy-500 uppercase tracking-wider block font-semibold">
                        Completion Time
                      </span>
                      <span className="text-2xl font-extrabold font-mono text-navy-900 dark:text-white mt-1 block">
                        {Math.floor((selectedStudent.duration_seconds || 420) / 60)}m {(selectedStudent.duration_seconds || 420) % 60}s
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Question-by-Question Pedagogical Review */}
              <div className="space-y-4">
                <h3 className="text-lg font-bold text-navy-950 dark:text-white">
                  Pedagogical Question Review &amp; Explanations
                </h3>

                {quiz.questions?.map((q, idx) => {
                  const ans = selectedStudent.answers[q.id];
                  const isCorrect = ans?.is_correct;
                  const isPartial = ans?.is_partial;
                  const isUnanswered = ans ? ans.is_unanswered : true;

                  return (
                    <Card key={q.id}>
                      <CardContent className="p-5 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-navy-500">Question {idx + 1}</span>
                          <Badge
                            variant={isCorrect ? 'success' : isPartial ? 'warning' : isUnanswered ? 'outline' : 'danger'}
                          >
                            {isCorrect
                              ? `Correct (+${ans?.score_awarded} pts)`
                              : isPartial
                              ? `Partial Credit (${ans?.score_awarded}/${q.marks} pts)`
                              : isUnanswered
                              ? 'Unanswered (0 pts)'
                              : `Incorrect (0 pts)`}
                          </Badge>
                        </div>

                        <p className="text-sm font-semibold text-navy-900 dark:text-white">
                          {q.prompt}
                        </p>

                        {/* Student response summary */}
                        <div className="p-3 rounded-lg bg-navy-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-800 text-xs text-navy-700 dark:text-navy-300">
                          <strong className="block mb-1 text-navy-500 uppercase text-[10px]">Your Response:</strong>
                          {ans?.text_response ? (
                            <span>"{ans.text_response}"</span>
                          ) : ans?.numeric_response !== undefined ? (
                            <span>Numeric: {ans.numeric_response}</span>
                          ) : ans?.selected_option_ids && ans.selected_option_ids.length > 0 ? (
                            <span>Selected: {ans.selected_option_ids.join(', ')}</span>
                          ) : (
                            <span className="text-navy-400 italic">No response submitted</span>
                          )}
                        </div>

                        {/* Teacher manual feedback comment if given */}
                        {ans?.manual_feedback && (
                          <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200">
                            <strong className="block mb-0.5 text-blue-700 dark:text-blue-300">
                              Instructor Feedback:
                            </strong>
                            {ans.manual_feedback}
                          </div>
                        )}

                        {/* Question explanation */}
                        {q.explanation && (
                          <div className="p-3 rounded-lg bg-brand-50/70 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 text-xs text-brand-900 dark:text-brand-200">
                            <strong className="block mb-0.5 text-brand-700 dark:text-brand-300">
                              Explanation &amp; Learning Key:
                            </strong>
                            {q.explanation}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Manual Grading & Response Inspection Modal */}
      {gradingModalData && (
        <Modal
          isOpen={Boolean(gradingModalData)}
          onClose={() => setGradingModalData(null)}
          title={`Inspect & Grade Response: ${gradingModalData.studentName}`}
          maxWidth="lg"
          footer={
            <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="md"
                className="flex-1 sm:flex-initial"
                onClick={() => setGradingModalData(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                className="flex-1 sm:flex-initial"
                isLoading={isSavingScore}
                onClick={handleSaveManualScore}
                leftIcon={<Check className="h-4 w-4" />}
              >
                Save Score Override
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            {/* Question Details */}
            <div className="space-y-1">
              <span className="text-xs font-bold text-brand-600 uppercase">
                {gradingModalData.question.type.replace('_', ' ')} • Max Marks: {gradingModalData.question.marks}
              </span>
              <p className="text-sm font-bold text-navy-950 dark:text-white">
                {gradingModalData.question.prompt}
              </p>
            </div>

            {/* Diagnostic Image or Clinical Scenario */}
            {gradingModalData.question.clinical_scenario && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs">
                <span className="font-bold text-amber-800 dark:text-amber-300 block mb-1">Clinical Vignette:</span>
                {gradingModalData.question.clinical_scenario}
              </div>
            )}

            {/* Student Submitted Answer */}
            <div className="p-3.5 rounded-xl bg-navy-50 dark:bg-navy-950 border border-navy-200 dark:border-navy-800 space-y-1">
              <span className="text-xs font-bold text-navy-500 uppercase tracking-wider block">
                Submitted Student Response:
              </span>
              <div className="text-sm font-semibold text-navy-900 dark:text-white">
                {gradingModalData.answer.text_response ? (
                  <p className="p-2 bg-white dark:bg-navy-900 rounded border border-navy-200 dark:border-navy-700">
                    "{gradingModalData.answer.text_response}"
                  </p>
                ) : gradingModalData.answer.numeric_response !== undefined ? (
                  <p className="font-mono">Value: {gradingModalData.answer.numeric_response}</p>
                ) : gradingModalData.answer.selected_option_ids && gradingModalData.answer.selected_option_ids.length > 0 ? (
                  <p>Options: {gradingModalData.answer.selected_option_ids.join(', ')}</p>
                ) : (
                  <p className="italic text-navy-400">Question was left unanswered.</p>
                )}
              </div>
            </div>

            {/* Rubric / Explanation */}
            {gradingModalData.question.explanation && (
              <div className="p-3 rounded-xl bg-brand-50/50 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-800 text-xs text-navy-700 dark:text-navy-300">
                <span className="font-bold text-brand-700 dark:text-brand-300 block mb-0.5">Rubric &amp; Solution Key:</span>
                {gradingModalData.question.explanation}
              </div>
            )}

            {/* Manual Grading Form */}
            <div className="space-y-4 pt-2 border-t border-navy-100 dark:border-navy-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
                    Awarded Score (0 to {gradingModalData.question.marks} pts)
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max={gradingModalData.question.marks}
                    value={manualScoreInput}
                    onChange={(e) => setManualScoreInput(Number(e.target.value))}
                    className="input-3d w-full px-3.5 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm font-bold text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-navy-400 block">
                    Calculated Status
                  </span>
                  <div className="pt-2">
                    <Badge
                      variant={
                        manualScoreInput >= gradingModalData.question.marks
                          ? 'success'
                          : manualScoreInput > 0
                          ? 'warning'
                          : 'danger'
                      }
                      size="md"
                    >
                      {manualScoreInput >= gradingModalData.question.marks
                        ? 'Full Credit'
                        : manualScoreInput > 0
                        ? 'Partial Credit'
                        : 'No Credit'}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-navy-600 dark:text-navy-300">
                  Teacher Feedback &amp; Correction Note
                </label>
                <textarea
                  rows={3}
                  value={manualFeedbackInput}
                  onChange={(e) => setManualFeedbackInput(e.target.value)}
                  placeholder="Provide individualized feedback on why credit was awarded or points deducted..."
                  className="input-3d w-full px-3.5 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-950 text-sm text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
