import { Question, QuestionGradingKey, Quiz } from '../types';

export interface StudentResponse {
  question_id: string;
  selected_option_ids?: string[];
  text_response?: string;
  numeric_response?: number;
  matching_pairs?: Record<string, string>; // left_id -> right_option_id
}

export interface QuestionGradingResult {
  question_id: string;
  is_correct: boolean;
  is_partial: boolean;
  score_awarded: number;
  max_marks: number;
  negative_marks_applied: number;
  is_unanswered: boolean;
  feedback?: string;
}

export interface OverallQuizResult {
  total_score: number;
  max_possible_score: number;
  percentage: number;
  correct_count: number;
  incorrect_count: number;
  partial_count: number;
  unanswered_count: number;
  passed: boolean;
  passing_score: number;
  duration_seconds?: number;
  question_results: QuestionGradingResult[];
}

/**
 * Normalizes text for comparison by trimming whitespace and lowercasing.
 */
export function normalizeText(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Grade an individual question deterministically against its rubric/grading key.
 */
export function gradeQuestion(
  question: Question,
  response?: StudentResponse,
  gradingKey?: QuestionGradingKey
): QuestionGradingResult {
  const maxMarks = Number(question.marks) || 1.0;
  const negativeMarks = Number(question.negative_marks) || 0.0;
  const allowPartial = Boolean(question.allow_partial_credit);

  // If no response provided, mark as unanswered
  if (!response) {
    return {
      question_id: question.id,
      is_correct: false,
      is_partial: false,
      score_awarded: 0,
      max_marks: maxMarks,
      negative_marks_applied: 0,
      is_unanswered: true,
      feedback: question.explanation,
    };
  }

  // Identify correct option IDs from key or options array
  const correctOptionIds: string[] =
    gradingKey?.correct_option_ids && gradingKey.correct_option_ids.length > 0
      ? gradingKey.correct_option_ids
      : (question.options?.filter((o) => o.is_correct).map((o) => o.id) ?? []);

  switch (question.type) {
    case 'single_choice':
    case 'true_false': {
      const selected = response.selected_option_ids ?? [];
      if (selected.length === 0) {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: true,
          feedback: question.explanation,
        };
      }

      const isCorrect = correctOptionIds.length > 0 && selected[0] === correctOptionIds[0];
      const penalty = !isCorrect && negativeMarks > 0 ? negativeMarks : 0;
      const score = isCorrect ? maxMarks : (penalty > 0 ? -penalty : 0);

      return {
        question_id: question.id,
        is_correct: isCorrect,
        is_partial: false,
        score_awarded: score,
        max_marks: maxMarks,
        negative_marks_applied: penalty,
        is_unanswered: false,
        feedback: question.explanation,
      };
    }

    case 'multiple_select': {
      const selected = response.selected_option_ids ?? [];
      if (selected.length === 0) {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: true,
          feedback: question.explanation,
        };
      }

      const correctSet = new Set(correctOptionIds);
      const allOptionIds = question.options?.map((o) => o.id) ?? [];
      const incorrectSet = new Set(allOptionIds.filter((id) => !correctSet.has(id)));

      let correctChosen = 0;
      let incorrectChosen = 0;

      for (const id of selected) {
        if (correctSet.has(id)) {
          correctChosen++;
        } else if (incorrectSet.has(id)) {
          incorrectChosen++;
        }
      }

      const totalCorrect = correctSet.size;

      // Exact match check: all correct chosen and no incorrect chosen
      const isExactMatch =
        totalCorrect > 0 && correctChosen === totalCorrect && incorrectChosen === 0;

      if (isExactMatch) {
        return {
          question_id: question.id,
          is_correct: true,
          is_partial: false,
          score_awarded: maxMarks,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: false,
          feedback: question.explanation,
        };
      }

      if (!allowPartial) {
        const penalty = negativeMarks > 0 ? negativeMarks : 0;
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: penalty > 0 ? -penalty : 0,
          max_marks: maxMarks,
          negative_marks_applied: penalty,
          is_unanswered: false,
          feedback: question.explanation,
        };
      }

      // Partial credit calculation
      const creditRatio = totalCorrect > 0 ? correctChosen / totalCorrect : 0;
      let score = maxMarks * creditRatio;

      let penalty = 0;
      if (negativeMarks > 0 && incorrectChosen > 0) {
        penalty = incorrectChosen * negativeMarks;
        score -= penalty;
      }

      // Clamp partial credit at 0 (cannot be negative from partial deductions)
      const clampedScore = Math.max(0, Math.round(score * 100) / 100);
      const isPartial = clampedScore > 0 && clampedScore < maxMarks;

      return {
        question_id: question.id,
        is_correct: false,
        is_partial: isPartial,
        score_awarded: clampedScore,
        max_marks: maxMarks,
        negative_marks_applied: penalty,
        is_unanswered: false,
        feedback: question.explanation,
      };
    }

    case 'short_answer':
    case 'fill_in_the_blank': {
      const rawText = response.text_response;
      if (rawText === undefined || rawText === null || rawText.trim() === '') {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: true,
          feedback: question.explanation,
        };
      }

      const candidate = normalizeText(rawText);
      const acceptedList: string[] =
        gradingKey?.accepted_text_answers ??
        (Array.isArray(question.metadata?.accepted_answers)
          ? (question.metadata?.accepted_answers as string[])
          : []);

      const isMatch = acceptedList.some((target) => normalizeText(target) === candidate);
      const penalty = !isMatch && negativeMarks > 0 ? negativeMarks : 0;
      const score = isMatch ? maxMarks : (penalty > 0 ? -penalty : 0);

      return {
        question_id: question.id,
        is_correct: isMatch,
        is_partial: false,
        score_awarded: score,
        max_marks: maxMarks,
        negative_marks_applied: penalty,
        is_unanswered: false,
        feedback: question.explanation,
      };
    }

    case 'numeric': {
      let numVal = response.numeric_response;
      if (numVal === undefined || numVal === null || isNaN(numVal)) {
        if (response.text_response !== undefined && response.text_response.trim() !== '') {
          const parsed = parseFloat(response.text_response.trim());
          if (!isNaN(parsed)) {
            numVal = parsed;
          }
        }
      }

      if (numVal === undefined || numVal === null || isNaN(numVal)) {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: true,
          feedback: question.explanation,
        };
      }

      const target =
        gradingKey?.numeric_target ??
        (typeof question.metadata?.numeric_target === 'number'
          ? (question.metadata.numeric_target as number)
          : undefined);

      const tolerance =
        gradingKey?.numeric_tolerance ??
        (typeof question.metadata?.numeric_tolerance === 'number'
          ? (question.metadata.numeric_tolerance as number)
          : 0);

      if (target === undefined) {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: false,
          feedback: 'Question missing numeric target in rubric.',
        };
      }

      const diff = Math.abs(numVal - target);
      const isWithinTolerance = diff <= Math.abs(tolerance) + 1e-9;
      const penalty = !isWithinTolerance && negativeMarks > 0 ? negativeMarks : 0;
      const score = isWithinTolerance ? maxMarks : (penalty > 0 ? -penalty : 0);

      return {
        question_id: question.id,
        is_correct: isWithinTolerance,
        is_partial: false,
        score_awarded: score,
        max_marks: maxMarks,
        negative_marks_applied: penalty,
        is_unanswered: false,
        feedback: question.explanation,
      };
    }

    case 'matching': {
      const studentPairs = response.matching_pairs ?? {};
      const targetPairs =
        gradingKey?.matching_pairs ??
        (Array.isArray(question.metadata?.matching_pairs)
          ? (question.metadata?.matching_pairs as Array<{
              left_id: string;
              right_option_id: string;
            }>)
          : []);

      if (targetPairs.length === 0) {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: false,
          feedback: 'No matching pairs defined in rubric.',
        };
      }

      if (Object.keys(studentPairs).length === 0) {
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: false,
          score_awarded: 0,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: true,
          feedback: question.explanation,
        };
      }

      let matchedCount = 0;
      for (const pair of targetPairs) {
        if (studentPairs[pair.left_id] === pair.right_option_id) {
          matchedCount++;
        }
      }

      const totalPairs = targetPairs.length;
      const isAllMatched = matchedCount === totalPairs;

      if (isAllMatched) {
        return {
          question_id: question.id,
          is_correct: true,
          is_partial: false,
          score_awarded: maxMarks,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: false,
          feedback: question.explanation,
        };
      }

      if (allowPartial && matchedCount > 0) {
        const ratio = matchedCount / totalPairs;
        const awarded = Math.round(maxMarks * ratio * 100) / 100;
        return {
          question_id: question.id,
          is_correct: false,
          is_partial: true,
          score_awarded: awarded,
          max_marks: maxMarks,
          negative_marks_applied: 0,
          is_unanswered: false,
          feedback: question.explanation,
        };
      }

      const penalty = negativeMarks > 0 ? negativeMarks : 0;
      return {
        question_id: question.id,
        is_correct: false,
        is_partial: false,
        score_awarded: penalty > 0 ? -penalty : 0,
        max_marks: maxMarks,
        negative_marks_applied: penalty,
        is_unanswered: false,
        feedback: question.explanation,
      };
    }

    case 'clinical_case':
    case 'image_based': {
      // If question has options, evaluate as single or multiple choice
      if (question.options && question.options.length > 0) {
        const selected = response.selected_option_ids ?? [];
        if (selected.length === 0) {
          return {
            question_id: question.id,
            is_correct: false,
            is_partial: false,
            score_awarded: 0,
            max_marks: maxMarks,
            negative_marks_applied: 0,
            is_unanswered: true,
            feedback: question.explanation,
          };
        }

        const isCorrect = correctOptionIds.length > 0 && selected[0] === correctOptionIds[0];
        const penalty = !isCorrect && negativeMarks > 0 ? negativeMarks : 0;
        const score = isCorrect ? maxMarks : (penalty > 0 ? -penalty : 0);

        return {
          question_id: question.id,
          is_correct: isCorrect,
          is_partial: false,
          score_awarded: score,
          max_marks: maxMarks,
          negative_marks_applied: penalty,
          is_unanswered: false,
          feedback: question.explanation,
        };
      }

      // Otherwise if text response rubric exists
      if (gradingKey?.accepted_text_answers && gradingKey.accepted_text_answers.length > 0) {
        const rawText = response.text_response;
        if (!rawText || rawText.trim() === '') {
          return {
            question_id: question.id,
            is_correct: false,
            is_partial: false,
            score_awarded: 0,
            max_marks: maxMarks,
            negative_marks_applied: 0,
            is_unanswered: true,
            feedback: question.explanation,
          };
        }
        const candidate = normalizeText(rawText);
        const isMatch = gradingKey.accepted_text_answers.some(
          (target) => normalizeText(target) === candidate
        );
        const penalty = !isMatch && negativeMarks > 0 ? negativeMarks : 0;
        const score = isMatch ? maxMarks : (penalty > 0 ? -penalty : 0);

        return {
          question_id: question.id,
          is_correct: isMatch,
          is_partial: false,
          score_awarded: score,
          max_marks: maxMarks,
          negative_marks_applied: penalty,
          is_unanswered: false,
          feedback: question.explanation,
        };
      }

      // Fallback
      return {
        question_id: question.id,
        is_correct: false,
        is_partial: false,
        score_awarded: 0,
        max_marks: maxMarks,
        negative_marks_applied: 0,
        is_unanswered: true,
        feedback: question.explanation,
      };
    }

    default:
      return {
        question_id: question.id,
        is_correct: false,
        is_partial: false,
        score_awarded: 0,
        max_marks: maxMarks,
        negative_marks_applied: 0,
        is_unanswered: true,
        feedback: 'Unsupported question type',
      };
  }
}

