import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  Save,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Card, CardContent } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { DEMO_QUIZZES } from '../../lib/mockData';

export const ExaminationPage: React.FC = () => {
  const navigate = useNavigate();
  const quiz = DEMO_QUIZZES[0]!;
  const questions = quiz.questions || [];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string | string[]>>(() => {
    const saved = localStorage.getItem('quizsphere-exam-answers');
    return saved ? JSON.parse(saved) : {};
  });
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('quizsphere-exam-flagged');
    return saved ? JSON.parse(saved) : {};
  });
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(1200); // 20 mins
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [autosaveIndicator, setAutosaveIndicator] = useState<'saved' | 'saving'>('saved');

  // Autosave to localStorage
  useEffect(() => {
    setAutosaveIndicator('saving');
    localStorage.setItem('quizsphere-exam-answers', JSON.stringify(selectedAnswers));
    localStorage.setItem('quizsphere-exam-flagged', JSON.stringify(flaggedQuestions));
    const timer = setTimeout(() => setAutosaveIndicator('saved'), 300);
    return () => clearTimeout(timer);
  }, [selectedAnswers, flaggedQuestions]);

  // Countdown timer
  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeftSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const currentQ = questions[currentIndex];

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSelectOption = (questionId: string, optionId: string, isMultiple = false) => {
    if (!isMultiple) {
      setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    } else {
      setSelectedAnswers((prev) => {
        const currentList = Array.isArray(prev[questionId]) ? (prev[questionId] as string[]) : [];
        const nextList = currentList.includes(optionId)
          ? currentList.filter((id) => id !== optionId)
          : [...currentList, optionId];
        return { ...prev, [questionId]: nextList };
      });
    }
  };

  const handleTextAnswer = (questionId: string, text: string) => {
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: text }));
  };

  const toggleFlag = (questionId: string) => {
    setFlaggedQuestions((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const answeredCount = Object.keys(selectedAnswers).filter((k) => {
    const val = selectedAnswers[k];
    return Array.isArray(val) ? val.length > 0 : Boolean(val);
  }).length;

  const totalQuestions = questions.length;
  const progressPercent = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const handleSubmitExam = () => {
    setIsSubmitting(true);
    // Clear local storage exam draft
    localStorage.removeItem('quizsphere-exam-answers');
    localStorage.removeItem('quizsphere-exam-flagged');

    setTimeout(() => {
      setIsSubmitting(false);
      navigate('/results/demo-session');
    }, 800);
  };

  if (!currentQ) return null;

  return (
    <div className="min-h-screen bg-navy-50/40 dark:bg-navy-950 flex flex-col text-navy-900 dark:text-navy-50">
      {/* Distraction-Free Exam Topbar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-navy-900/95 backdrop-blur border-b border-navy-200 dark:border-navy-800 px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                BIO99
              </span>
              <h2 className="text-sm sm:text-base font-bold text-navy-950 dark:text-white truncate max-w-xs sm:max-w-md">
                {quiz.title}
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-navy-500 mt-0.5">
              <span>Student: Alex Rivera</span>
              <span>•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                <Save className="h-3 w-3" />
                {autosaveIndicator === 'saving' ? 'Autosaving...' : 'Saved'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border font-mono font-bold text-sm ${
                timeLeftSeconds < 300
                  ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 dark:border-rose-800 animate-pulse'
                  : 'bg-navy-100 dark:bg-navy-800 text-navy-800 dark:text-navy-200 border-navy-200 dark:border-navy-700'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatTimer(timeLeftSeconds)}</span>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsSubmitModalOpen(true)}
              rightIcon={<Send className="h-3.5 w-3.5" />}
            >
              Finish &amp; Submit
            </Button>
          </div>
        </div>

        {/* Top Progress Track */}
        <div className="max-w-5xl mx-auto mt-2 h-1.5 w-full bg-navy-100 dark:bg-navy-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-brand-500 transition-all duration-300 rounded-full"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {/* Main Examination View */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 flex flex-col md:flex-row gap-8">
        {/* Left Column: Focused Question Card */}
        <div className="flex-1 min-w-0 space-y-6">
          <Card className="shadow-sm border-navy-200/90 dark:border-navy-800">
            <CardContent className="p-6 sm:p-8 space-y-6">
              {/* Question metadata row */}
              <div className="flex items-center justify-between pb-4 border-b border-navy-100 dark:border-navy-800">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-navy-500 dark:text-navy-400">
                    Question {currentIndex + 1} of {totalQuestions}
                  </span>
                  <Badge variant="teal">{currentQ.type.replace('_', ' ')}</Badge>
                  <span className="text-xs text-navy-400 font-medium">({currentQ.marks} pts)</span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFlag(currentQ.id)}
                  className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                    flaggedQuestions[currentQ.id]
                      ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700'
                      : 'border-navy-200 dark:border-navy-800 text-navy-500 hover:bg-navy-50 dark:hover:bg-navy-900'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  <span>{flaggedQuestions[currentQ.id] ? 'Flagged for Review' : 'Flag'}</span>
                </button>
              </div>

              {/* Clinical Scenario Box if present */}
              {currentQ.clinical_scenario && (
                <div className="p-4 rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/80 text-xs text-navy-800 dark:text-navy-200 leading-relaxed">
                  <span className="font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300 block mb-1">
                    Clinical Case Scenario
                  </span>
                  {currentQ.clinical_scenario}
                </div>
              )}

              {/* Question Prompt */}
              <h3 className="text-lg sm:text-xl font-semibold text-navy-950 dark:text-white leading-relaxed">
                {currentQ.prompt}
              </h3>

              {/* Question Response Input */}
              <div className="space-y-3 pt-2">
                {currentQ.type === 'numeric' ? (
                  <div className="max-w-xs space-y-2">
                    <label className="block text-xs font-medium text-navy-500">
                      Enter Numeric Value:
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={(selectedAnswers[currentQ.id] as string) || ''}
                      onChange={(e) => handleTextAnswer(currentQ.id, e.target.value)}
                      placeholder="e.g. 2"
                      className="w-full text-lg font-mono font-bold p-3 rounded-xl border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-950 dark:text-white"
                    />
                  </div>
                ) : currentQ.options && currentQ.options.length > 0 ? (
                  currentQ.options.map((option) => {
                    const isMultiple = currentQ.type === 'multiple_select';
                    const answerValue = selectedAnswers[currentQ.id];
                    const isSelected = isMultiple
                      ? Array.isArray(answerValue) && answerValue.includes(option.id)
                      : answerValue === option.id;

                    return (
                      <div
                        key={option.id}
                        onClick={() => handleSelectOption(currentQ.id, option.id, isMultiple)}
                        className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center gap-3.5 select-none ${
                          isSelected
                            ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/40 text-navy-950 dark:text-white ring-2 ring-brand-500/20 shadow-sm'
                            : 'border-navy-200 dark:border-navy-800 bg-white dark:bg-navy-900 hover:border-navy-300 dark:hover:border-navy-700 text-navy-800 dark:text-navy-200'
                        }`}
                      >
                        <div
                          className={`h-5 w-5 rounded-${
                            isMultiple ? 'md' : 'full'
                          } border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'border-brand-600 bg-brand-600 text-white'
                              : 'border-navy-300 dark:border-navy-700'
                          }`}
                        >
                          {isSelected && (
                            <div
                              className={
                                isMultiple
                                  ? 'h-2.5 w-2.5 bg-white rounded-sm'
                                  : 'h-2 w-2 rounded-full bg-white'
                              }
                            />
                          )}
                        </div>
                        <span className="text-sm font-medium leading-relaxed">
                          {option.option_text}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <textarea
                    rows={4}
                    value={(selectedAnswers[currentQ.id] as string) || ''}
                    onChange={(e) => handleTextAnswer(currentQ.id, e.target.value)}
                    placeholder="Type your answer response here..."
                    className="w-full rounded-xl border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 p-3 text-sm"
                  />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between pt-2">
            <Button
              variant="outline"
              size="md"
              disabled={currentIndex === 0}
              onClick={() => setCurrentIndex((prev) => prev - 1)}
              leftIcon={<ChevronLeft className="h-4 w-4" />}
            >
              Previous Question
            </Button>

            <span className="text-xs text-navy-500 hidden sm:inline">
              Progress: {answeredCount} / {totalQuestions} answered
            </span>

            {currentIndex < totalQuestions - 1 ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => setCurrentIndex((prev) => prev + 1)}
                rightIcon={<ChevronRight className="h-4 w-4" />}
              >
                Next Question
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                onClick={() => setIsSubmitModalOpen(true)}
                rightIcon={<Send className="h-4 w-4" />}
              >
                Review &amp; Submit
              </Button>
            )}
          </div>
        </div>

        {/* Right Column: Question Palette */}
        <aside className="w-full md:w-64 shrink-0 space-y-4">
          <Card>
            <CardContent className="p-4 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-500 dark:text-navy-400">
                Question Palette
              </h4>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const ans = selectedAnswers[q.id];
                  const hasAnswer = Array.isArray(ans) ? ans.length > 0 : Boolean(ans);
                  const isFlagged = flaggedQuestions[q.id];
                  const isCurrent = idx === currentIndex;

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-9 w-9 rounded-lg text-xs font-bold transition-all relative flex items-center justify-center ${
                        isCurrent
                          ? 'ring-2 ring-brand-500 ring-offset-2'
                          : ''
                      } ${
                        isFlagged
                          ? 'bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950 dark:text-amber-200'
                          : hasAnswer
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'bg-navy-100 text-navy-700 dark:bg-navy-800 dark:text-navy-300 hover:bg-navy-200'
                      }`}
                    >
                      {idx + 1}
                      {isFlagged && (
                        <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-amber-500 ring-1 ring-white" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="pt-3 border-t border-navy-100 dark:border-navy-800 space-y-1.5 text-[11px] text-navy-500">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-brand-600" />
                  <span>Answered</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-navy-200 dark:bg-navy-800" />
                  <span>Unanswered</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 rounded bg-amber-200" />
                  <span>Flagged for Review</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </aside>
      </main>

      {/* Submission Confirmation Modal */}
      <Modal
        isOpen={isSubmitModalOpen}
        onClose={() => setIsSubmitModalOpen(false)}
        title="Confirm Examination Submission"
        description="Please review your answers before submitting your attempt for grading."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsSubmitModalOpen(false)}
            >
              Continue Test
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              onClick={handleSubmitExam}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              Confirm Official Submission
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-navy-700 dark:text-navy-300">
          <div className="p-4 rounded-xl bg-navy-50 dark:bg-navy-950 border border-navy-200 dark:border-navy-800 grid grid-cols-3 gap-2 text-center">
            <div>
              <span className="text-xs text-navy-500 block">Total</span>
              <span className="text-xl font-bold">{totalQuestions}</span>
            </div>
            <div>
              <span className="text-xs text-navy-500 block">Answered</span>
              <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {answeredCount}
              </span>
            </div>
            <div>
              <span className="text-xs text-navy-500 block">Unanswered</span>
              <span className="text-xl font-bold text-rose-600 dark:text-rose-400">
                {totalQuestions - answeredCount}
              </span>
            </div>
          </div>

          {totalQuestions - answeredCount > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-800">
              ⚠️ You have {totalQuestions - answeredCount} unanswered questions. Unanswered items
              will be scored as 0 points.
            </p>
          )}

          <p className="text-xs text-navy-500">
            Once submitted, your answers are sealed and sent to the server for authoritative
            evaluation. You will not be able to modify your answers.
          </p>
        </div>
      </Modal>
    </div>
  );
};
