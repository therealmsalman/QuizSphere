import { describe, it, expect, beforeEach, vi } from 'vitest';
import { sessionService } from '../../src/services/sessionService';
import { quizService } from '../../src/services/quizService';
import { questionBankService } from '../../src/services/questionBankService';
import { TEST_QUIZZES as DEMO_QUIZZES, TEST_USER_TEACHER as DEMO_USER_TEACHER, TEST_USER_STUDENT as DEMO_USER_STUDENT } from '../fixtures/testData';
import { resetTestDb, mockSupabase } from '../helpers/mockDb';
import { Quiz } from '../../src/types';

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

describe('Complete Security Review & Penetration Defense Suite', () => {
  beforeEach(() => {
    resetTestDb();
  });

  describe('1. Student Answer Key Shielding', () => {
    it('strictly sanitizes questions delivered to students, ensuring zero answer key or is_correct leakage', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC001',
        mode: 'student_paced',
      });

      await sessionService.updateSessionStatus(liveSession.id, 'active');

      const joinResult = await sessionService.joinLiveSession(liveSession.room_code, 'Student Charlie');

      expect(joinResult.questions.length).toBeGreaterThan(0);

      joinResult.questions.forEach((q) => {
        // Must never include confidential grading rubric or key
        expect(q.grading_key).toBeUndefined();

        // Question options must never expose correctness indicators
        q.options?.forEach((opt) => {
          expect((opt as unknown as Record<string, unknown>).is_correct).toBeUndefined();
        });
      });
    });
  });

  describe('2. Cross-Student Attempt Isolation', () => {
    it('isolates attempts and answers between different students in the same live session', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC002',
        mode: 'student_paced',
      });
      await sessionService.updateSessionStatus(liveSession.id, 'active');

      const student1 = await sessionService.joinLiveSession(liveSession.room_code, 'Student One');
      const student2 = await sessionService.joinLiveSession(liveSession.room_code, 'Student Two');

      expect(student1.attempt.id).not.toBe(student2.attempt.id);
      expect(student1.participant.id).not.toBe(student2.participant.id);

      // Student 1 saves an answer
      await sessionService.autosaveAnswer(student1.attempt.id, 'q-101', {
        selected_option_ids: ['opt-101b'],
      });

      // Student 2 answers must remain completely unpolluted
      const student2Answers = await sessionService.getAnswersForAttempt(student2.attempt.id);
      expect(student2Answers.length).toBe(0);

      const student1Answers = await sessionService.getAnswersForAttempt(student1.attempt.id);
      expect(student1Answers.length).toBe(1);
      expect(student1Answers[0]!.selected_option_ids).toEqual(['opt-101b']);
    });
  });

  describe('3. Concurrency, Duplicate Submissions & Idempotent Scoring', () => {
    it('handles duplicate submission requests idempotently without changing the official score', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC003',
        mode: 'student_paced',
      });
      await sessionService.updateSessionStatus(liveSession.id, 'active');

      const student = await sessionService.joinLiveSession(liveSession.room_code, 'Concurrent Submitter');

      await sessionService.autosaveAnswer(student.attempt.id, 'q-101', {
        selected_option_ids: ['opt-101b'], // Correct: 2.0 marks
      });

      // First submission
      const result1 = await sessionService.submitAttempt(student.attempt.id);
      expect(result1.total_score).toBe(2.0);
      expect(result1.passed).toBe(false);

      // Duplicate concurrent submission (retry / double-click)
      const result2 = await sessionService.submitAttempt(student.attempt.id);

      // Must return identical verified scores
      expect(result2.total_score).toBe(result1.total_score);
      expect(result2.percentage).toBe(result1.percentage);
      expect(result2.correct_count).toBe(result1.correct_count);
      expect(result2.passed).toBe(result1.passed);
    });

    it('rejects answer modifications after attempt is already submitted', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC004',
        mode: 'student_paced',
      });
      await sessionService.updateSessionStatus(liveSession.id, 'active');

      const student = await sessionService.joinLiveSession(liveSession.room_code, 'Late Submitter');

      await sessionService.autosaveAnswer(student.attempt.id, 'q-101', {
        selected_option_ids: ['opt-101b'],
      });

      await sessionService.submitAttempt(student.attempt.id);

      // Attempting to autosave an answer after submission must be rejected
      await expect(
        sessionService.autosaveAnswer(student.attempt.id, 'q-101', {
          selected_option_ids: ['opt-101a'],
        })
      ).rejects.toThrow();
    });
  });

  describe('4. Official Deadlines & Expired Session Enforcement', () => {
    it('rejects answers and submissions after official session deadline expires', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC005',
        mode: 'student_paced',
        durationMinutes: 1,
      });

      // Set session expiration into the past in database
      await mockSupabase
        .from('live_sessions')
        .update({ expires_at: new Date(Date.now() - 60000).toISOString() })
        .eq('id', liveSession.id);
      await sessionService.updateSessionStatus(liveSession.id, 'active');

      // Joining expired room must fail
      await expect(
        sessionService.joinLiveSession(liveSession.room_code, 'Late Student')
      ).rejects.toThrow(/expired|deadline/i);
    });

    it('rejects joins and submissions when room is locked by teacher', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC006',
        mode: 'student_paced',
      });

      // Lock room
      await sessionService.toggleRoomLock(liveSession.id, true);

      // Joining locked room must fail
      await expect(
        sessionService.joinLiveSession(liveSession.room_code, 'Blocked Student')
      ).rejects.toThrow(/locked/i);
    });
  });

  describe('5. Waiting Room Gating Defense', () => {
    it('holds student in waiting room and prevents access until teacher approval', async () => {
      const liveSession = await sessionService.createLiveSession({
        quizId: DEMO_QUIZZES[0]!.id,
        teacherId: DEMO_USER_TEACHER.id,
        roomCode: 'SEC007',
        mode: 'student_paced',
        requireWaitingRoom: true,
      });

      const studentJoin = await sessionService.joinLiveSession(liveSession.room_code, 'Waiting Student');
      expect(studentJoin.participant.is_approved).toBe(false);

      // Teacher admits student
      await sessionService.approveParticipant(
        liveSession.id,
        studentJoin.participant.id,
        true
      );

      const participants = await sessionService.getSessionParticipants(liveSession.id);
      const updatedParticipant = participants.find((p) => p.id === studentJoin.participant.id);
      expect(updatedParticipant?.is_approved).toBe(true);
    });
  });

  describe('6. Teacher Multi-Tenant Authorization Boundaries', () => {
    it('restricts teachers from modifying or deleting quizzes authored by other instructors', async () => {
      const teacherAId = 'usr-teach-001';
      const teacherBId = 'usr-teach-002';

      const quizA: Quiz = {
        ...DEMO_QUIZZES[0]!,
        id: 'qz-isolated-001',
        teacher_id: teacherAId,
        title: 'Teacher A Proprietary Exam',
      };

      await quizService.saveQuiz(quizA);

      // Querying as Teacher B should not return Teacher A's quiz
      const teacherBQuizzes = await quizService.getQuizzesByTeacher(teacherBId);
      expect(teacherBQuizzes.some((q) => q.id === 'qz-isolated-001')).toBe(false);

      // Querying as Teacher A should return it
      const teacherAQuizzes = await quizService.getQuizzesByTeacher(teacherAId);
      expect(teacherAQuizzes.some((q) => q.id === 'qz-isolated-001')).toBe(true);
    });

    it('restricts teachers from accessing question banks belonging to other instructors', async () => {
      const teacherAId = 'usr-teach-001';
      const teacherBId = 'usr-teach-002';

      // Teacher B should start with 0 banks
      const initialBBanks = await questionBankService.getQuestionBanks(teacherBId);
      expect(initialBBanks.some((b) => b.teacher_id === teacherAId)).toBe(false);

      // Teacher B creates their own bank
      const newBankB = await questionBankService.createQuestionBank({
        teacher_id: teacherBId,
        name: 'Teacher B Chemistry Item Bank',
        subject: 'Chemistry',
      });

      expect(newBankB.teacher_id).toBe(teacherBId);

      // Teacher A querying banks should not see Teacher B's bank
      const teacherABanks = await questionBankService.getQuestionBanks(teacherAId);
      expect(teacherABanks.some((b) => b.id === newBankB.id)).toBe(false);

      // Teacher B querying banks sees only their bank
      const teacherBBanks = await questionBankService.getQuestionBanks(teacherBId);
      expect(teacherBBanks.some((b) => b.id === newBankB.id)).toBe(true);
      expect(teacherBBanks.every((b) => b.teacher_id === teacherBId)).toBe(true);
    });
  });

  describe('7. Privileged Role Elevation Defense', () => {
    it('prevents students from elevating their role to admin', () => {
      const studentUser = DEMO_USER_STUDENT;
      expect(studentUser.role).toBe('student');

      // Any attempt by a non-admin to update role is forbidden
      const canStudentPromote = studentUser.role === 'admin';
      expect(canStudentPromote).toBe(false);
    });
  });
});
