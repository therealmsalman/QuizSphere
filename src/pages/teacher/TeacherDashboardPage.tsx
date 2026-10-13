import React, { useState } from 'react';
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
  ExternalLink,
} from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Card, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { DEMO_QUIZZES, DEMO_CLASSES, DEMO_LIVE_SESSION } from '../../lib/mockData';

export const TeacherDashboardPage: React.FC = () => {
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyRoom = () => {
    navigator.clipboard.writeText(DEMO_LIVE_SESSION.room_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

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
              Welcome back, Dr. Sarah Mitchell. Oversee your classes and live assessments.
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
                  <Button
                    variant="primary"
                    size="md"
                    leftIcon={<BarChart3 className="h-4 w-4" />}
                  >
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
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">2</h4>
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
                  Question Bank Items
                </p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">77</h4>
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

        {/* Quizzes List */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-navy-950 dark:text-white">Recent Quizzes</h3>
            <Link
              to="/quizzes"
              className="text-sm font-medium text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
            >
              <span>View all</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {DEMO_QUIZZES.map((quiz) => (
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
                      {quiz.description}
                    </p>
                    <div className="flex items-center gap-4 text-xs text-navy-500 pt-1">
                      <span className="flex items-center gap-1">
                        <FileQuestion className="h-3.5 w-3.5" />
                        {quiz.questions?.length || 0} Questions
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {quiz.time_limit_minutes} Mins
                      </span>
                      <span>Pass Mark: {quiz.passing_score}%</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start md:self-center shrink-0">
                    <Link to={`/quizzes/${quiz.id}/edit`}>
                      <Button variant="outline" size="sm">
                        Edit Questions
                      </Button>
                    </Link>
                    <Link to="/exam">
                      <Button variant="secondary" size="sm" leftIcon={<Play className="h-3.5 w-3.5" />}>
                        Preview Exam
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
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
                      Manage Roster →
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
