import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Json } from '../types/database.types';
import {
  LiveSession,
  Participant,
  Attempt,
  Answer,
  Result,
  SessionMode,
  SessionStatus,
  Question,
  ReleasedAttemptReview,
  StudentAssessmentHistoryItem,
} from '../types';
import { quizService } from './quizService';

export interface JoinSessionResponse {
  session: LiveSession;
  participant: Participant;
  attempt: Attempt;
  questions: Question[]; // Strictly sanitized
  savedAnswers: Record<string, Answer>; // Reconnection recovery
  assessment: {
    title: string;
    description?: string;
    topic?: string;
    difficulty: 'easy' | 'medium' | 'hard';
    timeLimitMinutes: number;
    hasTimeLimit: boolean;
    allowPreviousEditing: boolean;
  };
  hasStarted: boolean;
  remainingSeconds: number;
}

export interface StartAssessmentResult {
  remainingSeconds: number;
  hasTimeLimit: boolean;
  timeLimitMinutes: number;
}

export interface StudentAnswerPayload {
  selected_option_ids?: string[];
  text_response?: string;
  numeric_response?: number;
  matching_pairs?: Record<string, string>;
  is_flagged_for_review?: boolean;
}

function parsePausedRemainingMs(settings: unknown): number | undefined {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return undefined;
  const raw = (settings as Record<string, unknown>).paused_remaining_ms;
  return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : undefined;
}

interface LiveSessionRowShape {
  id: string;
  room_code: string;
  teacher_id: string;
  quiz_id: string;
  class_id: string | null;
  mode: string;
  status: string;
  current_question_index: number;
  allow_guest_join: boolean;
  require_waiting_room: boolean;
  is_locked: boolean;
  started_at: string | null;
  ended_at: string | null;
  expires_at: string | null;
  settings?: unknown;
  created_at: string;
}

function mapLiveSessionRow(row: LiveSessionRowShape): LiveSession {
  return {
    id: row.id,
    room_code: row.room_code,
    teacher_id: row.teacher_id,
    quiz_id: row.quiz_id,
    class_id: row.class_id ?? undefined,
    mode: row.mode as SessionMode,
    status: row.status as SessionStatus,
    current_question_index: row.current_question_index,
    allow_guest_join: row.allow_guest_join,
    require_waiting_room: row.require_waiting_room,
    is_locked: row.is_locked,
    started_at: row.started_at ?? undefined,
    ended_at: row.ended_at ?? undefined,
    expires_at: row.expires_at ?? undefined,
    paused_remaining_ms: parsePausedRemainingMs(row.settings),
    created_at: row.created_at,
  };
}

