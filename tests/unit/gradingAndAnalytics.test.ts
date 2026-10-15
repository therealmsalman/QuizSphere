import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  gradeQuestion,
  calculateQuizResult,
  StudentResponse,
} from '../../src/lib/gradingEngine';
import { analyticsService } from '../../src/services/analyticsService';
import { sessionService } from '../../src/services/sessionService';
import { Question, Quiz } from '../../src/types';
import { TEST_QUIZZES as DEMO_QUIZZES } from '../fixtures/testData';
import { resetTestDb } from '../helpers/mockDb';

vi.mock('../../src/lib/supabase', async () => {
  const { mockSupabase } = await import('../helpers/mockDb');
  return {
    isSupabaseConfigured: true,
    supabase: mockSupabase,
    missingConfigVars: [],
    getSupabaseConfigStatus: () => ({ isConfigured: true, projectUrl: 'https://test.supabase.co', hasPublishableKey: true, missingVariables: [] }),
  };
});

describe('Stage 5: Grading Engine, Analytics & Manual Overrides', () => {
  beforeEach(() => {
    resetTestDb();
  });
  describe('1. Accepted Text Answers & Synonyms', () => {
    const textQuestion: Question = {
      id: 'q-text-1',
      quiz_id: 'qz-test',
      order_index: 0,
      type: 'short_answer',
      prompt: 'Name the neurotransmitter involved in the fight-or-flight response:',
      marks: 3.0,
      negative_marks: 1.0,
      allow_partial_credit: false,
      metadata: {
        accepted_answers: ['epinephrine', 'adrenaline', 'noradrenaline'],
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('accepts exact answer with case insensitivity and trimmed whitespace', () => {
      const resp: StudentResponse = {
        question_id: 'q-text-1',
        text_response: '   Epinephrine   ',
      };
      const result = gradeQuestion(textQuestion, resp);
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(3.0);
      expect(result.negative_marks_applied).toBe(0);
    });

    it('accepts alternate recognized synonyms from the accepted list', () => {
      const resp: StudentResponse = {
        question_id: 'q-text-1',
        text_response: 'ADRENALINE',
      };
      const result = gradeQuestion(textQuestion, resp);
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(3.0);
    });

    it('deducts negative marking penalty when text answer does not match any accepted synonym', () => {
      const resp: StudentResponse = {
        question_id: 'q-text-1',
        text_response: 'dopamine',
      };
      const result = gradeQuestion(textQuestion, resp);
      expect(result.is_correct).toBe(false);
      expect(result.score_awarded).toBe(-1.0);
      expect(result.negative_marks_applied).toBe(1.0);
    });
  });

  describe('2. Numeric Tolerance Matching', () => {
    const numericQuestion: Question = {
      id: 'q-num-1',
      quiz_id: 'qz-test',
      order_index: 1,
      type: 'numeric',
      prompt: 'What is the standard body temperature in Celsius?',
      marks: 2.0,
      negative_marks: 0.5,
      allow_partial_credit: false,
      metadata: {
        numeric_target: 37.0,
        numeric_tolerance: 0.5,
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('accepts answers within the specified tolerance band (|val - target| <= tol)', () => {
      // 37.0 is exact
      expect(gradeQuestion(numericQuestion, { question_id: 'q-num-1', numeric_response: 37.0 }).is_correct).toBe(true);
      // 36.5 is exact lower bound
      expect(gradeQuestion(numericQuestion, { question_id: 'q-num-1', numeric_response: 36.5 }).is_correct).toBe(true);
      // 37.5 is exact upper bound
      expect(gradeQuestion(numericQuestion, { question_id: 'q-num-1', numeric_response: 37.5 }).is_correct).toBe(true);
      // 37.2 is within band
      expect(gradeQuestion(numericQuestion, { question_id: 'q-num-1', numeric_response: 37.2 }).is_correct).toBe(true);
    });

    it('rejects answers outside tolerance band and applies penalty', () => {
      const lowerOut = gradeQuestion(numericQuestion, { question_id: 'q-num-1', numeric_response: 36.4 });
      expect(lowerOut.is_correct).toBe(false);
      expect(lowerOut.score_awarded).toBe(-0.5);

      const upperOut = gradeQuestion(numericQuestion, { question_id: 'q-num-1', numeric_response: 37.6 });
      expect(upperOut.is_correct).toBe(false);
      expect(upperOut.score_awarded).toBe(-0.5);
    });

    it('parses numeric values submitted as string text correctly', () => {
      const result = gradeQuestion(numericQuestion, { question_id: 'q-num-1', text_response: '36.8' });
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(2.0);
    });
  });

  describe('3. Matching Questions & Proportional Partial Credit', () => {
    const matchingQuestion: Question = {
      id: 'q-match-1',
      quiz_id: 'qz-test',
      order_index: 2,
      type: 'matching',
      prompt: 'Match the cellular organelle with its primary function:',
      marks: 4.0,
      negative_marks: 1.0,
      allow_partial_credit: true,
      metadata: {
        matching_pairs: [
          { left_id: 'm-1', right_option_id: 'r-1' }, // Mitochondria -> ATP Synthesis
          { left_id: 'm-2', right_option_id: 'r-2' }, // Ribosome -> Translation
          { left_id: 'm-3', right_option_id: 'r-3' }, // Nucleus -> Genetic Material
          { left_id: 'm-4', right_option_id: 'r-4' }, // Lysosome -> Digestion
        ],
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('awards 100% marks when all pairs match correctly', () => {
      const resp: StudentResponse = {
        question_id: 'q-match-1',
        matching_pairs: {
          'm-1': 'r-1',
          'm-2': 'r-2',
          'm-3': 'r-3',
          'm-4': 'r-4',
        },
      };
      const result = gradeQuestion(matchingQuestion, resp);
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(4.0);
    });

    it('awards proportional partial credit when 2 of 4 pairs match (50% of marks = 2.0 pts)', () => {
      const resp: StudentResponse = {
        question_id: 'q-match-1',
        matching_pairs: {
          'm-1': 'r-1',
          'm-2': 'r-2',
          'm-3': 'wrong-id',
          'm-4': 'wrong-id',
        },
      };
      const result = gradeQuestion(matchingQuestion, resp);
      expect(result.is_correct).toBe(false);
      expect(result.is_partial).toBe(true);
      expect(result.score_awarded).toBe(2.0); // 4.0 * (2/4)
    });

    it('deducts negative marking penalty when 0 pairs match and negative marks are configured', () => {
      const resp: StudentResponse = {
        question_id: 'q-match-1',
        matching_pairs: {
          'm-1': 'wrong',
          'm-2': 'wrong',
        },
      };
      const result = gradeQuestion(matchingQuestion, resp);
      expect(result.is_correct).toBe(false);
      expect(result.score_awarded).toBe(-1.0);
      expect(result.negative_marks_applied).toBe(1.0);
    });

    it('awards 0 marks when 0 pairs match and negative marking is disabled', () => {
      const zeroNegativeQ: Question = { ...matchingQuestion, negative_marks: 0 };
      const resp: StudentResponse = {
        question_id: 'q-match-1',
        matching_pairs: {
          'm-1': 'wrong',
        },
      };
      const result = gradeQuestion(zeroNegativeQ, resp);
      expect(result.is_correct).toBe(false);
      expect(result.score_awarded).toBe(0.0);
      expect(result.negative_marks_applied).toBe(0);
    });
  });

  describe('4. Multiple Select Grading, Partial Credit & Clamping', () => {
    const multiSelectQuestion: Question = {
      id: 'q-ms-1',
      quiz_id: 'qz-test',
      order_index: 3,
      type: 'multiple_select',
      prompt: 'Select all disaccharides:',
      marks: 6.0,
      negative_marks: 1.0,
      allow_partial_credit: true,
      options: [
        { id: 'opt-sucrose', question_id: 'q-ms-1', order_index: 0, option_text: 'Sucrose', is_correct: true },
        { id: 'opt-lactose', question_id: 'q-ms-1', order_index: 1, option_text: 'Lactose', is_correct: true },
        { id: 'opt-maltose', question_id: 'q-ms-1', order_index: 2, option_text: 'Maltose', is_correct: true },
        { id: 'opt-glucose', question_id: 'q-ms-1', order_index: 3, option_text: 'Glucose', is_correct: false },
        { id: 'opt-fructose', question_id: 'q-ms-1', order_index: 4, option_text: 'Fructose', is_correct: false },
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('awards full marks when all correct choices are selected without false positives', () => {
      const resp: StudentResponse = {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-sucrose', 'opt-lactose', 'opt-maltose'],
      };
      const result = gradeQuestion(multiSelectQuestion, resp);
      expect(result.is_correct).toBe(true);
      expect(result.score_awarded).toBe(6.0);
    });

    it('computes partial credit and subtracts penalty for false positives', () => {
      // 2 correct (2/3 of 6.0 = 4.0) minus 1 wrong (1 * 1.0 = 1.0 penalty) = 3.0 pts
      const resp: StudentResponse = {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-sucrose', 'opt-lactose', 'opt-glucose'],
      };
      const result = gradeQuestion(multiSelectQuestion, resp);
      expect(result.is_correct).toBe(false);
      expect(result.is_partial).toBe(true);
      expect(result.score_awarded).toBe(3.0);
      expect(result.negative_marks_applied).toBe(1.0);
    });

    it('clamps partial credit strictly at 0 so score cannot be negative from partial deductions', () => {
      // 1 correct (1/3 of 6.0 = 2.0) minus 2 wrong (2 * 1.0 = 2.0 penalty) = 0.0 pts
      const resp: StudentResponse = {
        question_id: 'q-ms-1',
        selected_option_ids: ['opt-sucrose', 'opt-glucose', 'opt-fructose'],
      };
      const result = gradeQuestion(multiSelectQuestion, resp);
      expect(result.score_awarded).toBe(0.0);
      expect(result.is_partial).toBe(false);
    });
  });

  describe('5. Unanswered Question Rules & Rounding', () => {
    const quiz: Quiz = {
      ...DEMO_QUIZZES[0]!,
      id: 'qz-test-unans',
      title: 'Precision & Negative Marking Test',
      passing_score: 70.0,
      questions: [
        {
          id: 'q-1',
          quiz_id: 'qz-test-unans',
          order_index: 0,
          type: 'single_choice',
          prompt: 'Question 1',
          marks: 5.0,
          negative_marks: 2.0, // High negative mark
          allow_partial_credit: false,
          options: [
            { id: 'opt-1a', question_id: 'q-1', order_index: 0, option_text: 'Right', is_correct: true },
            { id: 'opt-1b', question_id: 'q-1', order_index: 1, option_text: 'Wrong', is_correct: false },
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'q-2',
          quiz_id: 'qz-test-unans',
          order_index: 1,
          type: 'single_choice',
          prompt: 'Question 2',
          marks: 5.0,
          negative_marks: 2.0,
          allow_partial_credit: false,
          options: [
            { id: 'opt-2a', question_id: 'q-2', order_index: 0, option_text: 'Right', is_correct: true },
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    it('does NOT deduct negative marking penalties for unanswered questions', () => {
      // Student answers Q1 correctly, leaves Q2 blank
      const responses: Record<string, StudentResponse> = {
        'q-1': { question_id: 'q-1', selected_option_ids: ['opt-1a'] },
        // 'q-2' omitted (unanswered)
      };

      const result = calculateQuizResult(quiz, responses);
      expect(result.correct_count).toBe(1);
      expect(result.unanswered_count).toBe(1);
      expect(result.incorrect_count).toBe(0);
      expect(result.total_score).toBe(5.0); // Exact 5.0, NO penalty for Q2
      expect(result.percentage).toBe(50.0);
      expect(result.passed).toBe(false); // 50% < 70% passing benchmark
    });

    it('rounds scores to 2 decimal places precision', () => {
      const qThird: Question = {
        id: 'q-third',
        quiz_id: 'qz-test',
        order_index: 0,
        type: 'multiple_select',
        prompt: 'Select 3 items',
        marks: 10.0,
        negative_marks: 0,
        allow_partial_credit: true,
        options: [
          { id: 'o-1', question_id: 'q-third', order_index: 0, option_text: '1', is_correct: true },
          { id: 'o-2', question_id: 'q-third', order_index: 1, option_text: '2', is_correct: true },
          { id: 'o-3', question_id: 'q-third', order_index: 2, option_text: '3', is_correct: true },
        ],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Student chooses 1 of 3: 10 * 1/3 = 3.333333333... -> 3.33
      const res1 = gradeQuestion(qThird, { question_id: 'q-third', selected_option_ids: ['o-1'] });
      expect(res1.score_awarded).toBe(3.33);

      // Student chooses 2 of 3: 10 * 2/3 = 6.666666666... -> 6.67
      const res2 = gradeQuestion(qThird, { question_id: 'q-third', selected_option_ids: ['o-1', 'o-2'] });
      expect(res2.score_awarded).toBe(6.67);
    });
  });

  describe('6. Idempotency & Result Freezing', () => {
    it('returns the existing result without recalculating on repeated submission calls', async () => {
      const session = await sessionService.createLiveSession({
        teacherId: 'usr-teach-001',
        quizId: 'qz-001',
        roomCode: 'IDEMP1',
      });
      await sessionService.updateSessionStatus(session.id, 'active');

      const join = await sessionService.joinLiveSession(session.room_code, 'Test Idempotency User');
      await sessionService.autosaveAnswer(join.attempt.id, join.questions[0]!.id, {
        selected_option_ids: ['opt-101b'],
      });

      const firstResult = await sessionService.submitAttempt(join.attempt.id);
      expect(firstResult.total_score).toBeGreaterThan(0);

      // Duplicate submission
      const secondResult = await sessionService.submitAttempt(join.attempt.id);
      expect(secondResult.id).toBe(firstResult.id);
      expect(secondResult.total_score).toBe(firstResult.total_score);
      expect(secondResult.percentage).toBe(firstResult.percentage);
      expect(secondResult.created_at).toBe(firstResult.created_at);
    });
  });

  describe('7. Manual Score Override & Recalculation', () => {
    it('allows teacher to override an individual answer score and updates overall attempt score', async () => {
      const session = await sessionService.createLiveSession({
        teacherId: 'usr-teach-001',
        quizId: 'qz-001',
        roomCode: 'MANUAL1',
      });
      await sessionService.updateSessionStatus(session.id, 'active');

      const join = await sessionService.joinLiveSession(session.room_code, 'Manual Grade Student');
      const q1 = join.questions[0]!;

      // Student gave wrong answer initially
      const savedAns = await sessionService.autosaveAnswer(join.attempt.id, q1.id, {
        selected_option_ids: ['opt-101a'], // Wrong
      });

      const initialResult = await sessionService.submitAttempt(join.attempt.id);
      const initialScore = initialResult.total_score;

      // Teacher reviews and manually grants 1.5 points with feedback
      const overrideRes = await sessionService.overrideAnswerScore(
        savedAns.id,
        1.5,
        'Good clinical reasoning despite nomenclature error.'
      );

      expect(overrideRes.answer.is_manually_graded).toBe(true);
      expect(overrideRes.answer.score_awarded).toBe(1.5);
      expect(overrideRes.answer.manual_feedback).toBe('Good clinical reasoning despite nomenclature error.');
      expect(overrideRes.result.is_manually_adjusted).toBe(true);
      expect(overrideRes.result.total_score).toBe(initialScore + 1.5);
    });
  });

  describe('8. Result Release & Authorization Visibility', () => {
    it('withholds and releases session results on instructor command', async () => {
      const session = await sessionService.createLiveSession({
        teacherId: 'usr-teach-001',
        quizId: 'qz-001',
        roomCode: 'RELEAS1',
      });
      await sessionService.updateSessionStatus(session.id, 'active');

      const join = await sessionService.joinLiveSession(session.room_code, 'Release Student');
      await sessionService.submitAttempt(join.attempt.id);

      // Initially withhold results
      await sessionService.releaseSessionResults(session.id, false);
      let res = await sessionService.getResultByAttemptId(join.attempt.id);
      expect(res?.is_released_to_student).toBe(false);

      // Teacher releases results
      await sessionService.releaseSessionResults(session.id, true);
      res = await sessionService.getResultByAttemptId(join.attempt.id);
      expect(res?.is_released_to_student).toBe(true);
      expect(res?.released_at).toBeDefined();
    });
  });

  describe('9. Session Analytics & CSV Export', () => {
    it('computes class averages, score distributions, and question accuracies', async () => {
      const analytics = await analyticsService.getSessionAnalytics('sess-demo-001');

      expect(analytics.total_participants).toBe(5);
      expect(analytics.total_submissions).toBe(5);
      expect(analytics.class_average_percentage).toBeGreaterThan(50);
      expect(analytics.median_percentage).toBeGreaterThan(50);
      expect(analytics.highest_score).toBe(100);
      expect(analytics.lowest_score).toBeLessThan(60);
      expect(analytics.pass_rate_percentage).toBe(60); // 3 of 5 passed
      expect(analytics.score_distribution.length).toBe(4);
      expect(analytics.question_accuracies.length).toBe(5);
      expect(analytics.matrix.length).toBe(5);
    });

    it('generates a valid, RFC-compliant CSV report with headers, student rows, and summary footer', async () => {
      const analytics = await analyticsService.getSessionAnalytics('sess-demo-001');
      const quiz: Quiz = {
        ...DEMO_QUIZZES[0]!,
        id: 'qz-001',
        title: 'Cellular Respiration',
        passing_score: 60,
        questions: analytics.question_accuracies.map((qa) => ({
          id: qa.question_id,
          quiz_id: 'qz-001',
          order_index: qa.order_index,
          type: qa.type,
          prompt: qa.prompt,
          marks: qa.marks,
          negative_marks: 0,
          allow_partial_credit: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })),
      };

      const csv = analyticsService.exportResultsToCsv(analytics, quiz);
      expect(csv).toContain('"Student Name","Status","Total Score","Max Possible","Percentage","Result","Time Taken (Mins)"');
      expect(csv).toContain('"Alex Rivera"');
      expect(csv).toContain('"Maya Chen"');
      expect(csv).toContain('"Liam Vance"');
      expect(csv).toContain('"--- CLASS AVERAGE ---"');
      expect(csv).toContain(`${analytics.class_average_percentage}%`);
    });
  });
});
