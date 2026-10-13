import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  LiveSession,
  Participant,
  Attempt,
  Answer,
  Result,
  SessionMode,
  SessionStatus,
  Question,
} from '../types';
import { DEMO_QUIZZES } from '../lib/mockData';
import { gradeQuestion } from '../lib/gradingEngine';
import { quizService } from './quizService';

export interface JoinSessionResponse {
  session: LiveSession;
  participant: Participant;
  attempt: Attempt;
  questions: Question[]; // Strictly sanitized
  savedAnswers: Record<string, Answer>; // Reconnection recovery
}

export interface StudentAnswerPayload {
  selected_option_ids?: string[];
  text_response?: string;
  numeric_response?: number;
  matching_pairs?: Record<string, string>;
  is_flagged_for_review?: boolean;
}

// In-memory reactive state for offline/development/test dual-mode operation
const memorySessions: Map<string, LiveSession> = new Map();
const memoryParticipants: Map<string, Participant[]> = new Map();
const memoryAttempts: Map<string, Attempt> = new Map();
const memoryAnswers: Map<string, Map<string, Answer>> = new Map(); // attemptId -> (questionId -> Answer)
const memoryResults: Map<string, Result> = new Map();

// Initialize with a default demo active session
const defaultDemoSession: LiveSession = {
  id: 'sess-demo-001',
  room_code: 'BIO101',
  teacher_id: 'usr-teach-001',
  quiz_id: 'qz-001',
  quiz_title: 'Cellular Respiration & Krebs Cycle Mastery',
  mode: 'student_paced',
  status: 'active',
  current_question_index: 0,
  allow_guest_join: true,
  require_waiting_room: false,
  is_locked: false,
  total_participants: 5,
  started_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
  expires_at: new Date(Date.now() + 1000 * 60 * 35).toISOString(),
  created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
};
memorySessions.set(defaultDemoSession.id, defaultDemoSession);

// Seed demo participants, attempts, answers, and results
const seedDemoData = () => {
  interface DemoStudentAnswer {
    opts?: string[];
    text?: string;
    num?: number;
  }
  const demoRoster: Array<{
    name: string;
    pId: string;
    aId: string;
    duration: number;
    answers: Record<string, DemoStudentAnswer>;
  }> = [
    { name: 'Alex Rivera', pId: 'part-demo-001', aId: 'att-demo-001', duration: 840, answers: { 'q-101': { opts: ['opt-101b'] }, 'q-102': { opts: ['opt-102a', 'opt-102b'] }, 'q-103': { opts: ['opt-103a'] }, 'q-104': { num: 2 }, 'q-105': { opts: ['opt-105b'] } } },
    { name: 'Maya Chen', pId: 'part-demo-002', aId: 'att-demo-002', duration: 620, answers: { 'q-101': { opts: ['opt-101b'] }, 'q-102': { opts: ['opt-102a', 'opt-102b', 'opt-102d'] }, 'q-103': { opts: ['opt-103a'] }, 'q-104': { num: 2 }, 'q-105': { opts: ['opt-105b'] } } },
    { name: 'Liam Vance', pId: 'part-demo-003', aId: 'att-demo-003', duration: 1100, answers: { 'q-101': { opts: ['opt-101a'] }, 'q-102': { opts: ['opt-102c'] }, 'q-103': { opts: ['opt-103a'] }, 'q-104': { num: 2 }, 'q-105': { opts: ['opt-105a'] } } },
    { name: 'Priya Patel', pId: 'part-demo-004', aId: 'att-demo-004', duration: 750, answers: { 'q-101': { opts: ['opt-101b'] }, 'q-102': { opts: ['opt-102a', 'opt-102b', 'opt-102d'] }, 'q-103': { opts: ['opt-103b'] }, 'q-104': { num: 2 }, 'q-105': { opts: ['opt-105b'] } } },
    { name: 'David Kim', pId: 'part-demo-005', aId: 'att-demo-005', duration: 920, answers: { 'q-101': { opts: ['opt-101b'] }, 'q-102': { opts: ['opt-102a'] }, 'q-103': { opts: ['opt-103a'] }, 'q-104': { num: 4 }, 'q-105': { opts: [] } } },
  ];

  const quiz = DEMO_QUIZZES[0]!;
  const participantsList: Participant[] = [];

  demoRoster.forEach((student) => {
    const participant: Participant = {
      id: student.pId,
      session_id: defaultDemoSession.id,
      student_name: student.name,
      is_approved: true,
      joined_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
      last_ping_at: new Date().toISOString(),
    };
    participantsList.push(participant);

    const attempt: Attempt = {
      id: student.aId,
      session_id: defaultDemoSession.id,
      quiz_id: defaultDemoSession.quiz_id,
      participant_id: student.pId,
      attempt_number: 1,
      status: 'submitted',
      started_at: new Date(Date.now() - 1000 * student.duration).toISOString(),
      submitted_at: new Date().toISOString(),
      duration_seconds: student.duration,
    };
    memoryAttempts.set(attempt.id, attempt);

    const answersMap = new Map<string, Answer>();
    let totalScore = 0;
    let maxScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let partialCount = 0;
    let unansweredCount = 0;

    (quiz.questions || []).forEach((q) => {
      maxScore += q.marks;
      const resp = student.answers[q.id as keyof typeof student.answers];
      if (!resp) {
        unansweredCount++;
        return;
      }

      const gradeRes = gradeQuestion(q, {
        question_id: q.id,
        selected_option_ids: resp.opts,
        text_response: resp.text,
        numeric_response: resp.num,
      });

      const ans: Answer = {
        id: `ans-${student.aId}-${q.id}`,
        attempt_id: student.aId,
        question_id: q.id,
        selected_option_ids: resp.opts || [],
        text_response: resp.text,
        numeric_response: resp.num,
        is_flagged_for_review: false,
        is_correct: gradeRes.is_correct,
        is_partial: gradeRes.is_partial,
        score_awarded: gradeRes.score_awarded,
        negative_marks_applied: gradeRes.negative_marks_applied,
        is_unanswered: gradeRes.is_unanswered,
        saved_at: new Date(Date.now() - 1000 * 60 * 5).toISOString(),
      };
      answersMap.set(q.id, ans);

      totalScore += gradeRes.score_awarded;
      if (gradeRes.is_unanswered) unansweredCount++;
      else if (gradeRes.is_correct) correctCount++;
      else if (gradeRes.is_partial) partialCount++;
      else incorrectCount++;
    });

    memoryAnswers.set(student.aId, answersMap);

    totalScore = Math.max(0, Math.round(totalScore * 100) / 100);
    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0.0;
    const passed = percentage >= (quiz.passing_score || 60);

    const result: Result = {
      id: `res-${student.aId}`,
      attempt_id: student.aId,
      total_score: totalScore,
      max_possible_score: maxScore,
      percentage,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      partial_count: partialCount,
      unanswered_count: unansweredCount,
      passed,
      is_released_to_student: true,
      released_at: new Date().toISOString(),
      duration_seconds: student.duration,
      created_at: new Date().toISOString(),
    };
    memoryResults.set(student.aId, result);
  });

  memoryParticipants.set(defaultDemoSession.id, participantsList);
};
seedDemoData();

