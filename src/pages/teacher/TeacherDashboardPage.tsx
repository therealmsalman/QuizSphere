import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileQuestion,
  Users,
  PlusCircle,
  Play,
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
} from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Card, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { DEMO_CLASSES, DEMO_LIVE_SESSION } from '../../lib/mockData';
import { quizService } from '../../services/quizService';
import { useAuth } from '../../context/AuthContext';
import { Quiz } from '../../types';

export const TeacherDashboardPage: React.FC = () => {
  const { profile } = useAuth();
  const teacherId = profile?.id || 'usr-teach-001';

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadQuizzes = async () => {
    const list = await quizService.getQuizzesByTeacher(teacherId, { includeArchived: true });
    setQuizzes(list);
  };

  useEffect(() => {
    loadQuizzes();
  }, [teacherId]);

  const handleCopyRoom = () => {
    navigator.clipboard.writeText(DEMO_LIVE_SESSION.room_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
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
      await quizService.deleteQuiz(quizId);
      setStatusMessage(`Deleted quiz "${title}"`);
      await loadQuizzes();
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  const filteredQuizzes = quizzes.filter((q) =>
    activeTab === 'active' ? !q.is_archived : q.is_archived
  );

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
            <Link to="/quizzes/new">
              <Button variant="primary" size="md" leftIcon={<PlusCircle className="h-4 w-4" />}>
                Create New Quiz
              </Button>
            </Link>
          </div>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div className="p-3 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-200 dark:border-brand-800 text-xs font-semibold text-brand-700 dark:text-brand-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-600" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Live Session Alert / Active Room Controller */}
        <Card className="border-brand-500 dark:border-brand-600 bg-gradient-to-r from-brand-50/50 via-white to-teal-50/30 dark:from-brand-950/40 dark:via-navy-900 dark:to-teal-950/20 shadow-md">
          <CardContent className="p-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-brand-500" />
                  </span>
                  <Badge variant="teal">LIVE ASSESSMENT ACTIVE</Badge>
                  <span className="text-xs font-mono text-navy-500 dark:text-navy-400">
                    Mode: Student-Paced
                  </span>
                </div>
                <h3 className="text-xl font-bold text-navy-950 dark:text-white">
                  {DEMO_LIVE_SESSION.quiz_title}
                </h3>
                <p className="text-sm text-navy-600 dark:text-navy-300">
                  Room code is open for participant join. 24 students actively testing.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="bg-white dark:bg-navy-950 border border-brand-200 dark:border-brand-800 rounded-xl px-4 py-2 text-center">
                  <span className="text-[10px] uppercase font-semibold text-navy-400 block tracking-wider">
                    ROOM PIN
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-mono font-extrabold text-brand-600 dark:text-brand-400">
                      {DEMO_LIVE_SESSION.room_code}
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

                <Link to="/results/demo-session">
                  <Button variant="primary" size="md" leftIcon={<BarChart3 className="h-4 w-4" />}>
                    View Live Matrix
                  </Button>
                </Link>
              </div>
            </div>
            {copiedCode && (
              <p className="text-xs text-brand-600 dark:text-brand-400 mt-2 font-medium">
                ✓ Room code copied to clipboard! Share with students.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 flex items-center justify-center">
                <FileQuestion className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wider">
                  Total Quizzes
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">
                  {quizzes.length}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400 flex items-center justify-center">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wider">
                  Enrolled Students
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">60</h4>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-navy-100 text-navy-800 dark:bg-navy-800 dark:text-navy-200 flex items-center justify-center">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wider">
                  Active Banks
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">2</h4>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-navy-500 dark:text-navy-400 uppercase tracking-wider">
                  Completed Attempts
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">142</h4>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quizzes Management with Active / Archived Tabs */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-navy-200 dark:border-navy-800 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === 'active'
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-navy-600 dark:text-navy-400 hover:bg-navy-100 dark:hover:bg-navy-800'
                }`}
              >
                Active Quizzes ({quizzes.filter((q) => !q.is_archived).length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('archived')}
                className={`px-4 py-2 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === 'archived'
                    ? 'bg-brand-500 text-white shadow-sm'
                    : 'text-navy-600 dark:text-navy-400 hover:bg-navy-100 dark:hover:bg-navy-800'
                }`}
              >
                Archived Quizzes ({quizzes.filter((q) => q.is_archived).length})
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
                  {activeTab === 'active' ? 'No active assessments' : 'No archived assessments'}
                </p>
                <p className="text-xs text-navy-400 mt-1">
                  {activeTab === 'active'
                    ? 'Create your first quiz or duplicate one to get started.'
                    : 'Archived quizzes will appear here.'}
                </p>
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
                          {quiz.questions?.length || 0} Questions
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
                          Preview Exam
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
          <h3 className="text-lg font-bold text-navy-950 dark:text-white">Class Roster</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {DEMO_CLASSES.map((cls) => (
              <Card key={cls.id}>
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-navy-900 dark:text-white">{cls.name}</h4>
                      <p className="text-xs text-navy-500">{cls.section}</p>
                    </div>
                    <Badge variant="teal">Join PIN: {cls.join_code}</Badge>
                  </div>
                  <p className="text-xs text-navy-600 dark:text-navy-400">{cls.description}</p>
                  <div className="pt-2 border-t border-navy-100 dark:border-navy-800 flex items-center justify-between text-xs text-navy-500">
                    <span>{cls.student_count} Enrolled Students</span>
                    <button className="text-brand-600 dark:text-brand-400 hover:underline">
                      Manage Roster &rarr;
                    </button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </TeacherLayout>
  );
};
