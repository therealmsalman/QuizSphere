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
  Lock,
  Radio,
  HeartPulse,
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
    <div className="space-y-24 pb-20 overflow-x-hidden">
      {/* Minimal Luxury 3D Hero Section */}
      <section className="relative overflow-hidden pt-10 pb-16 sm:pt-16 sm:pb-24 md:pt-20 border-b border-navy-200/60 dark:border-navy-900">
        {/* Ambient 3D Lighting Orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-96 w-[36rem] max-w-full rounded-full bg-gradient-to-tr from-brand-500/15 via-teal-300/10 to-transparent blur-3xl dark:from-brand-500/20 dark:via-teal-400/10"
        />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto space-y-7">
            {/* 3D Floating Pill Eyebrow */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gradient-to-b from-white to-brand-50/80 text-brand-700 dark:from-navy-900 dark:to-brand-950/80 dark:text-brand-300 border border-brand-200/80 dark:border-brand-800/80 text-xs font-semibold shadow-3d-sm">
              <Sparkles className="h-3.5 w-3.5 text-brand-500" />
              <span>Classroom assessment, made clear</span>
            </div>

            <h1 className="text-[2.15rem] sm:text-6xl font-extrabold tracking-[-0.035em] text-navy-950 dark:text-white leading-[1.08]">
              Bring every classroom into the conversation.{' '}
              <span className="bg-gradient-to-r from-brand-700 via-brand-600 to-teal-500 bg-clip-text text-transparent dark:from-brand-300 dark:via-teal-300 dark:to-emerald-300">
                See understanding as it happens.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-navy-600 dark:text-navy-300 max-w-2xl mx-auto leading-relaxed font-normal">
              Build an assessment, invite your class with a room code, and review responses together.
              Reliable tools for everyday teaching and high-stakes checks.
            </p>

            {/* 3D Sculpted Room PIN Command Dock */}
            <div className="max-w-md mx-auto pt-3">
              <div className="p-1.5 rounded-3xl bg-gradient-to-b from-navy-100/80 to-navy-200/50 dark:from-navy-800/80 dark:to-navy-950 border border-navy-200/90 dark:border-navy-800 shadow-3d-lg">
                <form
                  onSubmit={handleJoin}
                  className="flex flex-col sm:flex-row items-center gap-2 p-2 rounded-[1.2rem] bg-white dark:bg-navy-900 border border-navy-200/70 dark:border-navy-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                >
                  <div className="relative w-full flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-brand-600 dark:text-brand-400">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <input
                      type="text"
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      maxLength={10}
                      placeholder="ENTER ROOM CODE (e.g. BIO99)"
                      className="w-full pl-11 pr-3 py-3 font-mono font-bold tracking-wider uppercase text-sm sm:text-base rounded-xl bg-navy-50/60 dark:bg-navy-950/60 border border-transparent focus:border-brand-500/40 text-navy-900 dark:text-white placeholder:text-navy-400 focus:outline-none transition-colors"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="md"
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    className="w-full sm:w-auto shrink-0"
                  >
                    Join Room
                  </Button>
                </form>
              </div>
              <p className="text-xs text-navy-500 dark:text-navy-400 mt-2.5">
                Have a room code? Enter it here to join your teacher’s session.
              </p>
            </div>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 pt-2">
              <Link to="/dashboard" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto" leftIcon={<Users className="h-4 w-4" />}>
                  Educator Portal
                </Button>
              </Link>
              <Link to="/register" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full sm:w-auto" leftIcon={<Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" />}>
                  Create an account
                </Button>
              </Link>
            </div>

            {/* 3D Creator Signature Badge */}
            <div className="pt-3 flex justify-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 rounded-2xl bg-gradient-to-b from-white to-navy-50/90 dark:from-navy-900 dark:to-navy-950 border border-navy-200/80 dark:border-navy-800 shadow-3d-sm text-xs">
                <span className="h-6 w-6 rounded-lg bg-brand-50 dark:bg-brand-950/80 border border-brand-200/80 dark:border-brand-800 flex items-center justify-center text-brand-600 dark:text-brand-400 shrink-0">
                  <HeartPulse className="h-3.5 w-3.5" />
                </span>
                <span className="text-navy-500 dark:text-navy-400 font-medium">
                  Created by{' '}
                  <strong className="font-extrabold text-navy-950 dark:text-white">
                    Muhammad Salman
                  </strong>
                </span>
                <span className="hidden sm:inline text-navy-300 dark:text-navy-700">•</span>
                <span className="font-semibold text-brand-700 dark:text-brand-300">
                  BS Cardiology Technology, KMU IHS Swabi
                </span>
              </div>
            </div>
          </div>

          {/* 3D Spatial Interactive Classroom Preview Stage */}
          <div className="mt-12 sm:mt-16 max-w-5xl mx-auto perspective-stage">
            <div className="stage-tilt-3d rounded-3xl p-2 sm:p-3 bg-gradient-to-b from-navy-200/70 via-navy-100/50 to-navy-200/80 dark:from-navy-800 dark:via-navy-900 dark:to-navy-950 border border-navy-300/80 dark:border-navy-700/80 shadow-3d-lg">
              <div className="rounded-2xl bg-white dark:bg-navy-900 border border-navy-200/90 dark:border-navy-800 overflow-hidden">
                {/* 3D Window Chrome Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-navy-100 dark:border-navy-800 bg-gradient-to-b from-white to-navy-50/70 dark:from-navy-900 dark:to-navy-950/60">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                    <span className="ml-2 text-[11px] font-mono font-semibold text-navy-400">
                      quizsphere.live / room / BIO-104
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <Radio className="h-3 w-3 animate-pulse" />
                      Sync Active
                    </span>
                  </div>
                </div>

                {/* 3D Multi-Layered Telemetry Interior */}
                <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 bg-spatial-grid">
                  {/* Left 3D Card: Live Question Broadcast */}
                  <div className="md:col-span-2 p-4 sm:p-5 rounded-2xl bg-white dark:bg-navy-950 border border-navy-200/80 dark:border-navy-800 shadow-3d-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-brand-600 dark:text-brand-400">
                        Active Question • 03 / 10
                      </span>
                      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-navy-100 dark:bg-navy-900 text-navy-700 dark:text-navy-300">
                        01:42
                      </span>
                    </div>
                    <p className="text-sm font-bold text-navy-950 dark:text-white">
                      Which cellular organelle establishes the proton motive force during oxidative phosphorylation?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {[
                        { key: 'A', label: 'Inner mitochondrial membrane', active: true },
                        { key: 'B', label: 'Smooth endoplasmic reticulum', active: false },
                      ].map((item) => (
                        <div
                          key={item.key}
                          className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs font-semibold ${
                            item.active
                              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/50 text-navy-950 dark:text-white shadow-[0_2px_0_0_#0d9488]'
                              : 'border-navy-200/80 dark:border-navy-800 bg-navy-50/40 dark:bg-navy-900/50 text-navy-600 dark:text-navy-400'
                          }`}
                        >
                          <span
                            className={`h-6 w-6 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold ${
                              item.active
                                ? 'bg-brand-600 text-white shadow-sm'
                                : 'bg-white dark:bg-navy-800 text-navy-600 dark:text-navy-300 border border-navy-200 dark:border-navy-700'
                            }`}
                          >
                            {item.key}
                          </span>
                          <span className="truncate">{item.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right 3D Card: Real-Time Verification Telemetry */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-b from-navy-900 to-navy-950 text-white border border-navy-800 shadow-3d-dark flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-teal-400">
                        Live Matrix
                      </span>
                      <Lock className="h-3.5 w-3.5 text-teal-400" />
                    </div>
                    <div>
                      <div className="text-2xl font-black tracking-tight text-white">98.4%</div>
                      <p className="text-[11px] text-navy-300 mt-0.5">
                        Class response completion • RLS Key Masked
                      </p>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                      {['✓', '✓', '✓', '½', '✓', '✓', '✗', '✓'].map((sym, i) => (
                        <div
                          key={i}
                          className={`h-7 rounded-lg flex items-center justify-center text-[11px] font-bold border ${
                            sym === '✓'
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                              : sym === '½'
                              ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                              : 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                          }`}
                        >
                          {sym}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Assessment Modes Highlight — 3D Sculpted Bento Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14">
          <Badge variant="teal">3 Adaptive Delivery Formats</Badge>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-navy-950 dark:text-white mt-3.5">
            Designed for every classroom dynamic
          </h2>
          <p className="text-navy-600 dark:text-navy-400 text-sm sm:text-base mt-2.5">
            Choose how questions and feedback flow between teacher and student.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card hoverEffect className="relative overflow-hidden border-t-4 border-t-brand-500">
            <CardContent className="space-y-4 p-7">
              <div className="icon-3d-orb h-12 w-12 rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-600 dark:from-brand-950 dark:to-brand-900/60 dark:text-brand-400 border border-brand-200/80 dark:border-brand-800 flex items-center justify-center">
                <Zap className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold tracking-tight text-navy-950 dark:text-white">Teacher-Paced</h3>
              <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
                Control question advancement synchronously for the entire auditorium. Facilitate
                active class discussion before unlocking subsequent questions.
              </p>
              <div className="pt-3 border-t border-navy-100 dark:border-navy-800/80 flex items-center gap-2 text-xs font-semibold text-brand-600 dark:text-brand-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Live whole-class synchronization</span>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect className="relative overflow-hidden border-t-4 border-t-teal-600">
            <CardContent className="space-y-4 p-7">
              <div className="icon-3d-orb h-12 w-12 rounded-2xl bg-gradient-to-b from-teal-50 to-teal-100/80 text-teal-600 dark:from-teal-950 dark:to-teal-900/60 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800 flex items-center justify-center">
                <Clock className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold tracking-tight text-navy-950 dark:text-white">Student-Paced</h3>
              <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
                Students navigate assessment questions independently with countdown timers, review
                flags, and server-enforced submission deadlines.
              </p>
              <div className="pt-3 border-t border-navy-100 dark:border-navy-800/80 flex items-center gap-2 text-xs font-semibold text-teal-600 dark:text-teal-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Autosave &amp; resilient recovery</span>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect className="relative overflow-hidden border-t-4 border-t-navy-800 dark:border-t-navy-400">
            <CardContent className="space-y-4 p-7">
              <div className="icon-3d-orb h-12 w-12 rounded-2xl bg-gradient-to-b from-navy-50 to-navy-100 text-navy-800 dark:from-navy-800 dark:to-navy-900 dark:text-navy-200 border border-navy-200/80 dark:border-navy-700 flex items-center justify-center">
                <BarChart3 className="h-5 w-5" />
              </div>
              <h3 className="text-xl font-bold tracking-tight text-navy-950 dark:text-white">Practice Mode</h3>
              <p className="text-sm text-navy-600 dark:text-navy-400 leading-relaxed">
                Provides instant explanations and pedagogical rationales following each response
                for formative self-study and clinical case mastery.
              </p>
              <div className="pt-3 border-t border-navy-100 dark:border-navy-800/80 flex items-center gap-2 text-xs font-semibold text-navy-800 dark:text-navy-300">
                <CheckCircle2 className="h-4 w-4" />
                <span>Instant pedagogical feedback</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 3D Architectural Security Vault Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        <div className="p-6 sm:p-12 rounded-3xl bg-gradient-to-br from-navy-900 via-navy-950 to-navy-900 text-white relative overflow-hidden border border-navy-800 shadow-3d-dark">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-brand-500/15 blur-3xl"
          />
          <div className="relative z-10 mx-auto max-w-3xl">
            <div className="space-y-6">
              <Badge variant="teal">Integrity by Design</Badge>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em]">
                Zero-Trust Security &amp; Confidential Answer Keys
              </h2>
              <p className="text-navy-300 text-sm sm:text-base leading-relaxed">
                Unlike ordinary web quizzes where correct answers hide in DOM elements or network
                JSON payloads, QuizSphere masks answer keys at the PostgreSQL database level using
                Row Level Security and evaluates responses exclusively on the server.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3">
                <div className="p-4 rounded-2xl bg-navy-900/90 border border-navy-800/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-start gap-3.5">
                  <div className="h-10 w-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5 text-teal-400" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Row Level Security</h4>
                    <p className="text-xs text-navy-400 mt-0.5">PostgreSQL policies protect every table.</p>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-navy-900/90 border border-navy-800/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] flex items-start gap-3.5">
                  <div className="h-10 w-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
                    <Layers className="h-5 w-5 text-teal-400" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">9 Question Types</h4>
                    <p className="text-xs text-navy-400 mt-0.5">MC, numeric tolerance, matching, cases.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
