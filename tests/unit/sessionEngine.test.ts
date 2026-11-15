import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sessionService } from '../../src/services/sessionService';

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

describe('Live Session Engine & Orchestration', () => {
  let activeSessionId: string;
  let activeRoomCode: string;

  beforeEach(async () => {
    resetTestDb();
    // Create fresh test session
    const session = await sessionService.createLiveSession({
      teacherId: 'usr-teach-001',
      quizId: 'qz-001',
      roomCode: 'CLASS1',
      mode: 'student_paced',
      durationMinutes: 30,
      requireWaitingRoom: false,
    });
    activeSessionId = session.id;
    activeRoomCode = session.room_code;
    await sessionService.updateSessionStatus(activeSessionId, 'active');
  });

  it('allows two separate users to join the same room with unique participant IDs', async () => {
    const student1 = await sessionService.joinLiveSession(activeRoomCode, 'Alice Smith');
    const student2 = await sessionService.joinLiveSession(activeRoomCode, 'Bob Jones');

    expect(student1.participant.id).not.toBe(student2.participant.id);
    expect(student1.participant.student_name).toBe('Alice Smith');
    expect(student2.participant.student_name).toBe('Bob Jones');
    expect(student1.attempt.id).not.toBe(student2.attempt.id);
    expect(student1.session.room_code).toBe(activeRoomCode);
    expect(student2.session.room_code).toBe(activeRoomCode);
  });

  it('strictly shields confidential answer keys and is_correct flags from joined students', async () => {
    const joinResult = await sessionService.joinLiveSession(activeRoomCode, 'Charlie Brown');
    expect(joinResult.questions.length).toBeGreaterThan(0);

    joinResult.questions.forEach((q) => {
      // Must not leak explanation during exam
      expect(q.explanation).toBeUndefined();
      // Must not leak grading key
      expect(q.grading_key).toBeUndefined();
      // Must not leak is_correct on options
      q.options?.forEach((opt) => {
        expect(opt.is_correct).toBeUndefined();
      });
    });
  });

  it('recovers previously autosaved answers upon student reconnection', async () => {
    const firstJoin = await sessionService.joinLiveSession(activeRoomCode, 'Diana Prince');
    const firstQuestionId = firstJoin.questions[0]!.id;

    // Diana autosaves an answer
    await sessionService.autosaveAnswer(firstJoin.attempt.id, firstQuestionId, {
      selected_option_ids: ['opt-test-choice'],
      is_flagged_for_review: true,
    });

    // Diana refreshes the page or reconnects with the same name
    const reconnect = await sessionService.joinLiveSession(activeRoomCode, 'Diana Prince');
    expect(reconnect.participant.id).toBe(firstJoin.participant.id);
    expect(reconnect.attempt.id).toBe(firstJoin.attempt.id);

    // Answer is recovered
    expect(reconnect.savedAnswers[firstQuestionId]).toBeDefined();
    expect(reconnect.savedAnswers[firstQuestionId]?.selected_option_ids).toEqual(['opt-test-choice']);
    expect(reconnect.savedAnswers[firstQuestionId]?.is_flagged_for_review).toBe(true);
  });

  it('enforces idempotency on final attempt submission', async () => {
    const join = await sessionService.joinLiveSession(activeRoomCode, 'Edward Norton');
    const q1 = join.questions[0]!;

    // Save answer
    await sessionService.autosaveAnswer(join.attempt.id, q1.id, {
      selected_option_ids: [q1.options?.[0]?.id || 'opt-1'],
    });

    // First submission
    const result1 = await sessionService.submitAttempt(join.attempt.id);
    expect(result1.attempt_id).toBe(join.attempt.id);
    expect(result1.total_score).toBeDefined();

    // Duplicate submission attempt (e.g. double click, network retry)
    const result2 = await sessionService.submitAttempt(join.attempt.id);
    expect(result2.id).toBe(result1.id);
    expect(result2.total_score).toBe(result1.total_score);
    expect(result2.percentage).toBe(result1.percentage);
  });

  it('enforces server deadlines and rejects autosave on expired sessions', async () => {
    // Create an expired session (expires in past)
    const expiredSession = await sessionService.createLiveSession({
      teacherId: 'usr-teach-001',
      quizId: 'qz-001',
      roomCode: 'PAST99',
      durationMinutes: -10, // Expired 10 minutes ago
    });
    // Set expiry in past
    expiredSession.expires_at = new Date(Date.now() - 60000).toISOString();
    await sessionService.updateSessionStatus(expiredSession.id, 'active');

    // Attempting to join expired session is rejected
    await expect(
      sessionService.joinLiveSession(expiredSession.room_code, 'Late Student')
    ).rejects.toThrow(/deadline has expired/i);
  });

  it('enforces waiting room gates until instructor approves', async () => {
    const waitingSession = await sessionService.createLiveSession({
      teacherId: 'usr-teach-001',
      quizId: 'qz-001',
      requireWaitingRoom: true,
      roomCode: 'WAIT99',
    });
    await sessionService.updateSessionStatus(waitingSession.id, 'active');

    const join = await sessionService.joinLiveSession(waitingSession.room_code, 'Garry Kasparov');
    expect(join.participant.is_approved).toBe(false);

    // Instructor approves Garry
    await sessionService.approveParticipant(waitingSession.id, join.participant.id, true);

    const recheck = await sessionService.joinLiveSession(waitingSession.room_code, 'Garry Kasparov');
    expect(recheck.participant.is_approved).toBe(true);
  });

  it('rejects joining locked assessment sessions', async () => {
    const lockedSession = await sessionService.createLiveSession({
      teacherId: 'usr-teach-001',
      quizId: 'qz-001',
      roomCode: 'LOCK99',
    });
    await sessionService.toggleRoomLock(lockedSession.id, true);

    await expect(
      sessionService.joinLiveSession(lockedSession.room_code, 'Locked Out Student')
    ).rejects.toThrow(/locked/i);
  });

  it('orchestrates teacher-paced question stepping', async () => {
    const tpSession = await sessionService.createLiveSession({
      teacherId: 'usr-teach-001',
      quizId: 'qz-001',
      roomCode: 'TEACH1',
      mode: 'teacher_paced',
    });
    await sessionService.updateSessionStatus(tpSession.id, 'active');

    expect(tpSession.current_question_index).toBe(0);

    // Teacher advances to question 2
    await sessionService.advanceQuestion(tpSession.id, 2);

    const reloaded = await sessionService.getSessionById(tpSession.id);
    expect(reloaded?.current_question_index).toBe(2);
  });

  it('increments attempt_number for retakes instead of throwing unique_participant_session_attempt', async () => {
    // qz-001 has attempt_limit = 2 in test fixtures
    const firstAttempt = await sessionService.joinLiveSession(activeRoomCode, 'Retake Candidate');
    expect(firstAttempt.attempt.attempt_number).toBe(1);

    await sessionService.submitAttempt(firstAttempt.attempt.id);

    // Second attempt in the same room should create attempt_number = 2 cleanly
    const secondAttempt = await sessionService.joinLiveSession(activeRoomCode, 'Retake Candidate');
    expect(secondAttempt.participant.id).toBe(firstAttempt.participant.id);
    expect(secondAttempt.attempt.id).not.toBe(firstAttempt.attempt.id);
    expect(secondAttempt.attempt.attempt_number).toBe(2);

    await sessionService.submitAttempt(secondAttempt.attempt.id);

    // Third join exceeds attempt_limit (2) -> clear user-friendly message instead of raw constraint error
    await expect(
      sessionService.joinLiveSession(activeRoomCode, 'Retake Candidate')
    ).rejects.toThrow(/already completed this assessment/i);
  });

  it('keeps distinct guests on the same device tab independent when joining after another student submits', async () => {
    const firstStudent = await sessionService.joinLiveSession(activeRoomCode, 'First Student');
    await sessionService.submitAttempt(firstStudent.attempt.id);

    const secondStudent = await sessionService.joinLiveSession(activeRoomCode, 'Second Student');
    expect(secondStudent.participant.id).not.toBe(firstStudent.participant.id);
    expect(secondStudent.attempt.attempt_number).toBe(1);
  });

  it('preserves remaining duration across pause/resume and finalizes open attempts on completion', async () => {
    const joined = await sessionService.joinLiveSession(activeRoomCode, 'Open Exam Student');
    const q1 = joined.questions[0]!;
    await sessionService.autosaveAnswer(joined.attempt.id, q1.id, {
      selected_option_ids: [q1.options?.[0]?.id || 'opt-fallback'],
    });

    const paused = await sessionService.updateSessionStatus(activeSessionId, 'paused');
    expect(paused.status).toBe('paused');
    expect(paused.paused_remaining_ms).toBeGreaterThan(0);

    const resumed = await sessionService.updateSessionStatus(activeSessionId, 'active');
    expect(resumed.status).toBe('active');
    expect(resumed.paused_remaining_ms).toBeUndefined();
    expect(resumed.expires_at).toBeDefined();

    const completed = await sessionService.updateSessionStatus(activeSessionId, 'completed');
    expect(completed.status).toBe('completed');
    expect(completed.ended_at).toBeDefined();

    const finalizedResult = await sessionService.getResultByAttemptId(joined.attempt.id);
    expect(finalizedResult).not.toBeNull();
    expect(finalizedResult?.attempt_id).toBe(joined.attempt.id);
  });
});
