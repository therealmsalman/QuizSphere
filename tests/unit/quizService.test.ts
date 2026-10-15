import { describe, it, expect, vi, beforeEach } from 'vitest';
import { quizService } from '../../src/services/quizService';
import { questionBankService } from '../../src/services/questionBankService';
import { Question } from '../../src/types';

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

describe('Quiz Service & Question Bank Service', () => {
  beforeEach(() => {
    resetTestDb();
  });
  describe('quizService', () => {
    it('retrieves quizzes for teacher excluding archived ones by default', async () => {
      const quizzes = await quizService.getQuizzesByTeacher('usr-teach-001', { includeArchived: false });
      expect(quizzes.length).toBeGreaterThanOrEqual(1);
      expect(quizzes.every((q) => !q.is_archived)).toBe(true);
    });

    it('persists and retrieves a new quiz with questions', async () => {
      const newQuestions: Question[] = [
        {
          id: 'q-test-1',
          quiz_id: '',
          order_index: 0,
          type: 'single_choice',
          prompt: 'Which vitamin is synthesized in skin via UV light?',
          marks: 2.0,
          negative_marks: 0.0,
          allow_partial_credit: false,
          options: [
            { id: 'opt-vit-d', question_id: 'q-test-1', order_index: 0, option_text: 'Vitamin D', is_correct: true },
            { id: 'opt-vit-c', question_id: 'q-test-1', order_index: 1, option_text: 'Vitamin C', is_correct: false },
          ],
          created_at: '',
          updated_at: '',
        },
      ];

      const saved = await quizService.saveQuiz(
        {
          title: 'Nutrition & Biochemistry',
          difficulty: 'medium',
          teacher_id: 'usr-teach-001',
          passing_score: 75,
        },
        newQuestions
      );

      expect(saved.id).toBeDefined();
      expect(saved.title).toBe('Nutrition & Biochemistry');
      expect(saved.questions).toHaveLength(1);

      const retrieved = await quizService.getQuizById(saved.id);
      expect(retrieved).not.toBeNull();
      expect(retrieved?.title).toBe('Nutrition & Biochemistry');
      expect(retrieved?.questions?.[0]?.prompt).toContain('vitamin');
    });

    it('duplicates a quiz preserving questions and options with unique IDs', async () => {
      const original = (await quizService.getQuizzesByTeacher('usr-teach-001'))[0]!;
      const copy = await quizService.duplicateQuiz(original.id, 'Duplicated Assessment Title');

      expect(copy.id).not.toBe(original.id);
      expect(copy.title).toBe('Duplicated Assessment Title');
      expect(copy.is_published).toBe(false); // Duplicates start unpublished
      expect(copy.is_archived).toBe(false);

      if (original.questions && original.questions.length > 0) {
        expect(copy.questions).toHaveLength(original.questions.length);
        expect(copy.questions?.[0]?.id).not.toBe(original.questions[0]?.id);
      }
    });

    it('toggles archive and publish status', async () => {
      const quizzes = await quizService.getQuizzesByTeacher('usr-teach-001');
      const target = quizzes[0]!;

      // Archive
      await quizService.archiveQuiz(target.id, true);
      const afterArchive = await quizService.getQuizById(target.id);
      expect(afterArchive?.is_archived).toBe(true);

      // Unarchive
      await quizService.archiveQuiz(target.id, false);
      const afterUnarchive = await quizService.getQuizById(target.id);
      expect(afterUnarchive?.is_archived).toBe(false);

      // Toggle publish
      await quizService.publishQuiz(target.id, false);
      const afterUnpublish = await quizService.getQuizById(target.id);
      expect(afterUnpublish?.is_published).toBe(false);
    });

    it('deletes quiz and its linked sessions cleanly', async () => {
      const original = (await quizService.getQuizzesByTeacher('usr-teach-001'))[0]!;
      await quizService.deleteQuiz(original.id);
      const afterDelete = await quizService.getQuizById(original.id);
      expect(afterDelete).toBeNull();
    });
  });

  describe('questionBankService', () => {
    it('creates a new question bank and adds questions', async () => {
      const bank = await questionBankService.createQuestionBank({
        teacher_id: 'usr-teach-001',
        name: 'Cardiology Item Bank',
        subject: 'Medicine',
        topic: 'Cardiology',
        difficulty: 'hard',
      });

      expect(bank.id).toBeDefined();
      expect(bank.name).toBe('Cardiology Item Bank');

      const addedQuestion = await questionBankService.addBankQuestion(bank.id, {
        type: 'clinical_case',
        prompt: 'What is the immediate ECG finding indicating acute transmural infarction?',
        clinical_scenario: '58yo female presenting with retrosternal chest pain.',
        marks: 3.0,
        options: [
          { id: 'opt-st-elev', order_index: 0, option_text: 'ST elevation > 1mm in contiguous leads', is_correct: true },
          { id: 'opt-t-inv', order_index: 1, option_text: 'Isolated T wave inversion', is_correct: false },
        ],
      });

      expect(addedQuestion.bank_id).toBe(bank.id);

      const items = await questionBankService.getBankQuestions(bank.id);
      expect(items.length).toBeGreaterThanOrEqual(1);

      // Convert to quiz questions
      const quizQuestions = questionBankService.convertBankQuestionsToQuizQuestions(items, 'quiz-123');
      expect(quizQuestions).toHaveLength(items.length);
      expect(quizQuestions[0]?.quiz_id).toBe('quiz-123');
      expect(quizQuestions[0]?.prompt).toContain('ECG');
    });
  });
});