export const sessionService = {
  /** Loads the signed-in student's own attempt history and only released grades. */
  async getStudentAssessmentHistory(): Promise<StudentAssessmentHistoryItem[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('get_student_assessment_history');
    if (error) {
      throw new Error(`Failed to load assessment history: ${error.message}`);
    }

    const records = Array.isArray(data) ? data as Array<Record<string, unknown>> : [];
    return records.map((record) => ({
      attempt_id: record.attempt_id as string,
      quiz_id: record.quiz_id as string,
      quiz_title: record.quiz_title as string,
      room_code: (record.room_code as string | null) ?? undefined,
      session_status: (record.session_status as StudentAssessmentHistoryItem['session_status']) ?? undefined,
      attempt_number: Number(record.attempt_number) || 1,
      status: record.status as StudentAssessmentHistoryItem['status'],
      started_at: record.started_at as string,
      submitted_at: (record.submitted_at as string | null) ?? undefined,
      duration_seconds: record.duration_seconds === null || record.duration_seconds === undefined
        ? undefined
        : Number(record.duration_seconds),
      result_released: Boolean(record.result_released),
      total_score: record.total_score === null || record.total_score === undefined ? undefined : Number(record.total_score),
      max_possible_score: record.max_possible_score === null || record.max_possible_score === undefined
        ? undefined
        : Number(record.max_possible_score),
      percentage: record.percentage === null || record.percentage === undefined ? undefined : Number(record.percentage),
      passed: typeof record.passed === 'boolean' ? record.passed : undefined,
      correct_count: record.correct_count === null || record.correct_count === undefined ? undefined : Number(record.correct_count),
      incorrect_count: record.incorrect_count === null || record.incorrect_count === undefined ? undefined : Number(record.incorrect_count),
    }));
  },

  /**
   * Creates a live session row in the database using the authoritative RPC.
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
    roomCode: string;
  }): Promise<LiveSession> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const code = params.roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,10}$/.test(code)) {
      throw new Error('Room code must contain 4–10 letters, numbers, or hyphens.');
    }
    const duration = params.durationMinutes !== undefined ? params.durationMinutes : undefined;
    const expiresAt = duration !== undefined
      ? new Date(Date.now() + duration * 60 * 1000).toISOString()
      : undefined;

    const targetQuizId = params.quizId;
    const targetTeacherId = params.teacherId;
    const quizInfo = await quizService.getQuizById(targetQuizId);
    const quizTitle = params.quizTitle || quizInfo?.title || 'Live Assessment';

    const { data, error } = await supabase.rpc('create_live_session', {
      p_quiz_id: targetQuizId,
      p_mode: params.mode || 'student_paced',
      p_class_id: params.classId || null,
      p_duration_minutes: duration || null,
      p_require_waiting_room: Boolean(params.requireWaitingRoom),
      p_allow_guest_join: params.allowGuestJoin !== false,
      p_room_code: code,
    });

    if (error || !data) {
      throw new Error(`Failed to create live session: ${error?.message || 'Unknown database error'}`);
    }

    const raw = data as Record<string, unknown>;
    return {
      id: (raw.session_id || raw.id) as string,
      room_code: (raw.room_code || raw.code) as string,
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
      expires_at: (raw.expires_at as string) || expiresAt,
      created_at: new Date().toISOString(),
    };
  },

  /**
   * Fetches the current active/waiting session for a teacher.
   */
  async getActiveSessionForTeacher(teacherId: string): Promise<LiveSession | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('live_sessions')
      .select('*')
      .eq('teacher_id', teacherId)
      .in('status', ['waiting', 'active', 'paused'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to load active session: ${error.message}`);
    }

    if (!data) return null;

    return mapLiveSessionRow(data);
  },

  /** Lists every live session owned by a teacher, including completed and archived rooms. */
  async getSessionsForTeacher(teacherId: string): Promise<LiveSession[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('live_sessions')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load quiz session history: ${error.message}`);
    }

    return (data || []).map(mapLiveSessionRow);
  },

  /**
   * Student joins live session via room code.
   * Handles duplicate join, reconnection, waiting room gate, and returns sanitized questions.
   */
  async joinLiveSession(roomCode: string, studentName: string): Promise<JoinSessionResponse> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const code = roomCode.toUpperCase().trim();
    const cleanName = studentName.trim();

    if (!cleanName) {
      throw new Error('Please enter your full name to join the assessment.');
    }

    // Keep a browser-tab + student-name scoped identity so a refresh reconnects
    // to the same guest attempt, while separate students on the same device
    // receive distinct participant IDs instead of colliding on one participant row.
    const joinTokenKey = `quizsphere-join-token-${code}:${cleanName.toLowerCase()}`;
    let joinToken = sessionStorage.getItem(joinTokenKey);
    if (!joinToken) {
      joinToken = crypto.randomUUID();
      sessionStorage.setItem(joinTokenKey, joinToken);
    }

    const { data, error } = await supabase.rpc('join_live_session', {
      p_room_code: code,
      p_student_name: cleanName,
      p_join_token: joinToken,
    });

    if (error || !data) {
      throw new Error(error?.message || 'Failed to join session. Please check your room code.');
    }

    const raw = data as Record<string, unknown>;
    const sessionId = raw.session_id as string;
    const attemptId = raw.attempt_id as string;

    const { data: policyData, error: policyError } = await supabase.rpc('get_student_assessment_policy', {
      p_attempt_id: attemptId,
      p_participant_id: raw.participant_id as string,
    });
    if (policyError || !policyData) {
      throw new Error(`Failed to load assessment rules: ${policyError?.message || 'No policy was returned.'}`);
    }
    const policy = policyData as Record<string, unknown>;

    // Fetch sanitized questions via RPC (Zero answer key leakage)
    const { data: qData, error: qError } = await supabase.rpc('get_session_sanitized_questions', {
      p_session_id: sessionId,
    });

    if (qError) {
      throw new Error(`Failed to load assessment questions: ${qError.message}`);
    }

    // Recover saved answers for this attempt
    const { data: aData } = await supabase
      .from('answers')
      .select('*')
      .eq('attempt_id', attemptId);

    const savedAnswers: Record<string, Answer> = {};
    aData?.forEach((row: any) => {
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
        attempt_number: Number(raw.attempt_number) || 1,
        status: 'in_progress',
        started_at: new Date().toISOString(),
      },
      questions,
      savedAnswers,
      assessment: (() => {
        const rawExpiresAt = raw.expires_at as string | null | undefined;
        const expiresRemaining = rawExpiresAt
          ? Math.max(0, Math.floor((new Date(rawExpiresAt).getTime() - Date.now()) / 1000))
          : null;
        const rawLimit =
          raw.time_limit_minutes !== undefined && raw.time_limit_minutes !== null
            ? Number(raw.time_limit_minutes)
            : null;
        let timeLimitMinutes =
          rawLimit !== null && Number.isFinite(rawLimit) && rawLimit > 0
            ? Math.round(rawLimit)
            : expiresRemaining !== null && expiresRemaining > 0
              ? Math.max(1, Math.ceil(expiresRemaining / 60))
              : rawLimit === null && rawExpiresAt === undefined
                ? 20
                : 0;
        let hasTimeLimit =
          typeof raw.has_time_limit === 'boolean'
            ? raw.has_time_limit
            : timeLimitMinutes > 0 || (expiresRemaining !== null && expiresRemaining > 0);
        if (typeof raw.has_time_limit !== 'boolean' && rawLimit === 0 && expiresRemaining !== null && expiresRemaining > 0) {
          timeLimitMinutes = Math.max(1, Math.ceil(expiresRemaining / 60));
          hasTimeLimit = true;
        }
        return {
          title: String(raw.quiz_title || 'Assessment'),
          description: (raw.quiz_description as string | null) ?? undefined,
          topic: (raw.quiz_topic as string | null) ?? undefined,
          difficulty: (raw.quiz_difficulty as 'easy' | 'medium' | 'hard') || 'medium',
          timeLimitMinutes,
          hasTimeLimit,
          allowPreviousEditing: policy.allow_previous_editing !== false,
        };
      })(),
      hasStarted: Boolean(raw.has_started),
      remainingSeconds: (() => {
        const rawExpiresAt = raw.expires_at as string | null | undefined;
        const expiresRemaining = rawExpiresAt
          ? Math.max(0, Math.floor((new Date(rawExpiresAt).getTime() - Date.now()) / 1000))
          : null;
        const rawLimit =
          raw.time_limit_minutes !== undefined && raw.time_limit_minutes !== null
            ? Number(raw.time_limit_minutes)
            : null;
        const explicitRemaining =
          raw.remaining_seconds !== undefined &&
          raw.remaining_seconds !== null &&
          Number.isFinite(Number(raw.remaining_seconds))
            ? Math.max(0, Math.floor(Number(raw.remaining_seconds)))
            : null;

        if (typeof raw.has_time_limit === 'boolean') {
          return raw.has_time_limit ? (explicitRemaining ?? expiresRemaining ?? 0) : 0;
        }
        if (rawLimit === 0 && expiresRemaining !== null && expiresRemaining > 0) {
          return expiresRemaining;
        }
        if (explicitRemaining !== null) {
          return explicitRemaining;
        }
        if (expiresRemaining !== null) {
          return expiresRemaining;
        }
        const effectiveMinutes =
          rawLimit !== null && Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : rawLimit === null ? 20 : 0;
        return effectiveMinutes * 60;
      })(),
    };
  },

  /** Starts the student's timed assessment once, after acknowledgment. */
  async startStudentAssessment(
    attemptId: string,
    participantId: string,
    fallback?: { timeLimitMinutes?: number; expiresAt?: string }
  ): Promise<StartAssessmentResult> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }
    const { data, error } = await supabase.rpc('start_student_assessment', {
      p_attempt_id: attemptId,
      p_participant_id: participantId,
    });
    if (error || !data) {
      throw new Error(error?.message || 'Could not start this assessment. Please try again.');
    }
    const raw = data as Record<string, unknown>;
    const rawRemaining =
      raw.remaining_seconds !== undefined &&
      raw.remaining_seconds !== null &&
      Number.isFinite(Number(raw.remaining_seconds))
        ? Math.max(0, Math.floor(Number(raw.remaining_seconds)))
        : 0;

    if (typeof raw.has_time_limit === 'boolean') {
      return {
        remainingSeconds: raw.has_time_limit ? rawRemaining : 0,
        hasTimeLimit: raw.has_time_limit,
        timeLimitMinutes: Math.max(0, Number(raw.time_limit_minutes) || 0),
      };
    }

    const fallbackExpiresRemaining = fallback?.expiresAt
      ? Math.max(0, Math.floor((new Date(fallback.expiresAt).getTime() - Date.now()) / 1000))
      : null;
    if (rawRemaining > 0) {
      const minutes = Math.max(1, Number(fallback?.timeLimitMinutes) || Math.ceil(rawRemaining / 60));
      return { remainingSeconds: rawRemaining, hasTimeLimit: true, timeLimitMinutes: minutes };
    }
    if (fallbackExpiresRemaining !== null && fallbackExpiresRemaining > 0) {
      return {
        remainingSeconds: fallbackExpiresRemaining,
        hasTimeLimit: true,
        timeLimitMinutes: Math.max(1, Math.ceil(fallbackExpiresRemaining / 60)),
      };
    }
    if (fallback?.timeLimitMinutes && fallback.timeLimitMinutes > 0) {
      return {
        remainingSeconds: fallback.timeLimitMinutes * 60,
        hasTimeLimit: true,
        timeLimitMinutes: fallback.timeLimitMinutes,
      };
    }
    return {
      remainingSeconds: 0,
      hasTimeLimit: false,
      timeLimitMinutes: 0,
    };
  },

  /**
   * Autosaves a student's answer to the database.
   */
  async autosaveAnswer(
    attemptId: string,
    questionId: string,
    payload: StudentAnswerPayload
  ): Promise<Answer> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('autosave_answer', {
      p_attempt_id: attemptId,
      p_question_id: questionId,
      p_selected_option_ids: payload.selected_option_ids || [],
      p_text_response: payload.text_response || null,
      p_numeric_response: payload.numeric_response ?? null,
      p_matching_pairs: payload.matching_pairs || {},
      p_is_flagged: Boolean(payload.is_flagged_for_review),
    });

    if (error) {
      throw new Error(`Autosave failed: ${error.message}`);
    }

    const raw = (data || {}) as Record<string, unknown>;
    return {
      id: (raw.id || raw.answer_id || `ans-${attemptId}-${questionId}`) as string,
      attempt_id: (raw.attempt_id || attemptId) as string,
      question_id: (raw.question_id || questionId) as string,
      selected_option_ids: (raw.selected_option_ids as string[]) || payload.selected_option_ids || [],
      text_response: (raw.text_response as string) || payload.text_response,
      numeric_response: (raw.numeric_response as number) ?? payload.numeric_response,
      matching_pairs: (raw.matching_pairs as Record<string, string>) || payload.matching_pairs,
      is_flagged_for_review: Boolean(raw.is_flagged_for_review ?? payload.is_flagged_for_review),
      score_awarded: raw.score_awarded !== undefined ? Number(raw.score_awarded) : undefined,
      is_correct: raw.is_correct !== undefined ? Boolean(raw.is_correct) : undefined,
      is_unanswered: Boolean(raw.is_unanswered),
      saved_at: (raw.saved_at || raw.submitted_at || raw.created_at) as string || new Date().toISOString(),
    };
  },

  /**
   * Submits a completed attempt.
   */
  async submitAttempt(attemptId: string): Promise<Result> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('submit_attempt', {
      p_attempt_id: attemptId,
    });

    if (error || !data) {
      throw new Error(`Submission failed: ${error?.message || 'Unknown database error'}`);
    }

    const raw = data as Record<string, unknown>;
    return {
      id: (raw.result_id || raw.id) as string,
      attempt_id: (raw.attempt_id || attemptId) as string,
      total_score: Number(raw.total_score) || 0,
      max_possible_score: Number(raw.max_possible_score) || 0,
      percentage: Number(raw.percentage) || 0,
      correct_count: Number(raw.correct_count) || 0,
      incorrect_count: Number(raw.incorrect_count) || 0,
      partial_count: Number(raw.partial_count) || 0,
      unanswered_count: Number(raw.unanswered_count) || 0,
      passed: Boolean(raw.passed),
      is_released_to_student: Boolean(raw.is_released ?? raw.is_released_to_student),
      duration_seconds: raw.duration_seconds !== undefined ? Number(raw.duration_seconds) : undefined,
      created_at: (raw.created_at as string) || new Date().toISOString(),
    };
  },

  /**
   * Fetches session metadata by ID.
   */
  async getSessionById(sessionId: string): Promise<LiveSession | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('live_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();

    if (error || !data) {
      return null;
    }

    return mapLiveSessionRow(data);
  },

  /**
   * Fetches session metadata by room code.
   */
  async getSessionByRoomCode(roomCode: string): Promise<LiveSession | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('live_sessions')
      .select('*')
      .eq('room_code', roomCode.toUpperCase().trim())
      .single();

    if (error || !data) {
      return null;
    }

    return mapLiveSessionRow(data);
  },

  /**
   * Fetches all participants for a session.
   */
  async getSessionParticipants(sessionId: string): Promise<Participant[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('participants')
      .select('id, session_id, student_id, student_name, is_approved, joined_at, last_ping_at')
      .eq('session_id', sessionId)
      .order('joined_at', { ascending: true });

    if (error) {
      throw new Error(`Failed to load participants: ${error.message}`);
    }

    return (data || []).map((row) => ({
      id: row.id,
      session_id: row.session_id,
      student_id: row.student_id ?? undefined,
      student_name: row.student_name,
      is_approved: row.is_approved,
      joined_at: row.joined_at,
      last_ping_at: row.last_ping_at,
    }));
  },

  /**
   * Fetches all attempts for a session.
   */
  async getAttemptsForSession(sessionId: string): Promise<Attempt[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('attempts')
      .select('*')
      .eq('session_id', sessionId);

    if (error) {
      throw new Error(`Failed to load attempts: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      session_id: row.session_id,
      quiz_id: row.quiz_id,
      student_id: row.student_id ?? undefined,
      participant_id: row.participant_id ?? undefined,
      attempt_number: row.attempt_number,
      status: row.status,
      started_at: row.started_at,
      submitted_at: row.submitted_at ?? undefined,
      duration_seconds: row.duration_seconds ?? undefined,
    }));
  },

  /**
   * Fetches answers for an attempt.
   */
  async getAnswersForAttempt(attemptId: string): Promise<Answer[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('answers')
      .select('*')
      .eq('attempt_id', attemptId);

    if (error) {
      throw new Error(`Failed to load answers: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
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
      is_manually_graded: row.is_manually_graded,
      manual_score: row.manual_score !== null ? Number(row.manual_score) : undefined,
      manual_feedback: row.manual_feedback ?? undefined,
      score_awarded: Number(row.score_awarded) || 0,
      saved_at: row.saved_at,
    }));
  },

  /**
   * Fetches result by attempt ID.
   */
  async getResultByAttemptId(attemptId: string): Promise<Result | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('results')
      .select('*')
      .eq('attempt_id', attemptId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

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
      is_manually_adjusted: (data as any).is_manually_adjusted !== undefined ? Boolean((data as any).is_manually_adjusted) : undefined,
      released_at: data.released_at ?? undefined,
      duration_seconds: (data as any).duration_seconds !== undefined ? Number((data as any).duration_seconds) : undefined,
      created_at: data.created_at,
    };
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
   * Updates session status (active, paused, completed, archived).
   * Preserves remaining room time across waiting -> active and paused -> active transitions,
   * and finalizes open attempts + post-exam releases atomically on completion.
   */
  async updateSessionStatus(sessionId: string, status: SessionStatus): Promise<LiveSession> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    if (status === 'completed') {
      const { error: rpcError } = await supabase.rpc('complete_live_session', {
        p_session_id: sessionId,
      });

      const isMissingRpc =
        rpcError &&
        (rpcError.code === 'PGRST202' ||
          rpcError.code === '42883' ||
          /could not find the function|unknown rpc/i.test(rpcError.message || ''));

      if (rpcError && !isMissingRpc) {
        throw new Error(`Failed to complete session: ${rpcError.message}`);
      }

      if (!rpcError) {
        const updated = await this.getSessionById(sessionId);
        if (!updated) {
          throw new Error(`Session ${sessionId} not found after completion.`);
        }
        return updated;
      }
    }

    const { data: existingRow } =
      status === 'active' || status === 'paused'
        ? await supabase
            .from('live_sessions')
            .select('status, created_at, started_at, expires_at, settings')
            .eq('id', sessionId)
            .maybeSingle()
        : { data: null };

    const existingSettings =
      existingRow?.settings &&
      typeof existingRow.settings === 'object' &&
      !Array.isArray(existingRow.settings)
        ? { ...(existingRow.settings as Record<string, unknown>) }
        : undefined;

    let nextExpiresAt: string | undefined;
    let nextSettings: Json | undefined;

    if (status === 'paused' && existingRow) {
      const settingsCopy = { ...(existingSettings || {}) };
      if (existingRow.expires_at) {
        settingsCopy.paused_remaining_ms = Math.max(
          0,
          new Date(existingRow.expires_at).getTime() - Date.now()
        );
        settingsCopy.paused_at = new Date().toISOString();
      }
      nextSettings = settingsCopy as Json;
    } else if (status === 'active' && existingRow) {
      if (existingRow.status === 'paused') {
        const pausedRemainingMs = parsePausedRemainingMs(existingRow.settings);
        if (pausedRemainingMs !== undefined) {
          nextExpiresAt = new Date(Date.now() + pausedRemainingMs).toISOString();
        }
        if (existingSettings) {
          delete existingSettings.paused_remaining_ms;
          delete existingSettings.paused_at;
          nextSettings = existingSettings as Json;
        }
      } else if (
        existingRow.status === 'waiting' &&
        existingRow.expires_at &&
        existingRow.created_at
      ) {
        const durationMs =
          new Date(existingRow.expires_at).getTime() - new Date(existingRow.created_at).getTime();
        if (durationMs > 0) {
          nextExpiresAt = new Date(Date.now() + durationMs).toISOString();
        }
      }
    }

    const { error } = await supabase
      .from('live_sessions')
      .update({
        status,
        ...(status === 'active' && !existingRow?.started_at
          ? { started_at: new Date().toISOString() }
          : {}),
        ...(status === 'completed' ? { ended_at: new Date().toISOString() } : {}),
        ...(nextExpiresAt ? { expires_at: nextExpiresAt } : {}),
        ...(nextSettings !== undefined ? { settings: nextSettings } : {}),
      })
      .eq('id', sessionId);

    if (error) {
      throw new Error(`Failed to update session status: ${error.message}`);
    }

    const updated = await this.getSessionById(sessionId);
    if (!updated) {
      throw new Error(`Session ${sessionId} not found after update.`);
    }

    if (status === 'completed') {
      const { data: quizData, error: quizError } = await supabase
        .from('quizzes')
        .select('feedback_release')
        .eq('id', updated.quiz_id)
        .maybeSingle();
      if (quizError) {
        throw new Error(`Session ended, but its result release setting could not be loaded: ${quizError.message}`);
      }
      if (quizData?.feedback_release === 'post_exam') {
        await this.releaseSessionResults(sessionId, true);
      }
    }

    return updated;
  },

  /**
   * Teacher advances to a question in teacher-paced mode.
   */
  async advanceQuestion(sessionId: string, questionIndex: number): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase
      .from('live_sessions')
      .update({ current_question_index: questionIndex })
      .eq('id', sessionId);

    if (error) {
      throw new Error(`Failed to advance question: ${error.message}`);
    }
  },

  /**
   * Teacher admits or rejects participant from waiting room.
   */
  async approveParticipant(
    sessionId: string,
    participantId: string,
    isApproved: boolean
  ): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await (supabase.rpc as any)('admit_participant', {
      p_session_id: sessionId,
      p_participant_id: participantId,
      p_status: isApproved ? 'admitted' : 'waiting_room',
    });

    if (error) {
      throw new Error(`Failed to update participant status: ${error.message}`);
    }
  },

  /**
   * Locks or unlocks a live session room.
   */
  async toggleRoomLock(sessionId: string, isLocked: boolean): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase
      .from('live_sessions')
      .update({ is_locked: isLocked })
      .eq('id', sessionId);

    if (error) {
      throw new Error(`Failed to toggle room lock: ${error.message}`);
    }
  },

  /**
   * Teacher manually overrides an individual answer score.
   */
  async overrideAnswerScore(
    answerId: string,
    manualScore: number,
    feedback?: string
  ): Promise<{ result: Result; answer: Answer }> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('override_answer_score', {
      p_answer_id: answerId,
      p_manual_score: manualScore,
      p_manual_feedback: feedback || null,
    });

    if (error || !data) {
      throw new Error(`Failed to override score: ${error?.message || 'Unknown database error'}`);
    }

    const raw = data as Record<string, unknown>;
    const attemptId = raw.attempt_id as string;
    const updatedResult = await this.getResultByAttemptId(attemptId);
    const answers = await this.getAnswersForAttempt(attemptId);
    const updatedAnswer = answers.find((a) => a.id === answerId);

    if (!updatedResult || !updatedAnswer) {
      throw new Error('Updated records could not be retrieved from database.');
    }

    return { result: updatedResult, answer: updatedAnswer };
  },

  /**
   * Release or withhold results to students in a session.
   */
  async releaseSessionResults(sessionId: string, isReleased: boolean): Promise<number> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('release_session_results', {
      p_session_id: sessionId,
      p_is_released: isReleased,
    });

    if (error) {
      throw new Error(`Failed to update results release status: ${error.message}`);
    }

    return typeof data === 'number' ? data : 0;
  },

  /** Fetch a result after release using the student's private attempt and participant IDs. */
  async getReleasedResultForParticipant(attemptId: string, participantId: string): Promise<Result | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('get_released_attempt_result', {
      p_attempt_id: attemptId,
      p_participant_id: participantId,
    });
    if (error || !data) return null;

    const raw = data as Record<string, unknown>;
    return {
      id: raw.id as string,
      attempt_id: raw.attempt_id as string,
      total_score: Number(raw.total_score) || 0,
      max_possible_score: Number(raw.max_possible_score) || 0,
      percentage: Number(raw.percentage) || 0,
      correct_count: Number(raw.correct_count) || 0,
      incorrect_count: Number(raw.incorrect_count) || 0,
      partial_count: Number(raw.partial_count) || 0,
      unanswered_count: Number(raw.unanswered_count) || 0,
      passed: Boolean(raw.passed),
      is_released_to_student: Boolean(raw.is_released_to_student),
      released_at: (raw.released_at as string | null) ?? undefined,
      created_at: raw.created_at as string,
    };
  },

  /** Loads this participant's per-question marks only after their result is released. */
  async getReleasedAttemptReview(attemptId: string, participantId: string): Promise<ReleasedAttemptReview | null> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase.rpc('get_released_attempt_review', {
      p_attempt_id: attemptId,
      p_participant_id: participantId,
    });
    if (error || !data) return null;

    const raw = data as Record<string, unknown>;
    const rawResult = raw.result as Record<string, unknown>;
    const result: Result = {
      id: rawResult.id as string,
      attempt_id: rawResult.attempt_id as string,
      total_score: Number(rawResult.total_score) || 0,
      max_possible_score: Number(rawResult.max_possible_score) || 0,
      percentage: Number(rawResult.percentage) || 0,
      correct_count: Number(rawResult.correct_count) || 0,
      incorrect_count: Number(rawResult.incorrect_count) || 0,
      partial_count: Number(rawResult.partial_count) || 0,
      unanswered_count: Number(rawResult.unanswered_count) || 0,
      passed: Boolean(rawResult.passed),
      is_released_to_student: Boolean(rawResult.is_released_to_student),
      released_at: (rawResult.released_at as string | null) ?? undefined,
      created_at: rawResult.created_at as string,
    };

    const answers = Array.isArray(raw.answers)
      ? (raw.answers as Array<Record<string, unknown>>).map((answer) => ({
          question_id: answer.question_id as string,
          is_correct: typeof answer.is_correct === 'boolean' ? answer.is_correct : null,
          is_partial: Boolean(answer.is_partial),
          is_unanswered: Boolean(answer.is_unanswered),
          score_awarded: Number(answer.score_awarded) || 0,
          max_marks: Number(answer.max_marks) || 0,
          selected_option_ids: Array.isArray(answer.selected_option_ids)
            ? answer.selected_option_ids.map(String)
            : [],
          text_response: (answer.text_response as string | null) ?? undefined,
          numeric_response: answer.numeric_response === null || answer.numeric_response === undefined
            ? undefined
            : Number(answer.numeric_response),
          matching_pairs: (answer.matching_pairs as Record<string, string> | null) ?? undefined,
          correct_option_ids: Array.isArray(answer.correct_option_ids)
            ? answer.correct_option_ids.map(String)
            : [],
          accepted_text_answers: Array.isArray(answer.accepted_text_answers)
            ? answer.accepted_text_answers.map(String)
            : [],
          numeric_target: answer.numeric_target === null || answer.numeric_target === undefined
            ? undefined
            : Number(answer.numeric_target),
          numeric_tolerance: answer.numeric_tolerance === null || answer.numeric_tolerance === undefined
            ? undefined
            : Number(answer.numeric_tolerance),
          correct_matching_pairs: (answer.correct_matching_pairs as import('../types/database.types').Json) ?? [],
        }))
      : [];

    return { result, answers };
  },
};
