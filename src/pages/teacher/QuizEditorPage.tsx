import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Save,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Check,
  CheckCircle2,
  Download,
  Upload,
  ArrowLeft,
  Copy,
  Image as ImageIcon,
  Database,
  Stethoscope,
  HelpCircle,
  AlertCircle,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import { TeacherLayout } from '../../components/layout/TeacherLayout';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Question, QuestionType, Quiz, QuestionOption, QuestionBank, BankQuestion } from '../../types';
import { quizService } from '../../services/quizService';
import { questionBankService } from '../../services/questionBankService';
import { storageService } from '../../services/storageService';
import { validateQuizImport, exportQuizToJson } from '../../lib/quizSchema';
import { useAuth } from '../../context/AuthContext';

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: 'Single Choice',
  multiple_select: 'Multiple Select',
  true_false: 'True / False',
  short_answer: 'Short Answer',
  fill_in_the_blank: 'Fill in the Blank',
  numeric: 'Numeric',
  matching: 'Matching',
  image_based: 'Image Based',
  clinical_case: 'Clinical Case',
};

export const QuizEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const teacherId = profile?.id || '';

  // Quiz Metadata State
  const [quizId, setQuizId] = useState<string>(() => id && id !== 'new' ? id : `qz-temp-${Date.now()}`);
  const quizIdRef = useRef(quizId);
  const [title, setTitle] = useState('New Comprehensive Assessment');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState('General');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [timeLimit, setTimeLimit] = useState<number | undefined>(20);
  const [attemptLimit, setAttemptLimit] = useState<number>(1);
  const [passingScore, setPassingScore] = useState<number>(65);
  const [allowPreviousEditing, setAllowPreviousEditing] = useState(true);
  const [feedbackRelease, setFeedbackRelease] = useState<'immediate_score' | 'post_exam' | 'manual_release'>('immediate_score');
  const [availableFrom, setAvailableFrom] = useState<string>('');
  const [availableUntil, setAvailableUntil] = useState<string>('');

  // Settings State
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [allowPartial, setAllowPartial] = useState(true);
  const [negativeMarking, setNegativeMarking] = useState(false);

  // Questions State
  const [questions, setQuestions] = useState<Question[]>([]);
  const [activeQuestionId, setActiveQuestionId] = useState<string>('');
  const [isQuestionTypeMenuOpen, setIsQuestionTypeMenuOpen] = useState(false);

  // Autosave and Loading State
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const hasInitialized = useRef(false);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Autosaves may be triggered again while an earlier save is still writing
  // questions/options/answer keys. Keep them in order so a stale partial write
  // cannot race the latest imported or edited question set.
  const saveQueueRef = useRef<Promise<Quiz | undefined>>(Promise.resolve(undefined));

  // Modals State
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [questionBanks, setQuestionBanks] = useState<QuestionBank[]>([]);
  const [selectedBankId, setSelectedBankId] = useState<string>('');
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);

  // 1. Initial Load of Quiz
  useEffect(() => {
    let isMounted = true;
    async function loadQuiz() {
      setIsLoading(true);
      if (id && id !== 'new') {
        const found = await quizService.getQuizById(id);
        if (found && isMounted) {
          quizIdRef.current = found.id;
          setQuizId(found.id);
          setTitle(found.title);
          setDescription(found.description || '');
          setTopic(found.topic || 'General');
          setDifficulty(found.difficulty);
          setTimeLimit(found.time_limit_minutes);
          setAttemptLimit(found.attempt_limit);
          setPassingScore(found.passing_score);
          setAllowPreviousEditing(found.allow_previous_editing);
          setFeedbackRelease(found.feedback_release);
          setAvailableFrom(found.available_from || '');
          setAvailableUntil(found.available_until || '');
          setShuffleQuestions(Boolean(found.settings.shuffle_questions));
          setShuffleOptions(Boolean(found.settings.shuffle_options));
          setAllowPartial(Boolean(found.settings.allow_partial_credit ?? true));
          setNegativeMarking(Boolean(found.settings.enable_negative_marking));
          setQuestions(found.questions || []);
          if (found.questions && found.questions.length > 0) {
            setActiveQuestionId(found.questions[0]!.id);
          }
        }
      } else {
        // Begin with a clean draft. A pre-saved demo question conflicts with
        // order 0 when JSON import replaces the draft with its own Q1.
        setQuestions([]);
        setActiveQuestionId('');
      }
      setIsLoading(false);
      hasInitialized.current = true;
    }
    loadQuiz();
    return () => {
      isMounted = false;
    };
  }, [id]);

  // 2. Perform Save
  const performSave = useCallback(
    async (publishStatus?: boolean) => {
      // A queued debounce save always writes a draft. Cancel it when the user
      // explicitly publishes so it cannot run afterward and unpublish the quiz.
      if (publishStatus !== undefined && saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      const saveOperation = saveQueueRef.current.catch(() => undefined).then(async () => {
        setSaveStatus('saving');
        setSaveError(null);
        try {
        // Reserve one persistent ID before awaiting network work so overlapping autosaves
        // cannot each create a separate quiz from the same temporary editor ID.
        if (!quizIdRef.current || quizIdRef.current.startsWith('qz-temp-') || quizIdRef.current.startsWith('new-')) {
          quizIdRef.current = crypto.randomUUID();
        }
        const persistentQuizId = quizIdRef.current;
        setQuizId(persistentQuizId);

        const quizPayload: Partial<Quiz> = {
          id: persistentQuizId,
          teacher_id: teacherId,
          title: title.trim() || 'Untitled Assessment',
          description,
          topic,
          difficulty,
          is_published: publishStatus !== undefined ? publishStatus : false,
          is_archived: false,
          time_limit_minutes: timeLimit,
          attempt_limit: attemptLimit,
          passing_score: passingScore,
          allow_previous_editing: allowPreviousEditing,
          feedback_release: feedbackRelease,
          available_from: availableFrom || null,
          available_until: availableUntil || null,
          settings: {
            shuffle_questions: shuffleQuestions,
            shuffle_options: shuffleOptions,
            allow_partial_credit: allowPartial,
            enable_negative_marking: negativeMarking,
          },
        };

        const saved = await quizService.saveQuiz(quizPayload, questions);
        setQuizId(saved.id);
        const savedQuestions = saved.questions || [];
        const questionIdsChanged = savedQuestions.some((savedQuestion, index) => {
          const currentQuestion = questions[index];
          return (
            !currentQuestion ||
            currentQuestion.id !== savedQuestion.id ||
            currentQuestion.options?.some((option, optionIndex) =>
              option.id !== savedQuestion.options?.[optionIndex]?.id
            )
          );
        });
        if (questionIdsChanged) {
          setQuestions(savedQuestions);
          const activeIndex = questions.findIndex((question) => question.id === activeQuestionId);
          if (activeIndex >= 0 && savedQuestions[activeIndex]) {
            setActiveQuestionId(savedQuestions[activeIndex]!.id);
          }
        }
          setSaveStatus('saved');
          setSaveError(null);
          return saved;
        } catch (err) {
          console.error('Failed to save quiz:', err);
          setSaveStatus('unsaved');
          setSaveError(err instanceof Error ? err.message : 'Unknown save error.');
          return undefined;
        }
      });
      saveQueueRef.current = saveOperation;
      return saveOperation;
    },
    [
      teacherId,
      title,
      description,
      topic,
      difficulty,
      timeLimit,
      attemptLimit,
      passingScore,
      allowPreviousEditing,
      feedbackRelease,
      availableFrom,
      availableUntil,
      shuffleQuestions,
      shuffleOptions,
      allowPartial,
      negativeMarking,
      questions,
    ]
  );

  // 3. Debounced Autosave Trigger on state changes
  useEffect(() => {
    if (!hasInitialized.current || isLoading) return;

    setSaveStatus('unsaved');
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      performSave();
    }, 1500);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [
    title,
    description,
    topic,
    difficulty,
    timeLimit,
    attemptLimit,
    passingScore,
    allowPreviousEditing,
    feedbackRelease,
    availableFrom,
    availableUntil,
    shuffleQuestions,
    shuffleOptions,
    allowPartial,
    negativeMarking,
    questions,
    performSave,
    isLoading,
  ]);

  // Question Management Helpers
  const handleAddQuestion = (type: QuestionType) => {
    const newId = crypto.randomUUID();
    let newOptions: QuestionOption[] = [];
    let metadata: Record<string, unknown> = {};

    switch (type) {
      case 'single_choice':
      case 'multiple_select':
      case 'image_based':
      case 'clinical_case':
        newOptions = [
          { id: crypto.randomUUID(), order_index: 0, option_text: 'Option A', is_correct: true },
          { id: crypto.randomUUID(), order_index: 1, option_text: 'Option B', is_correct: false },
          { id: crypto.randomUUID(), order_index: 2, option_text: 'Option C', is_correct: false },
          { id: crypto.randomUUID(), order_index: 3, option_text: 'Option D', is_correct: false },
        ];
        break;
      case 'true_false':
        newOptions = [
          { id: crypto.randomUUID(), order_index: 0, option_text: 'True', is_correct: true },
          { id: crypto.randomUUID(), order_index: 1, option_text: 'False', is_correct: false },
        ];
        break;
      case 'short_answer':
      case 'fill_in_the_blank':
        metadata = {
          accepted_answers: ['Sample Answer'],
        };
        break;
      case 'numeric':
        metadata = {
          numeric_target: 10,
          numeric_tolerance: 0.1,
        };
        break;
      case 'matching':
        metadata = {
          matching_pairs: [
            { left_id: 'left-1', left_text: 'Premise 1', right_option_id: 'right-1', right_text: 'Match 1' },
            { left_id: 'left-2', left_text: 'Premise 2', right_option_id: 'right-2', right_text: 'Match 2' },
          ],
        };
        break;
    }

    const newQuestion: Question = {
      id: newId,
      quiz_id: quizId,
      order_index: questions.length,
      type,
      prompt: `New ${QUESTION_TYPE_LABELS[type]} question prompt...`,
      clinical_scenario: type === 'clinical_case' ? 'Enter patient clinical context / vignette...' : undefined,
      explanation: 'Explanation provided to students after grading...',
      marks: 1.0,
      negative_marks: 0.0,
      allow_partial_credit: type === 'multiple_select' || type === 'matching',
      options: newOptions,
      metadata,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setQuestions([...questions, newQuestion]);
    setActiveQuestionId(newId);
  };

  const handleDeleteQuestion = (idToDelete: string) => {
    const filtered = questions.filter((q) => q.id !== idToDelete);
    setQuestions(filtered);
    if (activeQuestionId === idToDelete && filtered.length > 0) {
      setActiveQuestionId(filtered[0]!.id);
    }
  };

  const handleDuplicateQuestion = (qToDup: Question) => {
    const newId = crypto.randomUUID();
    const duplicated: Question = {
      ...qToDup,
      id: newId,
      order_index: questions.length,
      prompt: `${qToDup.prompt} (Copy)`,
      options: qToDup.options?.map((opt) => ({
        ...opt,
        id: crypto.randomUUID(),
      })),
    };
    setQuestions([...questions, duplicated]);
    setActiveQuestionId(newId);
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

  // Export JSON
  const handleExportJson = () => {
    const currentQuiz: Quiz = {
      id: quizId,
      teacher_id: teacherId,
      title,
      description,
      topic,
      difficulty,
      is_published: false,
      is_archived: false,
      time_limit_minutes: timeLimit,
      attempt_limit: attemptLimit,
      passing_score: passingScore,
      allow_previous_editing: allowPreviousEditing,
      feedback_release: feedbackRelease,
      available_from: availableFrom || null,
      available_until: availableUntil || null,
      settings: {
        shuffle_questions: shuffleQuestions,
        shuffle_options: shuffleOptions,
        allow_partial_credit: allowPartial,
        enable_negative_marking: negativeMarking,
      },
      questions,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const jsonString = exportQuizToJson(currentQuiz);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `quizsphere-${title.toLowerCase().replace(/[^a-z0-9]/g, '-') || 'quiz'}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Import JSON Modal Handlers
  const handleValidateAndImport = () => {
    const result = validateQuizImport(importJsonText);
    if (!result.valid) {
      setImportErrors(result.errors);
      return;
    }

    setImportErrors([]);
    const imported = result.data!;
    setTitle(imported.title || title);
    setDescription(imported.description || '');
    setTopic(imported.topic || topic);
    setDifficulty(imported.difficulty || difficulty);
    setTimeLimit(imported.time_limit_minutes);
    setPassingScore(imported.passing_score || passingScore);
    setAttemptLimit(imported.attempt_limit || 1);
    setShuffleQuestions(Boolean(imported.settings?.shuffle_questions));
    setShuffleOptions(Boolean(imported.settings?.shuffle_options));
    setAllowPartial(Boolean(imported.settings?.allow_partial_credit ?? true));
    setNegativeMarking(Boolean(imported.settings?.enable_negative_marking));
    setQuestions(imported.questions || []);
    if (imported.questions && imported.questions.length > 0) {
      setActiveQuestionId(imported.questions[0]!.id);
    }
    setIsImportModalOpen(false);
    setImportJsonText('');
  };

  // Question Bank Integration Handlers
  const handleOpenBankModal = async () => {
    setIsBankModalOpen(true);
    const banks = await questionBankService.getQuestionBanks(teacherId);
    setQuestionBanks(banks);
    if (banks.length > 0) {
      setSelectedBankId(banks[0]!.id);
      const items = await questionBankService.getBankQuestions(banks[0]!.id);
      setBankQuestions(items);
    }
  };

  const handleBankChange = async (bankId: string) => {
    setSelectedBankId(bankId);
    const items = await questionBankService.getBankQuestions(bankId);
    setBankQuestions(items);
  };

  const handleImportBankQuestion = (bq: BankQuestion) => {
    const converted = questionBankService.convertBankQuestionsToQuizQuestions([bq], quizId);
    setQuestions([...questions, ...converted]);
    if (converted[0]) {
      setActiveQuestionId(converted[0].id);
    }
  };

  const handleImportAllBankQuestions = () => {
    const converted = questionBankService.convertBankQuestionsToQuizQuestions(bankQuestions, quizId);
    setQuestions([...questions, ...converted]);
    if (converted[0]) {
      setActiveQuestionId(converted[0].id);
    }
    setIsBankModalOpen(false);
  };

  const activeQuestion = questions.find((q) => q.id === activeQuestionId);

  return (
    <TeacherLayout>
      <div className="space-y-6">
        {/* Top Header & Save Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-navy-200 dark:border-navy-800">
          <div className="flex items-center gap-3">
            <Link to="/quizzes">
              <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                Quizzes
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-navy-950 dark:text-white">
                Interactive Assessment Studio
              </h1>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-navy-500">
                {saveStatus === 'saved' && (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    All changes saved
                  </span>
                )}
                {saveStatus === 'saving' && (
                  <span className="flex items-center gap-1 text-brand-600 dark:text-brand-400 font-medium">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    Autosaving draft...
                  </span>
                )}
                {saveStatus === 'unsaved' && (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Unsaved edits{saveError ? ` — ${saveError}` : ''}
                  </span>
                )}
                <span>•</span>
                <span>{questions.length} questions configured</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleOpenBankModal}
              leftIcon={<Database className="h-4 w-4 text-brand-600" />}
            >
              From Question Bank
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsImportModalOpen(true)}
              leftIcon={<Upload className="h-4 w-4" />}
            >
              Import JSON
            </Button>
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
              isLoading={isPublishing}
              disabled={isPublishing}
              onClick={async () => {
                setIsPublishing(true);
                try {
                  const saved = await performSave(true);
                  if (saved) navigate('/quizzes');
                } finally {
                  setIsPublishing(false);
                }
              }}
            >
              {isPublishing ? 'Saving & Publishing…' : 'Save & Publish'}
            </Button>
          </div>
        </div>

        {/* Global Quiz Settings Card */}
        <Card>
          <CardHeader>
            <CardTitle>Assessment Parameters &amp; Delivery Configuration</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Input
                  label="Assessment Title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Molecular Genetics & Cellular Respiration"
                />
              </div>
              <div>
                <Input
                  label="Discipline / Topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Biochemistry"
                />
              </div>
              <div className="md:col-span-3">
                <Input
                  label="Teacher Instructions & Learning Objectives"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide examination instructions or curriculum references..."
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
                  <option value="easy">Easy (Foundational)</option>
                  <option value="medium">Medium (Standard)</option>
                  <option value="hard">Hard (Advanced / Clinical)</option>
                </select>
              </div>

              <div>
                <Input
                  label="Time Limit (Minutes)"
                  type="number"
                  value={timeLimit ?? ''}
                  onChange={(e) => setTimeLimit(e.target.value ? Number(e.target.value) : undefined)}
                  placeholder="No limit"
                />
              </div>

              <div>
                <Input
                  label="Passing Benchmark (%)"
                  type="number"
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value))}
                />
              </div>

              <div>
                <Input
                  label="Attempt Limit"
                  type="number"
                  value={attemptLimit}
                  onChange={(e) => setAttemptLimit(Number(e.target.value))}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
                  Feedback &amp; Results Release
                </label>
                <select
                  value={feedbackRelease}
                  onChange={(e) =>
                    setFeedbackRelease(
                      e.target.value as 'immediate_score' | 'post_exam' | 'manual_release'
                    )
                  }
                  className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-2 px-3 text-sm text-navy-900 dark:text-navy-50"
                >
                  <option value="immediate_score">Show score immediately after submission</option>
                  <option value="post_exam">Show scores when the teacher ends the session</option>
                  <option value="manual_release">Keep scores hidden until the teacher releases them</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
                  Available Window (Start - End)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="datetime-local"
                    value={availableFrom}
                    onChange={(e) => setAvailableFrom(e.target.value)}
                    className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-1.5 text-xs text-navy-900 dark:text-navy-50"
                    title="Available From"
                  />
                  <input
                    type="datetime-local"
                    value={availableUntil}
                    onChange={(e) => setAvailableUntil(e.target.value)}
                    className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-1.5 text-xs text-navy-900 dark:text-navy-50"
                    title="Available Until"
                  />
                </div>
              </div>
            </div>

            {/* Delivery Toggles */}
            <div className="pt-3 border-t border-navy-100 dark:border-navy-800 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-navy-700 dark:text-navy-300">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Randomize Question Order</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-navy-700 dark:text-navy-300">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Randomize Choice Options</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-navy-700 dark:text-navy-300">
                <input
                  type="checkbox"
                  checked={allowPreviousEditing}
                  onChange={(e) => setAllowPreviousEditing(e.target.checked)}
                  className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Allow Revisiting Previous Questions</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-navy-700 dark:text-navy-300">
                <input
                  type="checkbox"
                  checked={negativeMarking}
                  onChange={(e) => setNegativeMarking(e.target.checked)}
                  className="rounded border-navy-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Negative Marking for Errors</span>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Two-Column Editor: Navigator & Detail */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Question Navigator */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-950 dark:text-white">Question Navigator</h3>
              <div className="relative">
                <Button
                  variant="outline"
                  size="sm"
                  aria-expanded={isQuestionTypeMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setIsQuestionTypeMenuOpen((open) => !open)}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add Question
                </Button>
                {/* 9-Type Dropdown Menu */}
                {isQuestionTypeMenuOpen && <div role="menu" className="absolute right-0 top-full mt-1 w-64 max-h-[min(70dvh,28rem)] overflow-y-auto bg-white dark:bg-navy-900 border border-navy-200 dark:border-navy-700 rounded-xl shadow-xl z-20 py-1">
                  {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        handleAddQuestion(t);
                        setIsQuestionTypeMenuOpen(false);
                      }}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm hover:bg-brand-50 dark:hover:bg-brand-950/40 text-navy-800 dark:text-navy-200"
                    >
                      <span>{QUESTION_TYPE_LABELS[t]}</span>
                      {t === 'clinical_case' && <Stethoscope className="h-3.5 w-3.5 text-amber-500" />}
                      {t === 'image_based' && <ImageIcon className="h-3.5 w-3.5 text-teal-500" />}
                    </button>
                  ))}
                </div>}
              </div>
            </div>

            <div className="space-y-2 max-h-[700px] overflow-y-auto pr-1">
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
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-navy-400">
                            {QUESTION_TYPE_LABELS[q.type] || q.type}
                          </span>
                          <span className="text-[10px] font-bold text-brand-600 dark:text-brand-400">
                            ({q.marks} pts)
                          </span>
                        </div>
                        <p className="text-sm font-medium truncate">{q.prompt}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, 'up')}
                        disabled={idx === 0}
                        title="Move Up"
                        aria-label="Move question up"
                        className="p-1 rounded hover:bg-navy-200 dark:hover:bg-navy-800 disabled:opacity-30"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, 'down')}
                        disabled={idx === questions.length - 1}
                        title="Move Down"
                        aria-label="Move question down"
                        className="p-1 rounded hover:bg-navy-200 dark:hover:bg-navy-800 disabled:opacity-30"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateQuestion(q)}
                        title="Duplicate Question"
                        aria-label="Duplicate question"
                        className="p-1 rounded hover:bg-navy-200 dark:hover:bg-navy-800"
                      >
                        <Copy className="h-3.5 w-3.5 text-navy-500" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q.id)}
                        title="Delete Question"
                        aria-label="Delete question"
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

          {/* Right Column: Active Question Item Editor */}
          <div className="lg:col-span-2">
            {activeQuestion ? (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <CardTitle>Edit Question Item</CardTitle>
                      <Badge variant="teal">{QUESTION_TYPE_LABELS[activeQuestion.type]}</Badge>
                    </div>
                    <div className="flex items-center gap-4 text-xs font-medium">
                      <div className="flex items-center gap-1.5">
                        <span>Marks:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={activeQuestion.marks}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setQuestions(
                              questions.map((q) =>
                                q.id === activeQuestion.id ? { ...q, marks: val } : q
                              )
                            );
                          }}
                          className="w-16 rounded border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-2 py-1 text-xs font-bold text-center"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span>Negative:</span>
                        <input
                          type="number"
                          step="0.25"
                          min="0"
                          value={activeQuestion.negative_marks}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value));
                            setQuestions(
                              questions.map((q) =>
                                q.id === activeQuestion.id ? { ...q, negative_marks: val } : q
                              )
                            );
                          }}
                          className="w-16 rounded border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-2 py-1 text-xs font-bold text-center"
                        />
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Clinical Scenario Box */}
                  {activeQuestion.type === 'clinical_case' && (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                      <div className="flex items-center gap-2 mb-1.5">
                        <Stethoscope className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                        <label className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Clinical Vignette / Patient Case Presentation
                        </label>
                      </div>
                      <textarea
                        rows={3}
                        value={activeQuestion.clinical_scenario || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuestions(
                            questions.map((q) =>
                              q.id === activeQuestion.id ? { ...q, clinical_scenario: val } : q
                            )
                          );
                        }}
                        placeholder="e.g. A 45-year-old female presents to the emergency department with acute onset right upper quadrant pain..."
                        className="w-full rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-navy-900 p-2 text-xs"
                      />
                    </div>
                  )}

                  {/* Image Preview & Upload Box for Image-Based Question */}
                  {activeQuestion.type === 'image_based' && (
                    <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ImageIcon className="h-4 w-4 text-teal-700 dark:text-teal-400" />
                          <label className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                            Diagnostic Image / Diagram
                          </label>
                        </div>
                        <span className="text-[11px] text-teal-600 dark:text-teal-400">
                          PNG, JPG, WebP, SVG (Max 5 MB)
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 items-center">
                        <input
                          type="text"
                          value={activeQuestion.media_url || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuestions(
                              questions.map((q) =>
                                q.id === activeQuestion.id ? { ...q, media_url: val } : q
                              )
                            );
                          }}
                          placeholder="https://example.com/images/diagram.png or upload below"
                          className="flex-1 rounded-md border border-teal-300 dark:border-teal-700 bg-white dark:bg-navy-900 p-2 text-xs font-mono"
                        />
                        <label className="shrink-0 cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-sm transition-colors">
                          <UploadCloud className="h-3.5 w-3.5" />
                          <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingImage}
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                setUploadingImage(true);
                                const res = await storageService.uploadQuizImage(file, teacherId);
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id ? { ...q, media_url: res.publicUrl } : q
                                  )
                                );
                              } catch (err: unknown) {
                                alert(err instanceof Error ? err.message : 'Image upload failed');
                              } finally {
                                setUploadingImage(false);
                              }
                            }}
                          />
                        </label>
                      </div>

                      {activeQuestion.media_url && (
                        <div className="mt-2 max-h-48 overflow-hidden rounded-lg border border-teal-200 dark:border-teal-800 flex flex-col items-center bg-white dark:bg-navy-950 p-2">
                          <img
                            src={activeQuestion.media_url}
                            alt="Question Media Preview"
                            className="max-h-40 object-contain rounded"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setQuestions(
                                questions.map((q) =>
                                  q.id === activeQuestion.id ? { ...q, media_url: '' } : q
                                )
                              );
                            }}
                            className="mt-1 text-[11px] text-rose-600 hover:underline"
                          >
                            Remove image
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Question Prompt */}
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

                  {/* TYPE-SPECIFIC OPTION / ANSWER RUBRICS */}

                  {/* 1. Choice Options (Single Choice, Multiple Select, Image Based, Clinical Case) */}
                  {['single_choice', 'multiple_select', 'image_based', 'clinical_case'].includes(
                    activeQuestion.type
                  ) && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <label className="text-sm font-medium text-navy-800 dark:text-navy-200">
                          Answer Options &amp; Confidential Answer Key
                        </label>
                        <span className="text-xs text-navy-500">
                          {activeQuestion.type === 'multiple_select'
                            ? '(Check all correct options)'
                            : '(Click checkmark to set correct answer)'}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {activeQuestion.options?.map((opt) => (
                          <div key={opt.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const updatedOpts = activeQuestion.options!.map((o) => {
                                  if (activeQuestion.type === 'multiple_select') {
                                    return o.id === opt.id ? { ...o, is_correct: !o.is_correct } : o;
                                  } else {
                                    return { ...o, is_correct: o.id === opt.id };
                                  }
                                });
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id ? { ...q, options: updatedOpts } : q
                                  )
                                );
                              }}
                              className={`h-7 w-7 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                                opt.is_correct
                                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                                  : 'border-navy-300 dark:border-navy-700 hover:bg-navy-100 dark:hover:bg-navy-800 text-transparent'
                              }`}
                              title={opt.is_correct ? 'Correct Option' : 'Mark Correct'}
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

                            <button
                              type="button"
                              onClick={() => {
                                const updatedOpts = activeQuestion.options!.filter((o) => o.id !== opt.id);
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id ? { ...q, options: updatedOpts } : q
                                  )
                                );
                              }}
                              className="p-1 rounded text-navy-400 hover:text-red-600"
                              title="Delete Option"
                              aria-label="Delete option"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const newOpt: QuestionOption = {
                            id: crypto.randomUUID(),
                            order_index: activeQuestion.options?.length || 0,
                            option_text: `Option ${String.fromCharCode(65 + (activeQuestion.options?.length || 0))}`,
                            is_correct: false,
                          };
                          setQuestions(
                            questions.map((q) =>
                              q.id === activeQuestion.id
                                ? { ...q, options: [...(q.options || []), newOpt] }
                                : q
                            )
                          );
                        }}
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Add Option Choice
                      </Button>
                    </div>
                  )}

                  {/* 2. True / False Rubric */}
                  {activeQuestion.type === 'true_false' && (
                    <div className="space-y-3">
                      <label className="text-sm font-medium text-navy-800 dark:text-navy-200">
                        Designate Correct Key (True or False)
                      </label>
                      <div className="flex gap-4">
                        {['True', 'False'].map((tfVal) => {
                          const isTrueCorrect =
                            activeQuestion.options?.find((o) => o.option_text === 'True')?.is_correct ?? true;
                          const isSelected = tfVal === 'True' ? isTrueCorrect : !isTrueCorrect;

                          return (
                            <button
                              key={tfVal}
                              type="button"
                              onClick={() => {
                                const updatedOpts: QuestionOption[] = [
                                  { id: 'opt-tf-1', order_index: 0, option_text: 'True', is_correct: tfVal === 'True' },
                                  { id: 'opt-tf-2', order_index: 1, option_text: 'False', is_correct: tfVal === 'False' },
                                ];
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id ? { ...q, options: updatedOpts } : q
                                  )
                                );
                              }}
                              className={`flex-1 py-3 px-4 rounded-xl border text-center font-bold text-sm transition-all ${
                                isSelected
                                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-md'
                                  : 'bg-white dark:bg-navy-900 border-navy-200 dark:border-navy-700 text-navy-800 dark:text-navy-200 hover:border-brand-400'
                              }`}
                            >
                              {tfVal}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 3. Short Answer & Fill in the Blank Rubric */}
                  {['short_answer', 'fill_in_the_blank'].includes(activeQuestion.type) && (
                    <div className="space-y-3">
                      <label className="text-sm font-medium text-navy-800 dark:text-navy-200">
                        Accepted Text Answers (Case-insensitive matching)
                      </label>
                      <div className="space-y-2">
                        {((activeQuestion.metadata?.accepted_answers as string[]) || ['']).map(
                          (ans, aIdx) => (
                            <div key={aIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={ans}
                                onChange={(e) => {
                                  const current = [
                                    ...((activeQuestion.metadata?.accepted_answers as string[]) || []),
                                  ];
                                  current[aIdx] = e.target.value;
                                  setQuestions(
                                    questions.map((q) =>
                                      q.id === activeQuestion.id
                                        ? { ...q, metadata: { ...q.metadata, accepted_answers: current } }
                                        : q
                                    )
                                  );
                                }}
                                placeholder="e.g. Mitochondria, mitochondrion"
                                className="flex-1 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-sm"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const current = (
                                    (activeQuestion.metadata?.accepted_answers as string[]) || []
                                  ).filter((_, idx) => idx !== aIdx);
                                  setQuestions(
                                    questions.map((q) =>
                                      q.id === activeQuestion.id
                                        ? { ...q, metadata: { ...q.metadata, accepted_answers: current } }
                                        : q
                                    )
                                  );
                                }}
                                className="p-1 rounded text-navy-400 hover:text-red-600"
                                title="Delete Answer"
                                aria-label="Delete answer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const current = [
                            ...((activeQuestion.metadata?.accepted_answers as string[]) || []),
                            '',
                          ];
                          setQuestions(
                            questions.map((q) =>
                              q.id === activeQuestion.id
                                ? { ...q, metadata: { ...q.metadata, accepted_answers: current } }
                                : q
                            )
                          );
                        }}
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Add Accepted Variant
                      </Button>
                    </div>
                  )}

                  {/* 4. Numeric Rubric */}
                  {activeQuestion.type === 'numeric' && (
                    <div className="space-y-3">
                      <label className="text-sm font-medium text-navy-800 dark:text-navy-200">
                        Numeric Target &amp; Precision Tolerance
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                          label="Target Value"
                          type="number"
                          step="any"
                          value={
                            typeof activeQuestion.metadata?.numeric_target === 'number'
                              ? activeQuestion.metadata.numeric_target
                              : ''
                          }
                          onChange={(e) => {
                            const val = e.target.value !== '' ? Number(e.target.value) : undefined;
                            setQuestions(
                              questions.map((q) =>
                                q.id === activeQuestion.id
                                  ? { ...q, metadata: { ...q.metadata, numeric_target: val } }
                                  : q
                              )
                            );
                          }}
                          placeholder="e.g. 9.81"
                        />
                        <Input
                          label="Tolerance (± Allowed)"
                          type="number"
                          step="any"
                          value={
                            typeof activeQuestion.metadata?.numeric_tolerance === 'number'
                              ? activeQuestion.metadata.numeric_tolerance
                              : ''
                          }
                          onChange={(e) => {
                            const val = e.target.value !== '' ? Number(e.target.value) : 0;
                            setQuestions(
                              questions.map((q) =>
                                q.id === activeQuestion.id
                                  ? { ...q, metadata: { ...q.metadata, numeric_tolerance: val } }
                                  : q
                              )
                            );
                          }}
                          placeholder="e.g. 0.05"
                        />
                      </div>
                    </div>
                  )}

                  {/* 5. Matching Rubric */}
                  {activeQuestion.type === 'matching' && (
                    <div className="space-y-3">
                      <label className="text-sm font-medium text-navy-800 dark:text-navy-200">
                        Matching Pairs (Premise Stem &rarr; Correct Right Item)
                      </label>
                      <div className="space-y-2">
                        {(
                          (activeQuestion.metadata?.matching_pairs as Array<{
                            left_id: string;
                            left_text: string;
                            right_option_id: string;
                            right_text: string;
                          }>) || []
                        ).map((pair, pIdx) => (
                          <div key={pIdx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={pair.left_text}
                              onChange={(e) => {
                                const current = [
                                  ...((activeQuestion.metadata?.matching_pairs as typeof pair[]) || []),
                                ];
                                current[pIdx] = { ...pair, left_text: e.target.value };
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id
                                      ? { ...q, metadata: { ...q.metadata, matching_pairs: current } }
                                      : q
                                  )
                                );
                              }}
                              placeholder="Left Premise..."
                              className="flex-1 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-xs"
                            />
                            <span className="text-navy-400 font-bold">&rarr;</span>
                            <input
                              type="text"
                              value={pair.right_text}
                              onChange={(e) => {
                                const current = [
                                  ...((activeQuestion.metadata?.matching_pairs as typeof pair[]) || []),
                                ];
                                current[pIdx] = { ...pair, right_text: e.target.value };
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id
                                      ? { ...q, metadata: { ...q.metadata, matching_pairs: current } }
                                      : q
                                  )
                                );
                              }}
                              placeholder="Matching Target..."
                              className="flex-1 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const current = (
                                  (activeQuestion.metadata?.matching_pairs as typeof pair[]) || []
                                ).filter((_, idx) => idx !== pIdx);
                                setQuestions(
                                  questions.map((q) =>
                                    q.id === activeQuestion.id
                                      ? { ...q, metadata: { ...q.metadata, matching_pairs: current } }
                                      : q
                                  )
                                );
                              }}
                              className="p-1 rounded text-navy-400 hover:text-red-600"
                              title="Delete Matching Pair"
                              aria-label="Delete matching pair"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const current = [
                            ...((activeQuestion.metadata?.matching_pairs as unknown[]) || []),
                            {
                              left_id: `left-${Date.now()}`,
                              left_text: '',
                              right_option_id: `right-${Date.now()}`,
                              right_text: '',
                            },
                          ];
                          setQuestions(
                            questions.map((q) =>
                              q.id === activeQuestion.id
                                ? { ...q, metadata: { ...q.metadata, matching_pairs: current } }
                                : q
                            )
                          );
                        }}
                        leftIcon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Add Matching Pair
                      </Button>
                    </div>
                  )}

                  {/* Pedagogical Explanation */}
                  <div>
                    <label className="block text-sm font-medium text-navy-800 dark:text-navy-200 mb-1">
                      Pedagogical Rationale &amp; Explanatory Feedback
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
                      placeholder="Disclosed to students after grading or in practice examination mode..."
                      className="w-full rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 p-2.5 text-xs text-navy-900 dark:text-navy-50"
                    />
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="p-16 text-center border-2 border-dashed border-navy-200 dark:border-navy-800 rounded-2xl text-navy-500">
                <HelpCircle className="h-10 w-10 mx-auto text-navy-400 mb-2" />
                <p className="font-semibold text-navy-800 dark:text-navy-200">No question selected</p>
                <p className="text-xs text-navy-400 mt-1">
                  Choose a question from the left navigator or add a new question item.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* JSON Import Modal */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title="Import Assessment from JSON"
        maxWidth="lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-navy-600 dark:text-navy-300">
            Paste QuizSphere-compatible JSON schema or upload an exported quiz file.
          </p>

          {importErrors.length > 0 && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Import Validation Failed:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {importErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <textarea
            rows={10}
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value)}
            placeholder='{ "title": "My Quiz", "questions": [ ... ] }'
            className="w-full rounded-xl border border-navy-200 dark:border-navy-700 bg-navy-50/50 dark:bg-navy-950 p-3 font-mono text-xs text-navy-900 dark:text-navy-100"
          />

          <div className="flex items-center justify-between">
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    const text = event.target?.result as string;
                    setImportJsonText(text);
                  };
                  reader.readAsText(file);
                }
              }}
              className="text-xs text-navy-500"
            />

            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsImportModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleValidateAndImport}>
                Validate &amp; Import
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Import from Question Bank Modal */}
      <Modal
        isOpen={isBankModalOpen}
        onClose={() => setIsBankModalOpen(false)}
        title="Curated Question Bank Items"
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-bold uppercase tracking-wider text-navy-500">
              Select Bank:
            </label>
            <select
              value={selectedBankId}
              onChange={(e) => handleBankChange(e.target.value)}
              className="flex-1 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 py-1.5 px-3 text-xs"
            >
              {questionBanks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.subject} - {b.topic})
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-96 overflow-y-auto space-y-2 border rounded-xl p-3 border-navy-100 dark:border-navy-800">
            {bankQuestions.length === 0 ? (
              <p className="text-xs text-center py-8 text-navy-400">
                No questions found in this question bank.
              </p>
            ) : (
              bankQuestions.map((bq) => (
                <div
                  key={bq.id}
                  className="p-3 rounded-lg border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-brand-600">
                        {QUESTION_TYPE_LABELS[bq.type]}
                      </span>
                      <span className="text-[10px] text-navy-400">• {bq.marks} marks</span>
                    </div>
                    <p className="text-xs font-medium text-navy-900 dark:text-navy-100 truncate mt-0.5">
                      {bq.prompt}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleImportBankQuestion(bq)}
                    leftIcon={<Plus className="h-3 w-3" />}
                  >
                    Add
                  </Button>
                </div>
              ))
            )}
          </div>

          <div className="flex justify-between items-center pt-2">
            <span className="text-xs text-navy-500">{bankQuestions.length} bank questions available</span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setIsBankModalOpen(false)}>
                Done
              </Button>
              {bankQuestions.length > 0 && (
                <Button variant="primary" size="sm" onClick={handleImportAllBankQuestions}>
                  Import All Questions
                </Button>
              )}
            </div>
          </div>
        </div>
      </Modal>
    </TeacherLayout>
  );
};
