import { describe, it, expect, beforeEach, vi } from 'vitest';
import { quizService } from '../../src/services/quizService';
import { sessionService } from '../../src/services/sessionService';
import { analyticsService } from '../../src/services/analyticsService';
import { adminService } from '../../src/services/adminService';
import { storageService } from '../../src/services/storageService';
import { Quiz } from '../../src/types';
import { TEST_QUIZZES as DEMO_QUIZZES, TEST_USER_TEACHER as DEMO_USER_TEACHER } from '../fixtures/testData';
import { resetTestDb } from '../helpers/mockDb';

vi.mock('../../src/lib/supabase', async () => {
  const { mockSupabase } = await import('../helpers/mockDb');
  return {
    isSupabaseConfigured: true,
    supabase: mockSupabase,
    missingConfigVars: [],
    getSupabaseConfigStatus: () => ({
      isConfigured: true,
      projectUrl: 'https://test.supabase.co',
      hasPublishableKey: true,
      missingVariables: [],
    }),
  };
});

describe('Stage 6: End-to-End Core Workflow Integration', () => {
  beforeEach(() => {
    resetTestDb();
  });

  it('executes the full assessment lifecycle: authoring -> live launch -> student test -> server grading -> release -> audit trail', async () => {
    // ------------------------------------------------------------------------
    // Step 1: Storage Image Upload for Diagnostic Question
    // ------------------------------------------------------------------------
    const imageFile = new File(['mock-radiograph-bytes'], 'radiograph-01.png', {
      type: 'image/png',
    });
    const uploadRes = await storageService.uploadQuizImage(imageFile, DEMO_USER_TEACHER.id);
    expect(uploadRes.publicUrl).toBeDefined();

    // ------------------------------------------------------------------------
    // Step 2: Teacher authors & saves a Quiz with 3 question types
    // ------------------------------------------------------------------------
    const newQuiz: Quiz = {
      ...DEMO_QUIZZES[0]!,
      id: 'qz-e2e-001',
      teacher_id: DEMO_USER_TEACHER.id,
      title: 'End-to-End Diagnostic Pathology Test',
      passing_score: 70.0,
      questions: [
        {
          id: 'q-sc-1',
          quiz_id: 'qz-e2e-001',
          order_index: 0,
          type: 'single_choice',
          prompt: 'Identify the primary cellular site of ATP synthesis:',
          marks: 4.0,
          negative_marks: 1.0,
          allow_partial_credit: false,
          options: [
            { id: 'opt-sc-a', order_index: 0, option_text: 'Mitochondrion', is_correct: true },
            { id: 'opt-sc-b', order_index: 1, option_text: 'Nucleus', is_correct: false },
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'q-img-1',
          quiz_id: 'qz-e2e-001',
          order_index: 1,
          type: 'image_based',
          prompt: 'Inspect the radiograph above and identify the abnormality:',
          media_url: uploadRes.publicUrl,
          marks: 5.0,
          negative_marks: 0.0,
          allow_partial_credit: false,
          options: [
            { id: 'opt-img-a', order_index: 0, option_text: 'Pneumothorax', is_correct: true },
            { id: 'opt-img-b', order_index: 1, option_text: 'Normal radiograph', is_correct: false },
          ],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'q-num-1',
          quiz_id: 'qz-e2e-001',
          order_index: 2,
          type: 'numeric',
          prompt: 'Calculate the patient cardiac output in L/min (Heart Rate 70 bpm, Stroke Volume 70 mL):',
          marks: 3.0,
          negative_marks: 0.0,
          allow_partial_credit: false,
          metadata: {
            numeric_target: 4.9,
            numeric_tolerance: 0.2, // [4.7, 5.1]
          },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
    };

    const savedQuiz = await quizService.saveQuiz(newQuiz);
    expect(savedQuiz.id).toBe('qz-e2e-001');

    // ------------------------------------------------------------------------
    // Step 3: Teacher Launches Live Assessment Room
    // ------------------------------------------------------------------------
    const liveSession = await sessionService.createLiveSession({
      quizId: savedQuiz.id,
      teacherId: DEMO_USER_TEACHER.id,
      roomCode: 'E2E001',
      mode: 'student_paced',
      allowGuestJoin: true,
      requireWaitingRoom: false,
      durationMinutes: 30,
    });

    expect(liveSession.room_code).toBeDefined();
    expect(liveSession.room_code.length).toBe(6);
    expect(liveSession.status).toBe('waiting');

    // Teacher begins assessment, setting status to 'active'
    await sessionService.updateSessionStatus(liveSession.id, 'active');

    // ------------------------------------------------------------------------
    // Step 4: Student Joins via Room PIN
    // ------------------------------------------------------------------------
    const studentJoin = await sessionService.joinLiveSession(
      liveSession.room_code,
      'Jordan Vance'
    );

    expect(studentJoin.session.id).toBe(liveSession.id);
    expect(studentJoin.participant.student_name).toBe('Jordan Vance');
    expect(studentJoin.attempt.id).toBeDefined();

    // Verify answer keys are strictly sanitized from student questions
    studentJoin.questions.forEach((q) => {
      q.options?.forEach((opt) => {
        expect((opt as any).is_correct).toBeUndefined();
      });
      expect(q.grading_key).toBeUndefined();
    });

    // ------------------------------------------------------------------------
    // Step 5: Student Autosaves Answers in Progress
    // ------------------------------------------------------------------------
    await sessionService.autosaveAnswer(studentJoin.attempt.id, 'q-sc-1', {
      selected_option_ids: ['opt-sc-a'], // Correct
    });

    await sessionService.autosaveAnswer(studentJoin.attempt.id, 'q-img-1', {
      selected_option_ids: ['opt-img-a'], // Correct
    });

    await sessionService.autosaveAnswer(studentJoin.attempt.id, 'q-num-1', {
      numeric_response: 4.95, // Within tolerance [4.7, 5.1]
    });

    // ------------------------------------------------------------------------
    // Step 6: Student Submits Final Attempt & Server Grades
    // ------------------------------------------------------------------------

    const submissionResult = await sessionService.submitAttempt(
      studentJoin.attempt.id
    );

    expect(submissionResult.total_score).toBe(12.0); // 4.0 + 5.0 + 3.0
    expect(submissionResult.max_possible_score).toBe(12.0);
    expect(submissionResult.percentage).toBe(100.0);
    expect(submissionResult.passed).toBe(true);
    expect(submissionResult.correct_count).toBe(3);

    // ------------------------------------------------------------------------
    // Step 7: Teacher Views Analytics & Response Matrix
    // ------------------------------------------------------------------------
    const analytics = await analyticsService.getSessionAnalytics(liveSession.id);
    expect(analytics).toBeDefined();
    expect(analytics.total_submissions).toBe(1);
    expect(analytics.class_average_percentage).toBe(100.0);
    expect(analytics.matrix.length).toBe(1);
    expect(analytics.matrix[0]!.student_name).toBe('Jordan Vance');

    // ------------------------------------------------------------------------
    // Step 8: Teacher Overrides a Manual Score
    // ------------------------------------------------------------------------
    const answers = await sessionService.getAnswersForAttempt(studentJoin.attempt.id);
    const firstAnswer = answers[0]!;

    const overrideRes = await analyticsService.overrideAnswerScore(
      firstAnswer.id,
      3.0, // Adjust from 4.0 to 3.0
      'Deduction for incomplete clinical reasoning note.'
    );

    expect(overrideRes.answer.score_awarded).toBe(3.0);
    expect(overrideRes.result.total_score).toBe(11.0); // 3.0 + 5.0 + 3.0

    // ------------------------------------------------------------------------
    // Step 9: Teacher Releases Results & Generates RFC CSV
    // ------------------------------------------------------------------------
    const updatedCount = await analyticsService.releaseSessionResults(liveSession.id, true);
    expect(updatedCount).toBeGreaterThanOrEqual(1);

    const updatedAnalytics = await analyticsService.getSessionAnalytics(liveSession.id);
    const csvExport = analyticsService.exportResultsToCsv(updatedAnalytics, savedQuiz);
    expect(csvExport).toContain('Jordan Vance');
    expect(csvExport).toContain('--- CLASS AVERAGE ---');

    // ------------------------------------------------------------------------
    // Step 10: Admin Inspects Audit Events & Exercises Emergency Shutdown
    // ------------------------------------------------------------------------
    const allAuditLogs = await adminService.getAuditEvents();
    expect(allAuditLogs).toBeDefined();

    const killRes = await adminService.terminateRoom(liveSession.id);
    expect(killRes.success).toBe(true);

    const activeRoomsAfterKill = await adminService.getActiveRooms();
    expect(activeRoomsAfterKill.some((r) => r.id === liveSession.id)).toBe(false);
  });
});
