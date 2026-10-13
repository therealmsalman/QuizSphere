import { describe, it, expect } from 'vitest';
import { validateQuizImport, exportQuizToJson } from '../../src/lib/quizSchema';
import { Quiz } from '../../src/types';

describe('Quiz Schema Validation & Export', () => {
  it('successfully validates a well-formed quiz JSON string', () => {
    const validJson = JSON.stringify({
      title: 'Human Anatomy Basics',
      difficulty: 'medium',
      time_limit_minutes: 15,
      passing_score: 75,
      questions: [
        {
          prompt: 'Where is the femur located?',
          type: 'single_choice',
          marks: 2.0,
          options: [
            { option_text: 'Thigh', is_correct: true },
            { option_text: 'Arm', is_correct: false },
          ],
        },
        {
          prompt: 'What is normal human body temperature in Celsius?',
          type: 'numeric',
          marks: 1.0,
          numeric_target: 37.0,
          metadata: { numeric_target: 37.0, numeric_tolerance: 0.5 },
        },
      ],
    });

    const result = validateQuizImport(validJson);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data?.title).toBe('Human Anatomy Basics');
    expect(result.data?.questions).toHaveLength(2);
    expect(result.data?.questions?.[0]?.marks).toBe(2.0);
    expect(result.data?.questions?.[1]?.type).toBe('numeric');
  });

  it('rejects invalid JSON syntax', () => {
    const invalidJson = '{ title: "Unquoted key", }';
    const result = validateQuizImport(invalidJson);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('Invalid JSON syntax');
  });

  it('reports missing required fields like title and questions array', () => {
    const incomplete = JSON.stringify({
      description: 'Missing title and questions',
    });
    const result = validateQuizImport(incomplete);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Quiz title is required'))).toBe(true);
    expect(result.errors.some((e) => e.includes('"questions" array'))).toBe(true);
  });

  it('flags unsupported question types', () => {
    const badType = JSON.stringify({
      title: 'Invalid Quiz',
      questions: [
        {
          prompt: 'Unknown question',
          type: 'unsupported_quantum_choice',
          marks: 1.0,
        },
      ],
    });
    const result = validateQuizImport(badType);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Invalid question type'))).toBe(true);
  });

  it('flags choice questions missing correct answers or choices', () => {
    const badChoice = JSON.stringify({
      title: 'Choice without correct answer',
      questions: [
        {
          prompt: 'Pick one',
          type: 'single_choice',
          options: [
            { option_text: 'Option A', is_correct: false },
            { option_text: 'Option B', is_correct: false },
          ],
        },
      ],
    });
    const result = validateQuizImport(badChoice);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('Must designate at least one correct choice'))).toBe(true);
  });

  it('exports quiz to clean formatted JSON string', () => {
    const sampleQuiz: Quiz = {
      id: 'qz-exp-1',
      teacher_id: 't-1',
      title: 'Export Test Quiz',
      difficulty: 'easy',
      is_published: true,
      is_archived: false,
      attempt_limit: 1,
      passing_score: 60.0,
      allow_previous_editing: true,
      feedback_release: 'immediate_score',
      settings: {
        shuffle_questions: false,
        shuffle_options: false,
        allow_partial_credit: true,
        enable_negative_marking: false,
      },
      created_at: '',
      updated_at: '',
      questions: [
        {
          id: 'q1',
          quiz_id: 'qz-exp-1',
          order_index: 0,
          type: 'true_false',
          prompt: 'Is water liquid at room temperature?',
          marks: 1.0,
          negative_marks: 0.0,
          allow_partial_credit: false,
          options: [
            { id: 'opt1', question_id: 'q1', order_index: 0, option_text: 'True', is_correct: true },
            { id: 'opt2', question_id: 'q1', order_index: 1, option_text: 'False', is_correct: false },
          ],
          created_at: '',
          updated_at: '',
        },
      ],
    };

    const exported = exportQuizToJson(sampleQuiz);
    expect(exported).toContain('Export Test Quiz');
    expect(exported).toContain('quizsphere-v1');
    expect(exported).toContain('Is water liquid at room temperature?');

    const reimported = validateQuizImport(exported);
    expect(reimported.valid).toBe(true);
    expect(reimported.data?.title).toBe('Export Test Quiz');
  });
});
