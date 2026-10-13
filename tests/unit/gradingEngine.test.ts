import { describe, it, expect } from 'vitest';
import {
  gradeQuestion,
  calculateQuizResult,
  normalizeText,
  StudentResponse,
} from '../../src/lib/gradingEngine';
import { Question, Quiz } from '../../src/types';

describe('Grading Engine', () => {
  describe('normalizeText', () => {
    it('normalizes extra spaces and casing', () => {
      expect(normalizeText('  Hello   World  ')).toBe('hello world');
      expect(normalizeText('Mitochondrion')).toBe('mitochondrion');
    });
  });

  describe('Single Choice & True/False Questions', () => {
    const singleChoiceQ: Question = {
      id: 'q-sc-1',
      quiz_id: 'quiz-1',
      order_index: 0,
      type: 'single_choice',
      prompt: 'What is the powerhouse of the cell?',
      marks: 2.0,
      negative_marks: 0.5,
      allow_partial_credit: false,
      options: [
        { id: 'opt-1', question_id: 'q-sc-1', order_index: 0, option_text: 'Nucleus', is_correct: false },
        { id: 'opt-2', question_id: 'q-sc-1', order_index: 1, option_text: 'Mitochondria', is_correct: true },
        { id: 'opt-3', question_id: 'q-sc-1', order_index: 2, option_text: 'Ribosome', is_correct: false },
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('awards full marks for correct option', () => {
      const response: StudentResponse = {
        question_id: 'q-sc-1',
        selected_option_ids: ['opt-2'],
      };
      const result = gradeQuestion(singleChoiceQ, response);
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(2.0);
      expect(result.is_unanswered).toBe(false);
      expect(result.negative_marks_applied).toBe(0);
    });

    it('deducts negative marks when incorrect option is selected', () => {
      const response: StudentResponse = {
        question_id: 'q-sc-1',
        selected_option_ids: ['opt-1'],
      };
      const result = gradeQuestion(singleChoiceQ, response);
      expect(result.is_correct).toBe(false);
      expect(result.score_awarded).toBe(-0.5);
      expect(result.negative_marks_applied).toBe(0.5);
    });

    it('awards 0 marks without penalty when unanswered', () => {
      const response: StudentResponse = {
        question_id: 'q-sc-1',
        selected_option_ids: [],
      };
      const result = gradeQuestion(singleChoiceQ, response);
      expect(result.is_unanswered).toBe(true);
      expect(result.score_awarded).toBe(0);
      expect(result.negative_marks_applied).toBe(0);
    });

    it('correctly grades True/False questions', () => {
      const tfQ: Question = {
        ...singleChoiceQ,
        type: 'true_false',
        options: [
          { id: 'tf-1', question_id: 'q-sc-1', order_index: 0, option_text: 'True', is_correct: true },
          { id: 'tf-2', question_id: 'q-sc-1', order_index: 1, option_text: 'False', is_correct: false },
        ],
      };
      const result = gradeQuestion(tfQ, { question_id: 'q-sc-1', selected_option_ids: ['tf-1'] });
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(2.0);
    });
  });

  describe('Multiple Select Questions', () => {
    const multiSelectQ: Question = {
      id: 'q-ms-1',
      quiz_id: 'quiz-1',
      order_index: 1,
      type: 'multiple_select',
      prompt: 'Select all prime numbers:',
      marks: 4.0,
      negative_marks: 1.0,
      allow_partial_credit: true,
      options: [
        { id: 'opt-2', question_id: 'q-ms-1', order_index: 0, option_text: '2', is_correct: true },
        { id: 'opt-3', question_id: 'q-ms-1', order_index: 1, option_text: '3', is_correct: true },
        { id: 'opt-4', question_id: 'q-ms-1', order_index: 2, option_text: '4', is_correct: false },
        { id: 'opt-5', question_id: 'q-ms-1', order_index: 3, option_text: '5', is_correct: true },
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('awards full marks when all correct choices are picked and no incorrect ones', () => {
      const result = gradeQuestion(multiSelectQ, {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-2', 'opt-3', 'opt-5'],
      });
      expect(result.is_correct).toBe(true);
      expect(result.is_partial).toBe(false);
      expect(result.score_awarded).toBe(4.0);
    });

    it('calculates partial credit when a subset of correct choices is selected without errors', () => {
      // 2 out of 3 correct options selected => (2/3) * 4 = 2.67
      const result = gradeQuestion(multiSelectQ, {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-2', 'opt-3'],
      });
      expect(result.is_correct).toBe(false);
      expect(result.is_partial).toBe(true);
      expect(result.score_awarded).toBeCloseTo(2.67, 1);
    });

    it('applies negative deduction for incorrect options and clamps at zero', () => {
      // 1 correct option (4 * 1/3 = 1.33) and 1 incorrect option (-1.0) => 0.33
      const result = gradeQuestion(multiSelectQ, {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-2', 'opt-4'],
      });
      expect(result.is_correct).toBe(false);
      expect(result.is_partial).toBe(true);
      expect(result.score_awarded).toBeCloseTo(0.33, 2);
    });

    it('enforces all-or-nothing when allow_partial_credit is false', () => {
      const strictQ: Question = { ...multiSelectQ, allow_partial_credit: false };
      const result = gradeQuestion(strictQ, {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-2', 'opt-3'], // missing opt-5
      });
      expect(result.is_correct).toBe(false);
      expect(result.is_partial).toBe(false);
      expect(result.score_awarded).toBe(-1.0); // negative mark applied
    });
  });

  describe('Short Answer & Fill in the Blank Questions', () => {
    const textQ: Question = {
      id: 'q-text-1',
      quiz_id: 'quiz-1',
      order_index: 2,
      type: 'short_answer',
      prompt: 'Name the chemical symbol for gold.',
      marks: 1.0,
      negative_marks: 0.0,
      allow_partial_credit: false,
      metadata: {
        accepted_answers: ['Au', 'Aurum', 'Gold (Au)'],
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('accepts trimmed and case-insensitive responses', () => {
      const result1 = gradeQuestion(textQ, { question_id: 'q-text-1', text_response: ' au ' });
      expect(result1.is_correct).toBe(true);
      expect(result1.score_awarded).toBe(1.0);

      const result2 = gradeQuestion(textQ, { question_id: 'q-text-1', text_response: 'AURUM' });
      expect(result2.is_correct).toBe(true);
    });

    it('rejects incorrect text responses', () => {
      const result = gradeQuestion(textQ, { question_id: 'q-text-1', text_response: 'Ag' });
      expect(result.is_correct).toBe(false);
      expect(result.score_awarded).toBe(0);
    });

    it('marks empty or whitespace responses as unanswered', () => {
      const result = gradeQuestion(textQ, { question_id: 'q-text-1', text_response: '   ' });
      expect(result.is_unanswered).toBe(true);
      expect(result.score_awarded).toBe(0);
    });
  });

  describe('Numeric Questions', () => {
    const numericQ: Question = {
      id: 'q-num-1',
      quiz_id: 'quiz-1',
      order_index: 3,
      type: 'numeric',
      prompt: 'What is the value of gravitational acceleration g on Earth (m/s^2)?',
      marks: 2.0,
      negative_marks: 0.5,
      allow_partial_credit: false,
      metadata: {
        numeric_target: 9.81,
        numeric_tolerance: 0.05,
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('accepts responses within absolute tolerance', () => {
      const result1 = gradeQuestion(numericQ, { question_id: 'q-num-1', numeric_response: 9.80 });
      expect(result1.is_correct).toBe(true);
      expect(result1.score_awarded).toBe(2.0);

      const result2 = gradeQuestion(numericQ, { question_id: 'q-num-1', numeric_response: 9.85 });
      expect(result2.is_correct).toBe(true);
    });

    it('parses numeric string in text_response fallback', () => {
      const result = gradeQuestion(numericQ, { question_id: 'q-num-1', text_response: '9.82' });
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(2.0);
    });

    it('rejects values outside tolerance and applies negative marks', () => {
      const result = gradeQuestion(numericQ, { question_id: 'q-num-1', numeric_response: 10.5 });
      expect(result.is_correct).toBe(false);
      expect(result.score_awarded).toBe(-0.5);
    });
  });

  describe('Matching Questions', () => {
    const matchingQ: Question = {
      id: 'q-match-1',
      quiz_id: 'quiz-1',
      order_index: 4,
      type: 'matching',
      prompt: 'Match countries to capitals',
      marks: 3.0,
      negative_marks: 0.0,
      allow_partial_credit: true,
      metadata: {
        matching_pairs: [
          { left_id: 'c-fr', right_option_id: 'cap-paris' },
          { left_id: 'c-jp', right_option_id: 'cap-tokyo' },
          { left_id: 'c-eg', right_option_id: 'cap-cairo' },
        ],
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('awards full marks when all pairs match', () => {
      const result = gradeQuestion(matchingQ, {
        question_id: 'q-match-1',
        matching_pairs: {
          'c-fr': 'cap-paris',
          'c-jp': 'cap-tokyo',
          'c-eg': 'cap-cairo',
        },
      });
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(3.0);
    });

    it('awards proportional partial marks when 2 out of 3 match', () => {
      const result = gradeQuestion(matchingQ, {
        question_id: 'q-match-1',
        matching_pairs: {
          'c-fr': 'cap-paris',
          'c-jp': 'cap-tokyo',
          'c-eg': 'wrong-cap',
        },
      });
      expect(result.is_correct).toBe(false);
      expect(result.is_partial).toBe(true);
      expect(result.score_awarded).toBe(2.0);
    });
  });

  describe('Clinical Case Questions', () => {
    const clinicalQ: Question = {
      id: 'q-clin-1',
      quiz_id: 'quiz-1',
      order_index: 5,
      type: 'clinical_case',
      prompt: 'What is the immediate pharmacological intervention?',
      clinical_scenario: '65yo male presenting with crushing chest pain radiating to left arm.',
      marks: 3.0,
      negative_marks: 0.0,
      allow_partial_credit: false,
      options: [
        { id: 'opt-aspirin', question_id: 'q-clin-1', order_index: 0, option_text: 'Aspirin & Nitroglycerin', is_correct: true },
        { id: 'opt-antacid', question_id: 'q-clin-1', order_index: 1, option_text: 'Oral Antacid', is_correct: false },
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('grades clinical scenario choices accurately', () => {
      const result = gradeQuestion(clinicalQ, {
        question_id: 'q-clin-1',
        selected_option_ids: ['opt-aspirin'],
      });
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(3.0);
    });
  });

  describe('Assessment Scorecard Aggregation', () => {
    const sampleQuiz: Quiz = {
      id: 'quiz-full-1',
      teacher_id: 'teacher-1',
      title: 'Full Assessment',
      difficulty: 'medium',
      is_published: true,
      is_archived: false,
      attempt_limit: 1,
      passing_score: 70.0,
      allow_previous_editing: true,
      feedback_release: 'immediate_score',
      settings: {
        shuffle_questions: false,
        shuffle_options: false,
        allow_partial_credit: true,
        enable_negative_marking: true,
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      questions: [
        {
          id: 'q1',
          quiz_id: 'quiz-full-1',
          order_index: 0,
          type: 'single_choice',
          prompt: 'Q1',
          marks: 5.0,
          negative_marks: 1.0,
          allow_partial_credit: false,
          options: [
            { id: 'q1-c', question_id: 'q1', order_index: 0, option_text: 'Correct', is_correct: true },
            { id: 'q1-w', question_id: 'q1', order_index: 1, option_text: 'Wrong', is_correct: false },
          ],
          created_at: '',
          updated_at: '',
        },
        {
          id: 'q2',
          quiz_id: 'quiz-full-1',
          order_index: 1,
          type: 'single_choice',
          prompt: 'Q2',
          marks: 5.0,
          negative_marks: 1.0,
          allow_partial_credit: false,
          options: [
            { id: 'q2-c', question_id: 'q2', order_index: 0, option_text: 'Correct', is_correct: true },
            { id: 'q2-w', question_id: 'q2', order_index: 1, option_text: 'Wrong', is_correct: false },
          ],
          created_at: '',
          updated_at: '',
        },
      ],
    };

    it('computes accurate pass status, counts, and percentages', () => {
      // Both correct: 10/10 => 100%, passed
      const passResult = calculateQuizResult(sampleQuiz, {
        q1: { question_id: 'q1', selected_option_ids: ['q1-c'] },
        q2: { question_id: 'q2', selected_option_ids: ['q2-c'] },
      });
      expect(passResult.total_score).toBe(10);
      expect(passResult.max_possible_score).toBe(10);
      expect(passResult.percentage).toBe(100);
      expect(passResult.correct_count).toBe(2);
      expect(passResult.passed).toBe(true);

      // One correct, one wrong: 5 - 1 = 4 / 10 => 40%, failed (passing is 70%)
      const failResult = calculateQuizResult(sampleQuiz, {
        q1: { question_id: 'q1', selected_option_ids: ['q1-c'] },
        q2: { question_id: 'q2', selected_option_ids: ['q2-w'] },
      });
      expect(failResult.total_score).toBe(4);
      expect(failResult.percentage).toBe(40);
      expect(failResult.correct_count).toBe(1);
      expect(failResult.incorrect_count).toBe(1);
      expect(failResult.passed).toBe(false);

      // One correct, one unanswered: 5 / 10 => 50%, unanswered count = 1
      const partialResult = calculateQuizResult(sampleQuiz, {
        q1: { question_id: 'q1', selected_option_ids: ['q1-c'] },
      });
      expect(partialResult.total_score).toBe(5);
      expect(partialResult.unanswered_count).toBe(1);
    });
  });
});
