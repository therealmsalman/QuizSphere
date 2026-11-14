import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, BarChart3, BookOpen, Clock3, History, RefreshCw, Search, Users } from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Card, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { useAuth } from '../../context/AuthContext';
import { quizService } from '../../services/quizService';
import { sessionService } from '../../services/sessionService';
import { Attempt, LiveSession, Quiz, Result } from '../../types';

interface SessionHistoryRecord {
  session: LiveSession;
  participantCount: number;
  attempts: Attempt[];
  results: Result[];
}

export const TeacherHistoryPage: React.FC = () => {
  const { profile } = useAuth();
  const teacherId = profile?.id ?? '';
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [history, setHistory] = useState<SessionHistoryRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!teacherId) return;
    setLoading(true);
    setError(null);
    try {
      const [allQuizzes, sessions] = await Promise.all([
        quizService.getQuizzesByTeacher(teacherId, { includeArchived: true }),
        sessionService.getSessionsForTeacher(teacherId),
      ]);
      const records = await Promise.all(sessions.map(async (session) => {
        const [participants, attempts, results] = await Promise.all([
          sessionService.getSessionParticipants(session.id),
          sessionService.getAttemptsForSession(session.id),
          sessionService.getResultsForSession(session.id),
        ]);
        return { session, participantCount: participants.length, attempts, results };
      }));
      setQuizzes(allQuizzes);
      setHistory(records);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load quiz history.');
    } finally {
      setLoading(false);
    }
  }, [teacherId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const filteredQuizzes = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return quizzes.filter((quiz) => {
      const relatedSessions = history.filter((record) => record.session.quiz_id === quiz.id);
      return !normalizedSearch || [quiz.title, quiz.topic, quiz.description, ...relatedSessions.map(({ session }) => session.room_code)]
        .some((value) => value?.toLowerCase().includes(normalizedSearch));
    });
  }, [history, quizzes, search]);

  const totalAttempts = history.reduce((count, record) => count + record.attempts.length, 0);
  const totalSubmissions = history.reduce((count, record) => count + record.results.length, 0);
  const submittedScores = history.flatMap((record) => record.results.map((result) => result.percentage));
  const averageScore = submittedScores.length
    ? Math.round((submittedScores.reduce((total, score) => total + score, 0) / submittedScores.length) * 10) / 10
    : 0;

  return (
    <TeacherLayout>
      <div className="space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400">
              <History className="h-5 w-5" />
              <span className="text-xs font-bold uppercase tracking-widest">Teacher records</span>
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-navy-950 dark:text-white sm:text-3xl">Quiz history</h1>
            <p className="mt-1 max-w-2xl text-sm text-navy-600 dark:text-navy-400">
              Browse every active and archived quiz, each room it has used, and the full student results for every session.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadHistory()} disabled={loading} leftIcon={<RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh history
          </Button>
        </header>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SummaryCard label="All quizzes" value={quizzes.length} icon={<BookOpen className="h-4 w-4" />} />
          <SummaryCard label="Sessions" value={history.length} icon={<Clock3 className="h-4 w-4" />} />
          <SummaryCard label="Student attempts" value={totalAttempts} icon={<Users className="h-4 w-4" />} />
          <SummaryCard label="Average score" value={`${averageScore}%`} icon={<BarChart3 className="h-4 w-4" />} detail={`${totalSubmissions} graded submissions`} />
        </div>

        <label className="relative block">
          <Search className="absolute left-3 top-3 h-4 w-4 text-navy-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search quiz title, topic, description, or room code"
            className="min-h-11 w-full rounded-xl border border-navy-200 bg-white py-2 pl-10 pr-3 text-sm text-navy-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-white"
          />
        </label>

        {error && (
          <Card className="border-rose-200 dark:border-rose-900">
            <CardContent className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-rose-700 dark:text-rose-300">Could not load complete quiz history: {error}</p>
              <Button variant="outline" size="sm" onClick={() => void loadHistory()}>Try again</Button>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <Card><CardContent className="p-10 text-center text-sm text-navy-500">Loading quizzes, sessions, and student records…</CardContent></Card>
        ) : filteredQuizzes.length === 0 ? (
          <Card><CardContent className="p-10 text-center text-sm text-navy-500">
            {quizzes.length === 0 ? 'No quiz history yet. Quizzes and their session records will appear here.' : 'No quizzes match your search.'}
          </CardContent></Card>
        ) : (
          <div className="space-y-4">
            {filteredQuizzes.map((quiz) => {
              const records = history.filter((record) => record.session.quiz_id === quiz.id);
              const attemptsCount = records.reduce((count, record) => count + record.attempts.length, 0);
              const scoreList = records.flatMap((record) => record.results.map((result) => result.percentage));
              const quizAverage = scoreList.length
                ? Math.round((scoreList.reduce((sum, score) => sum + score, 0) / scoreList.length) * 10) / 10
                : null;

              return (
                <Card key={quiz.id}>
                  <CardContent className="p-4 sm:p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-bold text-navy-950 dark:text-white">{quiz.title}</h2>
                          {quiz.is_archived && <Badge variant="outline"><Archive className="h-3 w-3" /> Archived</Badge>}
                          <Badge variant={quiz.is_published ? 'success' : 'warning'}>{quiz.is_published ? 'Published' : 'Draft'}</Badge>
                        </div>
                        <p className="text-sm text-navy-600 dark:text-navy-400">{quiz.description || quiz.topic || 'No description provided.'}</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-500">
                          <span>{quiz.question_count ?? 0} questions</span>
                          <span>{records.length} sessions</span>
                          <span>{attemptsCount} attempts</span>
                          <span>{quizAverage === null ? 'No graded attempts' : `${quizAverage}% average`}</span>
                          <span>Created {new Date(quiz.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <Link to={`/quizzes/${quiz.id}`} className="shrink-0">
                        <Button variant="outline" size="sm">Open quiz</Button>
                      </Link>
                    </div>

                    {records.length === 0 ? (
                      <div className="mt-4 rounded-xl border border-dashed border-navy-200 p-4 text-sm text-navy-500 dark:border-navy-700">
                        No live sessions have been launched for this quiz yet.
                      </div>
                    ) : (
                      <div className="mt-5 space-y-2 border-t border-navy-100 pt-4 dark:border-navy-800">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-navy-500">Room and student history</h3>
                        {records.map(({ session, participantCount, attempts, results }) => {
                          const average = results.length
                            ? Math.round((results.reduce((sum, result) => sum + result.percentage, 0) / results.length) * 10) / 10
                            : null;
                          return (
                            <div key={session.id} className="flex flex-col gap-3 rounded-xl border border-navy-100 bg-navy-50/60 p-3 dark:border-navy-800 dark:bg-navy-950/50 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                              <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-4">
                                <div><span className="block text-navy-400">Room</span><strong className="font-mono text-navy-900 dark:text-white">{session.room_code}</strong></div>
                                <div><span className="block text-navy-400">Status</span><strong className="capitalize text-navy-800 dark:text-navy-200">{session.status.replace('_', ' ')}</strong></div>
                                <div><span className="block text-navy-400">Participants / attempts</span><strong className="text-navy-800 dark:text-navy-200">{participantCount} / {attempts.length}</strong></div>
                                <div><span className="block text-navy-400">Graded / average</span><strong className="text-navy-800 dark:text-navy-200">{results.length}{average === null ? '' : ` / ${average}%`}</strong></div>
                                <div className="col-span-2 sm:col-span-4"><span className="block text-navy-400">Launched</span><strong className="text-navy-800 dark:text-navy-200">{new Date(session.started_at || session.created_at).toLocaleString()}</strong></div>
                              </div>
                              <Link to={`/results/${session.id}`} className="shrink-0">
                                <Button variant="primary" size="sm" leftIcon={<BarChart3 className="h-4 w-4" />}>Complete results</Button>
                              </Link>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </TeacherLayout>
  );
};

const SummaryCard: React.FC<{ label: string; value: React.ReactNode; icon: React.ReactNode; detail?: string }> = ({ label, value, icon, detail }) => (
  <Card hoverEffect>
    <CardContent className="flex min-w-0 items-center gap-3.5 p-4">
      <span className="icon-3d-orb flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-700 border border-brand-200/80 dark:border-brand-800 dark:from-brand-950/60 dark:to-brand-900/40 dark:text-brand-300">{icon}</span>
      <div className="min-w-0"><p className="truncate text-xs font-bold uppercase tracking-wider text-navy-500">{label}</p><p className="text-xl font-black tracking-tight text-navy-950 dark:text-white">{value}</p>{detail && <p className="truncate text-[10px] text-navy-400">{detail}</p>}</div>
    </CardContent>
  </Card>
);
