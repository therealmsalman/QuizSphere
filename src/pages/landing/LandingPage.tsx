import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  GraduationCap,
  Users,
  ShieldCheck,
  Zap,
  CheckCircle2,
  Clock,
  BarChart3,
  Layers,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card, CardContent } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';

export const LandingPage: React.FC = () => {
  const [roomCode, setRoomCode] = useState('');
  const navigate = useNavigate();

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomCode.trim()) {
      navigate(`/join?code=${encodeURIComponent(roomCode.trim().toUpperCase())}`);
    }
  };

  return (
    <div className="space-y-20 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-8 pb-12 sm:pt-12 sm:pb-16 md:pt-20 border-b border-navy-100 dark:border-navy-900 bg-gradient-to-b from-white via-brand-50/20 to-white dark:from-navy-950 dark:via-navy-900/40 dark:to-navy-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/80 dark:text-brand-300 border border-brand-200 dark:border-brand-800 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Classroom assessment, made clear</span>
            </div>

            <h1 className="text-[2rem] sm:text-6xl font-extrabold tracking-tight text-navy-950 dark:text-white leading-[1.1]">
              Bring every classroom into the conversation.{' '}
              <span className="text-brand-700 dark:text-teal-300">
                See understanding as it happens.
              </span>
            </h1>

            <p className="text-base sm:text-xl text-navy-600 dark:text-navy-300 max-w-2xl mx-auto leading-relaxed">
              Build an assessment, invite your class with a room code, and review responses together.
              Reliable tools for everyday teaching and high-stakes checks.
            </p>

            {/* Quick Room PIN Join Box */}
            <div className="max-w-md mx-auto pt-4">
              <form
                onSubmit={handleJoin}
                className="flex flex-col sm:flex-row items-center gap-2 p-2 rounded-2xl bg-white dark:bg-navy-900 shadow-xl shadow-navy-900/5 dark:shadow-black/40 border border-navy-200 dark:border-navy-700"
              >
                <div className="relative w-full flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-navy-400">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    maxLength={10}
                    placeholder="ENTER ROOM CODE (e.g. BIO99)"
                    className="w-full pl-11 pr-3 py-3 font-mono font-bold tracking-wider uppercase text-base rounded-xl bg-transparent text-navy-900 dark:text-white placeholder:text-navy-400 focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  size="md"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                  className="w-full sm:w-auto shrink-0 shadow-md shadow-brand-500/20"
                >
                  Join Room
                </Button>
              </form>
              <p className="text-xs text-navy-500 dark:text-navy-400 mt-2">
                Have a room code? Enter it here to join your teacher’s session.
              </p>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 pt-4">
              <Link to="/dashboard" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto" leftIcon={<Users className="h-5 w-5" />}>
                  Educator Portal
                </Button>
              </Link>
              <Link to="/register" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto" leftIcon={<Sparkles className="h-5 w-5" />}>
                  Create an account
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Assessment Modes Highlight (Inspired by Socrative) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-12">
          <Badge variant="teal">3 Adaptive Delivery Formats</Badge>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-950 dark:text-white mt-3">
            Designed for every classroom dynamic
          </h2>
          <p className="text-navy-600 dark:text-navy-400 text-sm mt-2">
            Choose how questions and feedback flow between teacher and student.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card hoverEffect className="relative overflow-hidden border-t-4 border-t-brand-500">
            <CardContent className="space-y-4">
              <div className="h-10 w-10 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 flex items-center justify-center">
                <Zap className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-navy-900 dark:text-white">Teacher-Paced</h3>
              <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
                Control question advancement synchronously for the entire auditorium. Facilitate
                active class discussion before unlocking subsequent questions.
              </p>
              <div className="pt-2 flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Live whole-class synchronization</span>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect className="relative overflow-hidden border-t-4 border-t-teal-600">
            <CardContent className="space-y-4">
              <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400 flex items-center justify-center">
                <Clock className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-navy-900 dark:text-white">Student-Paced</h3>
              <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
                Students navigate assessment questions independently with countdown timers, review
                flags, and server-enforced submission deadlines.
              </p>
              <div className="pt-2 flex items-center gap-1.5 text-xs font-semibold text-teal-600 dark:text-teal-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Autosave & resilient recovery</span>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect className="relative overflow-hidden border-t-4 border-t-navy-800 dark:border-t-navy-400">
            <CardContent className="space-y-4">
              <div className="h-10 w-10 rounded-xl bg-navy-100 text-navy-800 dark:bg-navy-800 dark:text-navy-200 flex items-center justify-center">
                <BarChart3 className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold text-navy-900 dark:text-white">Practice Mode</h3>
              <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
                Provides instant explanations and pedagogical rationales following each response
                for formative self-study and clinical case mastery.
              </p>
              <div className="pt-2 flex items-center gap-1.5 text-xs font-semibold text-navy-800 dark:text-navy-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>Instant pedagogical feedback</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Feature Matrix */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="p-5 sm:p-12 rounded-3xl bg-navy-900 text-white relative overflow-hidden">
          <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
            <div className="space-y-6">
              <Badge variant="teal">Integrity by Design</Badge>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
                Zero-Trust Security & Confidential Answer Keys
              </h2>
              <p className="text-navy-300 text-sm leading-relaxed">
                Unlike ordinary web quizzes where correct answers hide in DOM elements or network
                JSON payloads, QuizSphere masks answer keys at the PostgreSQL database level using
                Row Level Security and evaluates responses exclusively on the server.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="h-5 w-5 text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-semibold">Row Level Security</h4>
                    <p className="text-xs text-navy-400">PostgreSQL policies protect every table.</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Layers className="h-5 w-5 text-teal-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-semibold">9 Question Types</h4>
                    <p className="text-xs text-navy-400">MC, numeric tolerance, matching, cases.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-navy-950/70 p-6 rounded-2xl border border-navy-800 font-mono text-xs text-navy-300 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-navy-800 text-navy-400">
                <span>POSTGRESQL GRADING RPC</span>
                <span className="text-teal-400">SECURITY DEFINER</span>
              </div>
              <div className="space-y-1 text-navy-400">
                <p className="text-brand-400">SELECT * FROM submit_student_answer(</p>
                <p className="pl-4">p_session_id =&gt; 'ses-live-777',</p>
                <p className="pl-4">p_participant_id =&gt; 'usr-stud-002',</p>
                <p className="pl-4">p_question_id =&gt; 'q-101',</p>
                <p className="pl-4">p_selected_option_id =&gt; 'opt-101b'</p>
                <p className="text-brand-400">);</p>
              </div>
              <div className="pt-2 border-t border-navy-800/80 text-teal-300">
                <span>-- Official marks computed &amp; recorded on server</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