/**
 * Calculates complete assessment scorecard and analytics across all questions.
 */
export function calculateQuizResult(
  quiz: Quiz,
  responses: Record<string, StudentResponse>,
  gradingKeys?: Record<string, QuestionGradingKey>,
  options?: { durationSeconds?: number; allowNegativeTotal?: boolean }
): OverallQuizResult {
  const questions = quiz.questions ?? [];
  let totalScore = 0;
  let maxPossibleScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let partialCount = 0;
  let unansweredCount = 0;

  const questionResults: QuestionGradingResult[] = [];

  for (const q of questions) {
    const resp = responses[q.id];
    const key = gradingKeys?.[q.id] ?? q.grading_key;
    const result = gradeQuestion(q, resp, key);

    questionResults.push(result);
    maxPossibleScore += result.max_marks;
    totalScore += result.score_awarded;

    if (result.is_unanswered) {
      unansweredCount++;
    } else if (result.is_correct) {
      correctCount++;
    } else if (result.is_partial) {
      partialCount++;
    } else {
      incorrectCount++;
    }
  }

  // Clamping: total score cannot be negative unless allowNegativeTotal is specifically true
  if (!options?.allowNegativeTotal) {
    totalScore = Math.max(0, totalScore);
  }

  totalScore = Math.round(totalScore * 100) / 100;
  maxPossibleScore = Math.round(maxPossibleScore * 100) / 100;

  const percentage =
    maxPossibleScore > 0 ? Math.round((totalScore / maxPossibleScore) * 1000) / 10 : 0.0;

  const passingScore = Number(quiz.passing_score) || 60.0;
  const passed = percentage >= passingScore;

  return {
    total_score: totalScore,
    max_possible_score: maxPossibleScore,
    percentage,
    correct_count: correctCount,
    incorrect_count: incorrectCount,
    partial_count: partialCount,
    unanswered_count: unansweredCount,
    passed,
    passing_score: passingScore,
    duration_seconds: options?.durationSeconds,
    question_results: questionResults,
  };
}
