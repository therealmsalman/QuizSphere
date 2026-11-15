import { Question, QuestionType, Quiz, QuizSettings } from '../types';

export interface ValidationResult<T> {
  valid: boolean;
  errors: string[];
  data?: T;
}

const VALID_QUESTION_TYPES: Set<QuestionType> = new Set([
  'single_choice',
  'multiple_select',
  'true_false',
  'short_answer',
  'fill_in_the_blank',
  'numeric',
  'matching',
  'image_based',
  'clinical_case',
]);

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

/**
 * Validates raw JSON string or object against the QuizSphere Assessment Schema.
 */
export function validateQuizImport(rawInput: string | unknown): ValidationResult<Partial<Quiz>> {
  const errors: string[] = [];

  let parsed: Record<string, unknown>;
  if (typeof rawInput === 'string') {
    try {
      parsed = JSON.parse(rawInput);
    } catch (e) {
      return {
        valid: false,
        errors: [`Invalid JSON syntax: ${(e as Error).message}`],
      };
    }
  } else if (typeof rawInput === 'object' && rawInput !== null) {
    parsed = rawInput as Record<string, unknown>;
  } else {
    return {
      valid: false,
      errors: ['Quiz import payload must be a valid JSON object.'],
    };
  }

  // 1. Validate Quiz metadata
  if (!parsed.title || typeof parsed.title !== 'string' || parsed.title.trim() === '') {
    errors.push('Quiz title is required and must be a non-empty string.');
  }

  const difficulty = (parsed.difficulty as string) || 'medium';
  if (!VALID_DIFFICULTIES.has(difficulty)) {
    errors.push(`Difficulty must be one of 'easy', 'medium', or 'hard'. Received: "${parsed.difficulty}"`);
  }

  let timeLimitMinutes = parsed.time_limit_minutes ?? parsed.timeLimit;
  if (timeLimitMinutes !== undefined && (typeof timeLimitMinutes !== 'number' || timeLimitMinutes < 0)) {
    errors.push('time_limit_minutes must be a non-negative number.');
    timeLimitMinutes = undefined;
  }

  let passingScore: number =
    typeof parsed.passing_score === 'number'
      ? parsed.passing_score
      : typeof parsed.passingScore === 'number'
      ? (parsed.passingScore as number)
      : 60.0;
  if (passingScore < 0 || passingScore > 100) {
    errors.push('passing_score must be a percentage between 0 and 100.');
    passingScore = 60.0;
  }

  // 2. Validate Questions array
  const rawQuestions = parsed.questions;
  if (!Array.isArray(rawQuestions)) {
    errors.push('Quiz must contain a "questions" array.');
    return { valid: false, errors };
  }

  if (rawQuestions.length === 0) {
    errors.push('Quiz must contain at least one question item.');
  }

  const validatedQuestions: Question[] = [];

  rawQuestions.forEach((qItem: unknown, idx: number) => {
    const qNum = idx + 1;
    if (typeof qItem !== 'object' || qItem === null) {
      errors.push(`Question #${qNum} must be an object.`);
      return;
    }

    const q = qItem as Record<string, unknown>;

    // Prompt
    if (!q.prompt || typeof q.prompt !== 'string' || q.prompt.trim() === '') {
      errors.push(`Question #${qNum}: Prompt text is required.`);
    }

    // Type
    const type = q.type as QuestionType;
    if (!type || !VALID_QUESTION_TYPES.has(type)) {
      errors.push(
        `Question #${qNum}: Invalid question type "${q.type}". Must be one of: ${Array.from(
          VALID_QUESTION_TYPES
        ).join(', ')}`
      );
    }

    // Marks
    const marks = typeof q.marks === 'number' ? q.marks : 1.0;
    if (marks < 0) {
      errors.push(`Question #${qNum}: Marks must be a non-negative number.`);
    }

    const negativeMarks = typeof q.negative_marks === 'number' ? q.negative_marks : 0.0;
    if (negativeMarks < 0) {
      errors.push(`Question #${qNum}: Negative marks must be a non-negative number.`);
    }

    // Options validation where applicable
    let options = Array.isArray(q.options) ? q.options : [];
    if (['single_choice', 'true_false', 'multiple_select'].includes(type)) {
      if (options.length < 2) {
        errors.push(`Question #${qNum} (${type}): Requires at least 2 choices.`);
      }
      const hasCorrect = options.some((opt) => opt && opt.is_correct === true);
      if (!hasCorrect) {
        errors.push(`Question #${qNum} (${type}): Set is_correct: true on the correct option in the options array.`);
      }
      if (type !== 'multiple_select' && options.filter((opt) => opt && opt.is_correct === true).length > 1) {
        errors.push(`Question #${qNum} (${type}): Only one option can be correct. Use multiple_select when more than one answer is correct.`);
      }
    }

    // Numeric validation
    if (type === 'numeric') {
      const hasTarget =
        typeof q.numeric_target === 'number' ||
        typeof (q.metadata as Record<string, unknown>)?.numeric_target === 'number' ||
        typeof (q.grading_key as Record<string, unknown>)?.numeric_target === 'number';
      if (!hasTarget) {
        errors.push(`Question #${qNum} (numeric): Must specify a numeric target value.`);
      }
    }

    // Matching validation
    if (type === 'matching') {
      const pairs =
        (q.matching_pairs as unknown[]) ||
        ((q.metadata as Record<string, unknown>)?.matching_pairs as unknown[]) ||
        ((q.grading_key as Record<string, unknown>)?.matching_pairs as unknown[]);
      if (!Array.isArray(pairs) || pairs.length === 0) {
        errors.push(`Question #${qNum} (matching): Must specify matching pairs.`);
      }
    }

    const importedQuestionId = crypto.randomUUID();
    const questionObj: Question = {
      id: importedQuestionId,
      quiz_id: (parsed.id as string) || '',
      order_index: idx,
      type: type || 'single_choice',
      prompt: (q.prompt as string) || '',
      clinical_scenario: (q.clinical_scenario as string) || undefined,
      explanation: (q.explanation as string) || undefined,
      marks: Math.max(0, marks),
      negative_marks: Math.max(0, negativeMarks),
      allow_partial_credit: Boolean(q.allow_partial_credit),
      media_url: (q.media_url as string) || undefined,
      metadata: (q.metadata as Record<string, unknown>) || {},
      options: options.map((opt: Record<string, unknown>, oIdx: number) => ({
        id: crypto.randomUUID(),
        question_id: importedQuestionId,
        order_index: oIdx,
        option_text: (opt.option_text as string) || (opt.text as string) || '',
        is_correct: Boolean(opt.is_correct),
      })),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    validatedQuestions.push(questionObj);
  });

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const defaultSettings: QuizSettings = {
    shuffle_questions: false,
    shuffle_options: false,
    allow_partial_credit: Boolean((parsed.settings as Record<string, unknown>)?.allow_partial_credit ?? true),
    enable_negative_marking: Boolean((parsed.settings as Record<string, unknown>)?.enable_negative_marking),
  };

  const validatedQuiz: Partial<Quiz> = {
    title: (parsed.title as string).trim(),
    description: (parsed.description as string) || '',
    topic: (parsed.topic as string) || '',
    difficulty: difficulty as 'easy' | 'medium' | 'hard',
    time_limit_minutes: timeLimitMinutes as number | undefined,
    passing_score: passingScore,
    is_published: false,
    is_archived: false,
    attempt_limit: Number(parsed.attempt_limit) || 1,
    allow_previous_editing: parsed.allow_previous_editing !== false,
    feedback_release: (parsed.feedback_release as 'immediate_score' | 'post_exam' | 'manual_release') || 'immediate_score',
    settings: defaultSettings,
    questions: validatedQuestions,
  };

  return {
    valid: true,
    errors: [],
    data: validatedQuiz,
  };
}

/**
 * Serializes a Quiz and its Questions into a clean, portable JSON format.
 */
export function exportQuizToJson(quiz: Quiz): string {
  const exportPayload = {
    schema_version: 'quizsphere-v1',
    exported_at: new Date().toISOString(),
    title: quiz.title,
    description: quiz.description,
    topic: quiz.topic,
    difficulty: quiz.difficulty,
    time_limit_minutes: quiz.time_limit_minutes,
    attempt_limit: quiz.attempt_limit,
    passing_score: quiz.passing_score,
    allow_previous_editing: quiz.allow_previous_editing,
    feedback_release: quiz.feedback_release,
    settings: {
      allow_partial_credit: Boolean(quiz.settings?.allow_partial_credit ?? true),
      enable_negative_marking: Boolean(quiz.settings?.enable_negative_marking),
    },
    questions: (quiz.questions || []).map((q, idx) => ({
      order_index: idx,
      type: q.type,
      prompt: q.prompt,
      clinical_scenario: q.clinical_scenario,
      explanation: q.explanation,
      marks: q.marks,
      negative_marks: q.negative_marks,
      allow_partial_credit: q.allow_partial_credit,
      media_url: q.media_url,
      metadata: q.metadata,
      options: (q.options || []).map((opt) => ({
        option_text: opt.option_text,
        is_correct: opt.is_correct,
      })),
      grading_key: q.grading_key,
    })),
  };

  return JSON.stringify(exportPayload, null, 2);
}