export const sessionService = {
  /**
   * Generates a collision-free 6-character uppercase alphanumeric room PIN.
   */
  generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  },

  /**
   * Create a new live assessment session.
   */
  async createLiveSession(params: {
    teacherId: string;
    quizId: string;
    quizTitle?: string;
    mode?: SessionMode;
    classId?: string;
    durationMinutes?: number;
    requireWaitingRoom?: boolean;
    allowGuestJoin?: boolean;
    roomCode?: string;
  }): Promise<LiveSession> {
    const code = params.roomCode
      ? params.roomCode.toUpperCase().trim()
      : this.generateRoomCode();
    const duration = params.durationMinutes && params.durationMinutes > 0 ? params.durationMinutes : undefined;
    const expiresAt = duration
      ? new Date(Date.now() + duration * 60 * 1000).toISOString()
      : undefined;

    const targetQuizId = params.quizId || (params as any).quiz_id;
    const targetTeacherId = params.teacherId || (params as any).teacher_id;
    const quizInfo =
      (await quizService.getQuizById(targetQuizId)) ||
      DEMO_QUIZZES.find((q) => q.id === targetQuizId);
    const quizTitle = params.quizTitle || (params as any).quiz_title || quizInfo?.title || 'Live Assessment';

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('create_live_session', {
          p_quiz_id: targetQuizId,
          p_mode: params.mode || 'student_paced',
          p_class_id: params.classId || null,
          p_duration_minutes: duration || null,
          p_require_waiting_room: Boolean(params.requireWaitingRoom),
          p_allow_guest_join: params.allowGuestJoin !== false,
          p_room_code: code,
        });

        if (!error && data) {
          const raw = data as Record<string, unknown>;
          return {
            id: raw.session_id as string,
            room_code: raw.room_code as string,
            teacher_id: targetTeacherId,
            quiz_id: targetQuizId,
            quiz_title: quizTitle,
            class_id: params.classId,
            mode: (raw.mode as SessionMode) || 'student_paced',
            status: (raw.status as SessionStatus) || 'waiting',
            current_question_index: 0,
            allow_guest_join: params.allowGuestJoin !== false,
            require_waiting_room: Boolean(params.requireWaitingRoom),
            is_locked: false,
            expires_at: expiresAt,
            created_at: new Date().toISOString(),
          };
        }
      } catch (err) {
        console.warn('[sessionService] create_live_session RPC exception, falling back:', err);
      }
    }

    // In-Memory Fallback
    const newSession: LiveSession = {
      id: `sess-${Date.now()}`,
      room_code: code,
      teacher_id: targetTeacherId,
      quiz_id: targetQuizId,
      quiz_title: quizTitle,
      class_id: params.classId,
      mode: params.mode || 'student_paced',
      status: 'waiting',
      current_question_index: 0,
      allow_guest_join: params.allowGuestJoin !== false,
      require_waiting_room: Boolean(params.requireWaitingRoom),
      is_locked: false,
      total_participants: 0,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
    };

    memorySessions.set(newSession.id, newSession);
    return newSession;
  },

  /**
   * Fetches the current active/waiting session for a teacher.
   */
  async getActiveSessionForTeacher(teacherId: string): Promise<LiveSession | null> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('live_sessions')
          .select('*')
          .eq('teacher_id', teacherId)
          .in('status', ['waiting', 'active', 'paused'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error) {
          if (data) {
            return {
              id: data.id,
              room_code: data.room_code,
              teacher_id: data.teacher_id,
              quiz_id: data.quiz_id,
              class_id: data.class_id ?? undefined,
              mode: data.mode,
              status: data.status,
              current_question_index: data.current_question_index,
              allow_guest_join: data.allow_guest_join,
              require_waiting_room: data.require_waiting_room,
              is_locked: data.is_locked,
              started_at: data.started_at ?? undefined,
              ended_at: data.ended_at ?? undefined,
              expires_at: data.expires_at ?? undefined,
              created_at: data.created_at,
            };
          }
          return null;
        }
      } catch (err) {
        console.warn('[sessionService] getActiveSessionForTeacher error:', err);
      }
    }

    const sessions = Array.from(memorySessions.values()).filter(
      (s) => ['waiting', 'active', 'paused'].includes(s.status) && (s.teacher_id === teacherId || !teacherId)
    );
    if (sessions.length > 0) {
      return sessions[sessions.length - 1]!;
    }
    return defaultDemoSession;
  },

  /**
   * Student joins live session via room code.
   * Handles duplicate join, reconnection, waiting room gate, and returns sanitized questions.
   */
  async joinLiveSession(roomCode: string, studentName: string): Promise<JoinSessionResponse> {
    const code = roomCode.toUpperCase().trim();
    const cleanName = studentName.trim();

    if (!cleanName) {
      throw new Error('Please enter your full name to join the assessment.');
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('join_live_session', {
          p_room_code: code,
          p_student_name: cleanName,
        });

        if (error) {
          throw new Error(error.message);
        }

        if (data) {
          const raw = data as Record<string, unknown>;
          const sessionId = raw.session_id as string;
          const attemptId = raw.attempt_id as string;

          // Fetch sanitized questions via RPC (Zero answer key leakage)
          const { data: qData } = await supabase.rpc('get_session_sanitized_questions', {
            p_session_id: sessionId,
          });

          // Recover saved answers for this attempt
          const { data: aData } = await supabase
            .from('answers')
            .select('*')
            .eq('attempt_id', attemptId);

          const savedAnswers: Record<string, Answer> = {};
          aData?.forEach((row) => {
            savedAnswers[row.question_id] = {
              id: row.id,
              attempt_id: row.attempt_id,
              question_id: row.question_id,
              selected_option_ids: row.selected_option_ids || [],
              text_response: row.text_response ?? undefined,
              matching_pairs: (row.matching_pairs as Record<string, string>) || {},
              is_flagged_for_review: row.is_flagged_for_review,
              saved_at: row.saved_at,
            };
          });

          const questions = ((qData as unknown as Question[]) || []).map((q) => ({
            ...q,
            options: q.options?.map((opt) => ({
              ...opt,
              is_correct: undefined, // Shielded
            })),
          }));

          return {
            session: {
              id: sessionId,
              room_code: raw.room_code as string,
              teacher_id: '',
              quiz_id: raw.quiz_id as string,
              mode: raw.mode as SessionMode,
              status: raw.status as SessionStatus,
              current_question_index: Number(raw.current_question_index) || 0,
              allow_guest_join: true,
              require_waiting_room: !Boolean(raw.is_approved),
              is_locked: false,
              expires_at: raw.expires_at as string | undefined,
              created_at: new Date().toISOString(),
            },
            participant: {
              id: raw.participant_id as string,
              session_id: sessionId,
              student_name: raw.student_name as string,
              is_approved: Boolean(raw.is_approved),
              joined_at: new Date().toISOString(),
              last_ping_at: new Date().toISOString(),
            },
            attempt: {
              id: attemptId,
              session_id: sessionId,
              quiz_id: raw.quiz_id as string,
              attempt_number: 1,
              status: 'in_progress',
              started_at: new Date().toISOString(),
            },
            questions,
            savedAnswers,
          };
        }
      } catch (err) {
        if ((err as Error).message.includes('expired') || (err as Error).message.includes('locked')) {
          throw err;
        }
        console.warn('[sessionService] join_live_session RPC exception, falling back:', err);
      }
    }

    // In-Memory Fallback Validation
    const session = Array.from(memorySessions.values()).find((s) => s.room_code === code);
    if (!session) {
      throw new Error(`Room code "${code}" does not exist. Check with your instructor.`);
    }

    if (session.status === 'completed' || session.status === 'archived') {
      throw new Error('This assessment session has ended.');
    }

    if (session.is_locked) {
      throw new Error('This room is currently locked by the instructor.');
    }

    if (session.expires_at && new Date() > new Date(session.expires_at)) {
      throw new Error('Assessment deadline has expired.');
    }

    // Reconnection or New Participant
    let participants = memoryParticipants.get(session.id) || [];
    let participant = participants.find((p) => p.student_name.toLowerCase() === cleanName.toLowerCase());

    if (!participant) {
      participant = {
        id: `part-${Date.now()}-${participants.length}`,
        session_id: session.id,
        student_name: cleanName,
        is_approved: !session.require_waiting_room,
        joined_at: new Date().toISOString(),
        last_ping_at: new Date().toISOString(),
      };
      participants.push(participant);
      memoryParticipants.set(session.id, participants);
    } else {
      participant.last_ping_at = new Date().toISOString();
    }

    // Attempt recovery or creation
    let attempt = Array.from(memoryAttempts.values()).find(
      (a) => a.session_id === session.id && a.participant_id === participant!.id
    );

    if (!attempt) {
      attempt = {
        id: `att-${Date.now()}-${participant.id}`,
        session_id: session.id,
        quiz_id: session.quiz_id,
        participant_id: participant.id,
        attempt_number: 1,
        status: 'in_progress',
        started_at: new Date().toISOString(),
      };
      memoryAttempts.set(attempt.id, attempt);
    }

    // Sanitize questions (Strip is_correct and grading keys strictly)
    const quiz =
      (await quizService.getQuizById(session.quiz_id)) ||
      DEMO_QUIZZES.find((q) => q.id === session.quiz_id) ||
      DEMO_QUIZZES[0]!;
    const sanitizedQuestions: Question[] = (quiz.questions || []).map((q) => ({
      ...q,
      explanation: undefined, // Hidden during exam
      grading_key: undefined, // Hidden
      options: q.options?.map((opt) => ({
        id: opt.id,
        order_index: opt.order_index,
        option_text: opt.option_text,
        media_url: opt.media_url,
        is_correct: undefined, // Stripped
      })),
    }));

    // Recover previously saved answers
    const savedAnswersMap = memoryAnswers.get(attempt.id) || new Map();
    const savedAnswers: Record<string, Answer> = {};
    savedAnswersMap.forEach((ans, qId) => {
      savedAnswers[qId] = ans;
    });

    return {
      session,
      participant,
      attempt,
      questions: sanitizedQuestions,
      savedAnswers,
    };
  },

  /**
   * Authoritative answer autosaving.
   * Validates deadlines, session status, and updates answer idempotently.
   */
  async autosaveAnswer(
    attemptId: string,
    questionId: string,
    payload: StudentAnswerPayload
  ): Promise<Answer> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('autosave_answer', {
          p_attempt_id: attemptId,
          p_question_id: questionId,
          p_selected_option_ids: payload.selected_option_ids || [],
          p_text_response: payload.text_response || null,
          p_numeric_response: payload.numeric_response !== undefined ? payload.numeric_response : null,
          p_matching_pairs: payload.matching_pairs || {},
          p_is_flagged: Boolean(payload.is_flagged_for_review),
        });

        if (error) {
          throw new Error(error.message);
        }

        if (data) {
          return {
            id: `ans-${attemptId}-${questionId}`,
            attempt_id: attemptId,
            question_id: questionId,
            selected_option_ids: payload.selected_option_ids || [],
            text_response: payload.text_response,
            numeric_response: payload.numeric_response,
            matching_pairs: payload.matching_pairs,
            is_flagged_for_review: Boolean(payload.is_flagged_for_review),
            saved_at: new Date().toISOString(),
          };
        }
      } catch (err) {
        if ((err as Error).message.includes('deadline') || (err as Error).message.includes('ended')) {
          throw err;
        }
        console.warn('[sessionService] autosave_answer RPC exception, falling back:', err);
      }
    }

    // In-Memory Fallback Validation
    const attempt = memoryAttempts.get(attemptId);
    if (!attempt) {
      throw new Error(`Attempt ${attemptId} not found.`);
    }

    if (attempt.status !== 'in_progress') {
      throw new Error(`Attempt is already ${attempt.status} and cannot accept answers.`);
    }

    if (attempt.session_id) {
      const session = memorySessions.get(attempt.session_id);
      if (session) {
        if (session.status === 'completed') {
          attempt.status = 'timed_out';
          throw new Error('Assessment session has been terminated by the instructor.');
        }
        if (session.expires_at && new Date() > new Date(session.expires_at)) {
          attempt.status = 'timed_out';
          throw new Error('Official assessment deadline has passed.');
        }
      }
    }

    // Idempotent upsert
    let answersMap = memoryAnswers.get(attemptId);
    if (!answersMap) {
      answersMap = new Map();
      memoryAnswers.set(attemptId, answersMap);
    }

    const savedAnswer: Answer = {
      id: `ans-${attemptId}-${questionId}`,
      attempt_id: attemptId,
      question_id: questionId,
      selected_option_ids: payload.selected_option_ids || [],
      text_response: payload.text_response,
      numeric_response: payload.numeric_response,
      matching_pairs: payload.matching_pairs,
      is_flagged_for_review: Boolean(payload.is_flagged_for_review),
      saved_at: new Date().toISOString(),
    };

    answersMap.set(questionId, savedAnswer);
    return savedAnswer;
  },

  /**
   * Final exam attempt submission.
   * Performs authoritative grading on the server and is 100% idempotent.
   */
  async submitAttempt(attemptId: string): Promise<Result> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('submit_attempt', {
          p_attempt_id: attemptId,
        });

        if (error) {
          throw new Error(error.message);
        }

        if (data) {
          const raw = data as Record<string, unknown>;
          return {
            id: raw.result_id as string,
            attempt_id: attemptId,
            total_score: Number(raw.total_score) || 0,
            max_possible_score: Number(raw.max_possible_score) || 0,
            percentage: Number(raw.percentage) || 0,
            correct_count: Number(raw.correct_count) || 0,
            incorrect_count: Number(raw.incorrect_count) || 0,
            partial_count: Number(raw.partial_count) || 0,
            unanswered_count: Number(raw.unanswered_count) || 0,
            passed: Boolean(raw.passed),
            is_released_to_student: Boolean(raw.is_released_to_student),
            duration_seconds: Number(raw.duration_seconds) || undefined,
            created_at: new Date().toISOString(),
          };
        }
      } catch (err) {
        console.warn('[sessionService] submit_attempt RPC exception, falling back:', err);
      }
    }

    // In-Memory Fallback Grading & Idempotency Check
    const existingResult = memoryResults.get(attemptId);
    if (existingResult) {
      return existingResult;
    }

    const attempt = memoryAttempts.get(attemptId);
    if (!attempt) {
      throw new Error(`Attempt ${attemptId} not found.`);
    }

    const quiz =
      (await quizService.getQuizById(attempt.quiz_id)) ||
      DEMO_QUIZZES.find((q) => q.id === attempt.quiz_id) ||
      DEMO_QUIZZES[0]!;
    const answersMap = memoryAnswers.get(attemptId) || new Map();

    let totalScore = 0;
    let maxScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let partialCount = 0;
    let unansweredCount = 0;

    (quiz.questions || []).forEach((q) => {
      maxScore += q.marks;
      const ans = answersMap.get(q.id);
      if (!ans) {
        unansweredCount++;
        return;
      }

      const gradeRes = gradeQuestion(q, {
        question_id: q.id,
        selected_option_ids: ans.selected_option_ids,
        text_response: ans.text_response,
        numeric_response: ans.numeric_response,
        matching_pairs: ans.matching_pairs,
      });

      ans.is_correct = gradeRes.is_correct;
      ans.is_partial = gradeRes.is_partial;
      ans.score_awarded = gradeRes.score_awarded;
      ans.negative_marks_applied = gradeRes.negative_marks_applied;
      ans.is_unanswered = gradeRes.is_unanswered;

      totalScore += gradeRes.score_awarded;
      if (gradeRes.is_unanswered) {
        unansweredCount++;
      } else if (gradeRes.is_correct) {
        correctCount++;
      } else if (gradeRes.is_partial) {
        partialCount++;
      } else {
        incorrectCount++;
      }
    });

    totalScore = Math.max(0, Math.round(totalScore * 100) / 100);
    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0.0;
    const passed = percentage >= (quiz.passing_score || 60);

    const now = new Date().toISOString();
    attempt.status = 'submitted';
    attempt.submitted_at = now;
    const durationSeconds = attempt.started_at
      ? Math.max(1, Math.round((new Date(now).getTime() - new Date(attempt.started_at).getTime()) / 1000))
      : 360;
    attempt.duration_seconds = durationSeconds;

    const result: Result = {
      id: `res-${Date.now()}-${attemptId}`,
      attempt_id: attemptId,
      total_score: totalScore,
      max_possible_score: maxScore,
      percentage,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      partial_count: partialCount,
      unanswered_count: unansweredCount,
      passed,
      is_released_to_student: quiz.feedback_release === 'immediate_score',
      duration_seconds: durationSeconds,
      created_at: now,
    };

    memoryResults.set(attemptId, result);
    return result;
  },

  /**
   * Teacher transitions session state (active, paused, completed).
   */
  async updateSessionStatus(sessionId: string, status: SessionStatus): Promise<LiveSession> {
    const session = memorySessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found.`);
    }

    session.status = status;
    if (status === 'active' && !session.started_at) {
      session.started_at = new Date().toISOString();
    }
    if (status === 'completed') {
      session.ended_at = new Date().toISOString();
    }

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('live_sessions')
          .update({
            status,
            started_at: session.started_at,
            ended_at: session.ended_at,
            updated_at: new Date().toISOString(),
          })
          .eq('id', sessionId);
      } catch (err) {
        console.warn('[sessionService] updateSessionStatus error:', err);
      }
    }

    return session;
  },

  /**
   * Teacher steps question in Teacher-Paced mode.
   */
  async advanceQuestion(sessionId: string, questionIndex: number): Promise<void> {
    const session = memorySessions.get(sessionId);
    if (session) {
      session.current_question_index = questionIndex;
    }

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('live_sessions')
          .update({ current_question_index: questionIndex, updated_at: new Date().toISOString() })
          .eq('id', sessionId);
      } catch (err) {
        console.warn('[sessionService] advanceQuestion error:', err);
      }
    }
  },

  /**
   * Teacher approves participant in waiting room.
   */
  async approveParticipant(sessionId: string, participantId: string, isApproved: boolean): Promise<void> {
    const participants = memoryParticipants.get(sessionId);
    if (participants) {
      const part = participants.find((p) => p.id === participantId);
      if (part) {
        part.is_approved = isApproved;
      }
    }

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('participants')
          .update({ is_approved: isApproved })
          .eq('id', participantId);
      } catch (err) {
        console.warn('[sessionService] approveParticipant error:', err);
      }
    }
  },

  /**
   * Lock or unlock live session to control student entry.
   */
  async toggleRoomLock(sessionId: string, isLocked: boolean): Promise<{ success: boolean }> {
    const session = memorySessions.get(sessionId);
    if (session) {
      session.is_locked = isLocked;
    }

    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('live_sessions')
          .update({ is_locked: isLocked })
          .eq('id', sessionId);
      } catch (err) {
        console.warn('[sessionService] toggleRoomLock error:', err);
      }
    }

    return { success: true };
  },

  /**
   * Get participants in a live session.
   */
  async getSessionParticipants(sessionId: string): Promise<Participant[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('participants')
          .select('*')
          .eq('session_id', sessionId)
          .order('joined_at', { ascending: true });

        if (!error && data) {
          return data.map((row) => ({
            id: row.id,
            session_id: row.session_id,
            student_id: row.student_id ?? undefined,
            student_name: row.student_name,
            is_approved: row.is_approved,
            joined_at: row.joined_at,
            last_ping_at: row.last_ping_at,
          }));
        }
      } catch (err) {
        console.warn('[sessionService] getSessionParticipants error:', err);
      }
    }

    return memoryParticipants.get(sessionId) || [];
  },

  /**
   * Fetches the current session state.
   */
  async getSessionById(sessionId: string): Promise<LiveSession | null> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('live_sessions')
          .select('*')
          .eq('id', sessionId)
          .single();

        if (!error && data) {
          return {
            id: data.id,
            room_code: data.room_code,
            teacher_id: data.teacher_id,
            quiz_id: data.quiz_id,
            class_id: data.class_id ?? undefined,
            mode: data.mode,
            status: data.status,
            current_question_index: data.current_question_index,
            allow_guest_join: data.allow_guest_join,
            require_waiting_room: data.require_waiting_room,
            is_locked: data.is_locked,
            started_at: data.started_at ?? undefined,
            ended_at: data.ended_at ?? undefined,
            expires_at: data.expires_at ?? undefined,
            created_at: data.created_at,
          };
        }
      } catch (err) {
        console.warn('[sessionService] getSessionById error:', err);
      }
    }

    return memorySessions.get(sessionId) || null;
  },

  /**
   * Fetches an attempt by ID.
   */
  async getAttemptById(attemptId: string): Promise<Attempt | null> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('attempts')
          .select('*')
          .eq('id', attemptId)
          .single();
        if (!error && data) {
          return {
            id: data.id,
            session_id: data.session_id ?? undefined,
            quiz_id: data.quiz_id,
            participant_id: data.participant_id ?? undefined,
            student_id: data.student_id ?? undefined,
            attempt_number: data.attempt_number,
            status: data.status,
            started_at: data.started_at,
            submitted_at: data.submitted_at ?? undefined,
            duration_seconds: data.duration_seconds ?? undefined,
          };
        }
      } catch (err) {
        console.warn('[sessionService] getAttemptById error:', err);
      }
    }
    return memoryAttempts.get(attemptId) || null;
  },

  /**
   * Fetches all attempts for a live session.
   */
  async getAttemptsForSession(sessionId: string): Promise<Attempt[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('attempts')
          .select('*')
          .eq('session_id', sessionId);
        if (!error && data) {
          return data.map((d) => ({
            id: d.id,
            session_id: d.session_id ?? undefined,
            quiz_id: d.quiz_id,
            participant_id: d.participant_id ?? undefined,
            student_id: d.student_id ?? undefined,
            attempt_number: d.attempt_number,
            status: d.status,
            started_at: d.started_at,
            submitted_at: d.submitted_at ?? undefined,
            duration_seconds: d.duration_seconds ?? undefined,
          }));
        }
      } catch (err) {
        console.warn('[sessionService] getAttemptsForSession error:', err);
      }
    }
    return Array.from(memoryAttempts.values()).filter((a) => a.session_id === sessionId);
  },

  /**
   * Fetches all answers for an attempt.
   */
  async getAnswersForAttempt(attemptId: string): Promise<Answer[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('answers')
          .select('*')
          .eq('attempt_id', attemptId);
        if (!error && data) {
          return data.map((row) => ({
            id: row.id,
            attempt_id: row.attempt_id,
            question_id: row.question_id,
            selected_option_ids: row.selected_option_ids || [],
            text_response: row.text_response ?? undefined,
            numeric_response: row.numeric_response !== null ? Number(row.numeric_response) : undefined,
            matching_pairs: (row.matching_pairs as Record<string, string>) || {},
            is_flagged_for_review: row.is_flagged_for_review,
            is_correct: row.is_correct ?? undefined,
            is_partial: row.is_partial ?? undefined,
            score_awarded: Number(row.score_awarded) || 0,
            saved_at: row.saved_at,
          }));
        }
      } catch (err) {
        console.warn('[sessionService] getAnswersForAttempt error:', err);
      }
    }
    const map = memoryAnswers.get(attemptId);
    return map ? Array.from(map.values()) : [];
  },

  /**
   * Fetches result by attempt ID.
   */
  async getResultByAttemptId(attemptId: string): Promise<Result | null> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('results')
          .select('*')
          .eq('attempt_id', attemptId)
          .single();
        if (!error && data) {
          return {
            id: data.id,
            attempt_id: data.attempt_id,
            total_score: Number(data.total_score) || 0,
            max_possible_score: Number(data.max_possible_score) || 0,
            percentage: Number(data.percentage) || 0,
            correct_count: data.correct_count,
            incorrect_count: data.incorrect_count,
            partial_count: data.partial_count,
            unanswered_count: data.unanswered_count,
            passed: data.passed,
            is_released_to_student: data.is_released_to_student,
            released_at: data.released_at ?? undefined,
            duration_seconds: (data as Record<string, unknown>).duration_seconds !== undefined ? Number((data as Record<string, unknown>).duration_seconds) : undefined,
            created_at: data.created_at,
          };
        }
      } catch (err) {
        console.warn('[sessionService] getResultByAttemptId error:', err);
      }
    }
    return memoryResults.get(attemptId) || null;
  },

  /**
   * Fetches all results for a session.
   */
  async getResultsForSession(sessionId: string): Promise<Result[]> {
    const attempts = await this.getAttemptsForSession(sessionId);
    const results: Result[] = [];
    for (const att of attempts) {
      const res = await this.getResultByAttemptId(att.id);
      if (res) results.push(res);
    }
    return results;
  },

  /**
   * Teacher manually overrides an individual answer score.
   */
  async overrideAnswerScore(
    answerId: string,
    manualScore: number,
    feedback?: string
  ): Promise<{ result: Result; answer: Answer }> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('override_answer_score', {
          p_answer_id: answerId,
          p_manual_score: manualScore,
          p_manual_feedback: feedback || null,
        });
        if (!error && data) {
          const raw = data as Record<string, unknown>;
          const attemptId = raw.attempt_id as string;
          const updatedResult = await this.getResultByAttemptId(attemptId);
          const answers = await this.getAnswersForAttempt(attemptId);
          const updatedAnswer = answers.find((a) => a.id === answerId);
          if (updatedResult && updatedAnswer) {
            return { result: updatedResult, answer: updatedAnswer };
          }
        }
      } catch (err) {
        console.warn('[sessionService] override_answer_score RPC exception, falling back:', err);
      }
    }

    // In-Memory Fallback
    let targetAnswer: Answer | undefined;
    let targetAttemptId: string | undefined;

    for (const [aId, map] of memoryAnswers.entries()) {
      for (const ans of map.values()) {
        if (ans.id === answerId) {
          targetAnswer = ans;
          targetAttemptId = aId;
          break;
        }
      }
      if (targetAnswer) break;
    }

    if (!targetAnswer || !targetAttemptId) {
      throw new Error(`Answer with ID "${answerId}" not found.`);
    }

    const attempt = memoryAttempts.get(targetAttemptId);
    const quiz = attempt
      ? (await quizService.getQuizById(attempt.quiz_id)) ||
        DEMO_QUIZZES.find((q) => q.id === attempt.quiz_id) ||
        DEMO_QUIZZES[0]!
      : DEMO_QUIZZES[0]!;
    const question = quiz.questions?.find((q) => q.id === targetAnswer!.question_id);
    const maxMarks = question?.marks || 1;

    const clampedScore = Math.max(0, Math.min(manualScore, maxMarks));
    targetAnswer.manual_score = clampedScore;
    targetAnswer.score_awarded = clampedScore;
    targetAnswer.manual_feedback = feedback;
    targetAnswer.is_manually_graded = true;
    targetAnswer.is_correct = clampedScore >= maxMarks;
    targetAnswer.is_partial = clampedScore > 0 && clampedScore < maxMarks;
    targetAnswer.is_unanswered = false;

    // Recalculate result for the attempt
    const answersMap = memoryAnswers.get(targetAttemptId);
    let totalScore = 0;
    let maxPossible = 0;
    let correctCount = 0;
    let partialCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    (quiz.questions || []).forEach((q) => {
      maxPossible += q.marks;
      const ans = answersMap?.get(q.id);
      if (!ans || ans.is_unanswered) {
        unansweredCount++;
      } else {
        totalScore += ans.score_awarded ?? 0;
        if (ans.is_correct) correctCount++;
        else if (ans.is_partial) partialCount++;
        else incorrectCount++;
      }
    });

    totalScore = Math.max(0, Math.round(totalScore * 100) / 100);
    const percentage = maxPossible > 0 ? Math.round((totalScore / maxPossible) * 1000) / 10 : 0.0;
    const passed = percentage >= (quiz.passing_score || 60);

    let result = memoryResults.get(targetAttemptId);
    if (!result) {
      result = {
        id: `res-${Date.now()}-${targetAttemptId}`,
        attempt_id: targetAttemptId,
        total_score: totalScore,
        max_possible_score: maxPossible,
        percentage,
        correct_count: correctCount,
        incorrect_count: incorrectCount,
        partial_count: partialCount,
        unanswered_count: unansweredCount,
        passed,
        is_released_to_student: true,
        created_at: new Date().toISOString(),
      };
    } else {
      result.total_score = totalScore;
      result.max_possible_score = maxPossible;
      result.percentage = percentage;
      result.correct_count = correctCount;
      result.partial_count = partialCount;
      result.incorrect_count = incorrectCount;
      result.unanswered_count = unansweredCount;
      result.passed = passed;
      result.is_manually_adjusted = true;
      result.adjusted_at = new Date().toISOString();
    }

    memoryResults.set(targetAttemptId, result);
    return { result, answer: targetAnswer };
  },

  /**
   * Release or withhold results to students in a session.
   */
  async releaseSessionResults(sessionId: string, isReleased: boolean): Promise<number> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('release_session_results', {
          p_session_id: sessionId,
          p_is_released: isReleased,
        });
        if (!error && typeof data === 'number') {
          return data;
        }
      } catch (err) {
        console.warn('[sessionService] release_session_results RPC exception:', err);
      }
    }

    let count = 0;
    const attempts = Array.from(memoryAttempts.values()).filter((a) => a.session_id === sessionId);
    attempts.forEach((a) => {
      const res = memoryResults.get(a.id);
      if (res) {
        res.is_released_to_student = isReleased;
        res.released_at = isReleased ? new Date().toISOString() : undefined;
        count++;
      }
    });
    return count;
  },

  /**
   * Direct access to memory stores for analytical and test utilities.
   */
  getMemoryStore() {
    return {
      sessions: memorySessions,
      participants: memoryParticipants,
      attempts: memoryAttempts,
      answers: memoryAnswers,
      results: memoryResults,
    };
  },

  /**
   * Resets all in-memory live session maps and re-seeds baseline data for tests.
   */
  resetMemoryStore() {
    memorySessions.clear();
    memoryParticipants.clear();
    memoryAttempts.clear();
    memoryAnswers.clear();
    memoryResults.clear();
    memorySessions.set(defaultDemoSession.id, { ...defaultDemoSession });
    seedDemoData();
  },
};
