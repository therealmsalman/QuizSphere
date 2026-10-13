import React, { useState } from 'react';
import {
  Save,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Check,
  CheckCircle2,
  Download,
  ArrowLeft,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Question, QuestionType } from '../../types';
import { DEMO_QUIZZES } from '../../lib/mockData';

export const QuizEditorPage: React.FC = () => {
  const initialQuiz = DEMO_QUIZZES[0]!;
  const [title, setTitle] = useState(initialQuiz.title);
  const [description, setDescription] = useState(initialQuiz.description || '');
  const [topic, setTopic] = useState(initialQuiz.topic || 'Biochemistry');
  const [difficulty, setDifficulty] = useState(initialQuiz.difficulty);
  const [timeLimit, setTimeLimit] = useState(initialQuiz.time_limit_minutes || 20);
  const [passingScore, setPassingScore] = useState(initialQuiz.passing_score);
  const [allowPartial, setAllowPartial] = useState(true);
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [questions, setQuestions] = useState<Question[]>(initialQuiz.questions || []);
  const [activeQuestionId, setActiveQuestionId] = useState<string>(
    initialQuiz.questions?.[0]?.id || ''
  );
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');

  const handleAddQuestion = (type: QuestionType) => {
    const newId = `q-${Date.now()}`;
    const newQuestion: Question = {
      id: newId,
      quiz_id: initialQuiz.id,
      order_index: questions.length,
      type,
      prompt: 'New Question Prompt — Enter your question text here...',
      marks: 1.0,
      negative_marks: 0.0,
      allow_partial_credit: false,
      options:
        type === 'true_false'
          ? [
              { id: `opt-${Date.now()}-1`, question_id: newId, order_index: 0, option_text: 'True', is_correct: true },
              { id: `opt-${Date.now()}-2`, question_id: newId, order_index: 1, option_text: 'False', is_correct: false },
            ]
          : type === 'single_choice' || type === 'multiple_select'
          ? [
              { id: `opt-${Date.now()}-1`, question_id: newId, order_index: 0, option_text: 'Option A', is_correct: true },
              { id: `opt-${Date.now()}-2`, question_id: newId, order_index: 1, option_text: 'Option B', is_correct: false },
              { id: `opt-${Date.now()}-3`, question_id: newId, order_index: 2, option_text: 'Option C', is_correct: false },
            ]
          : [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setQuestions([...questions, newQuestion]);
    setActiveQuestionId(newId);
  };

  const handleDeleteQuestion = (id: string) => {
    const filtered = questions.filter((q) => q.id !== id);
    setQuestions(filtered);
    if (activeQuestionId === id && filtered.length > 0) {
      setActiveQuestionId(filtered[0]!.id);
    }
  };

  const handleMoveQuestion = (index: number, direction: 'up' | 'down') => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === questions.length - 1)
    ) {
      return;
    }
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    const reordered = [...questions];
    const item = reordered[index]!;
    reordered[index] = reordered[targetIndex]!;
    reordered[targetIndex] = item;
    setQuestions(reordered);
  };

  const handleExportJson = () => {
    const data = JSON.stringify(
      { title, description, topic, difficulty, timeLimit, passingScore, questions },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quiz-${title.toLowerCase().replace(/\s+/g, '-')}.json`;
    link.click();
  };

  const activeQuestion = questions.find((q) => q.id === activeQuestionId);

  return (
    <TeacherLayout>
      <div className="space-y-6">
        {/* Header with save & export */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-navy-200 dark:border-navy-800">
          <div className="flex items-center gap-3">
            <Link to="/dashboard">
              <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Back
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-navy-950 dark:text-white">
                Interactive Quiz Editor
              </h1>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-navy-500">
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Draft Autosaved
                </span>
                <span>•</span>
                <span>{questions.length} questions total</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportJson}
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export JSON
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Save className="h-4 w-4" />}
              onClick={() => {
                setSaveStatus('saving');
                setTimeout(() => setSaveStatus('saved'), 400);
              }}
            >
              {saveStatus === 'saving' ? 'Saving...' : 'Save & Publish'}
            </Button>
          </div>
        </div>

        {/* Quiz General Settings Card */}
        <Card>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Input
                  label="Assessment Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cellular Respiration Mastery"
                />
              </div>
              <div>
                <Input
                  label="Subject / Topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Biochemistry"
                />
              </div>
              <div className="md:col-span-3">
                <Input
                  label="Description / Teacher Instructions"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide instructions or learning objectives..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
                  Difficulty Level
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-2 px-3 text-sm text-navy-900 dark:text-navy-50"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
              <div>
                <Input
                  label="Time Limit (Minutes)"
                  type="number"
                  value={timeLimit}
                  onChange={(e) => setTimeLimit(Number(e.target.value))}
                />
              </div>
              <div>
                <Input
                  label="Passing Score (%)"
                  type="number"
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value))}
                />
              </div>
            </div>

            {/* Advanced scoring toggles */}
            <div className="mt-4 pt-4 border-t border-navy-100 dark:border-navy-800 flex flex-wrap items-center gap-6 text-sm">
              <label className="flex items-center gap-2 cursor-pointer text-navy-700 dark:text-navy-300">
                <input
                  type="checkbox"
                  checked={allowPartial}
                  onChange={(e) => setAllowPartial(e.target.checked)}
                  className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Allow Partial Credit (Multiple Select)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-navy-700 dark:text-navy-300">
                <input
                  type="checkbox"
                  checked={negativeMarking}
                  onChange={(e) => setNegativeMarking(e.target.checked)}
                  className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Enable Negative Marking for Incorrect Choices</span>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Two-Column Question Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Question Navigator */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-950 dark:text-white">Question Items</h3>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddQuestion('single_choice')}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Question
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              {questions.map((q, idx) => {
                const isSelected = q.id === activeQuestionId;
                return (
                  <div
                    key={q.id}
                    onClick={() => setActiveQuestionId(q.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 text-navy-950 dark:text-white shadow-sm ring-1 ring-brand-500'
                        : 'border-navy-200 dark:border-navy-800 bg-white dark:bg-navy-900 hover:border-navy-300 text-navy-700 dark:text-navy-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-6 w-6 rounded-md bg-navy-100 dark:bg-navy-800 text-navy-700 dark:text-navy-300 text-xs font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">
                          {q.type.replace('_', ' ')}
                        </p>
                        <p className="text-sm font-medium truncate">{q.prompt}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, 'up')}
                        disabled={idx === 0}
                        className="p-1 rounded hover:bg-navy-200 dark:hover:bg-navy-800 disabled:opacity-30"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, 'down')}
                        disabled={idx === questions.length - 1}
                        className="p-1 rounded hover:bg-navy-200 dark:hover:bg-navy-800 disabled:opacity-30"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-1 rounded hover:bg-red-100 text-red-600 dark:hover:bg-red-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Active Question Detail Editor */}
          <div className="lg:col-span-2">
            {activeQuestion ? (
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CardTitle>Edit Question Item</CardTitle>
                      <Badge variant="teal">{activeQuestion.type.replace('_', ' ')}</Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-navy-500">Marks:</span>
                      <input
                        type="number"
                        step="0.5"
                        value={activeQuestion.marks}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setQuestions(
                            questions.map((q) =>
                              q.id === activeQuestion.id ? { ...q, marks: val } : q
                            )
                          );
                        }}
                        className="w-16 rounded border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-2 py-1 text-xs font-bold text-center"
                      />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Prompt Textarea */}
                  <div>
                    <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1.5">
                      Question Prompt
                    </label>
                    <textarea
                      rows={3}
                      value={activeQuestion.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuestions(
                          questions.map((q) =>
                            q.id === activeQuestion.id ? { ...q, prompt: val } : q
                          )
                        );
                      }}
                      className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-3 text-sm text-navy-900 dark:text-navy-50 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>

                  {/* Clinical Scenario Box if type is clinical_case */}
                  {activeQuestion.type === 'clinical_case' && (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                      <label className="block text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-1">
                        Clinical Case Context / Patient Scenario
                      </label>
                      <textarea
                        rows={2}
                        value={activeQuestion.clinical_scenario || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuestions(
                            questions.map((q) =>
                              q.id === activeQuestion.id ? { ...q, clinical_scenario: val } : q
                            )
                          );
                        }}
                        className="w-full rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-navy-900 p-2 text-xs"
                      />
                    </div>
                  )}

                  {/* Options List for Single Choice, Multiple Select, True/False */}
                  {activeQuestion.options && activeQuestion.options.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-navy-800 dark:text-navy-200">
                          Answer Options &amp; Answer Key
                        </label>
                        <span className="text-xs text-navy-500">
                          (Click checkmark to toggle correct answer)
                        </span>
                      </div>

                      <div className="space-y-2">
                        {activeQuestion.options.map((opt) => (
                          <div key={opt.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const updatedOpts = activeQuestion.options!.map((o) => {
                                  if (activeQuestion.type === 'single_choice' || activeQuestion.type === 'true_false') {
                                    return { ...o, is_correct: o.id === opt.id };
                                  } else {
                                    return o.id === opt.id ? { ...o, is_correct: !o.is_correct } : o;
                                  }
                                });
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id ? { ...q, options: updatedOpts } : q
                                  )
                                );
                              }}
                              className={`h-7 w-7 rounded-lg border flex items-center justify-center transition-colors ${
                                opt.is_correct
                                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                  : 'border-navy-300 dark:border-navy-700 hover:bg-navy-100 text-transparent'
                              }`}
                              title={opt.is_correct ? 'Correct Answer' : 'Mark as Correct'}
                            >
                              <Check className="h-4 w-4" />
                            </button>

                            <input
                              type="text"
                              value={opt.option_text}
                              onChange={(e) => {
                                const updatedOpts = activeQuestion.options!.map((o) =>
                                  o.id === opt.id ? { ...o, option_text: e.target.value } : o
                                );
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id ? { ...q, options: updatedOpts } : q
                                  )
                                );
                              }}
                              className="flex-1 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Explanation field */}
                  <div>
                    <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
                      Pedagogical Explanation &amp; Feedback Rationale
                    </label>
                    <textarea
                      rows={2}
                      value={activeQuestion.explanation || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuestions(
                          questions.map((q) =>
                            q.id === activeQuestion.id ? { ...q, explanation: val } : q
                          )
                        );
                      }}
                      placeholder="Shown to students after grading or in Practice Mode..."
                      className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-2.5 text-xs text-navy-900 dark:text-navy-50"
                    />
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="p-12 text-center border rounded-xl border-dashed border-navy-200 text-navy-500">
                Select a question from the list to begin editing.
              </div>
            )}
          </div>
        </div>
      </div>
    </TeacherLayout>
  );
};
