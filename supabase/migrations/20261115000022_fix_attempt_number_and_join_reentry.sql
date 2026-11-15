-- Fix duplicate key value violates unique constraint "unique_participant_session_attempt"
-- by:
-- 1. Locking the participant row during join to prevent concurrent double-tap insert races.
-- 2. Incrementing attempt_number (max(attempt_number) + 1) whenever retakes are permitted by quiz.attempt_limit.
-- 3. Raising an explicit, readable attempt-limit message instead of colliding on attempt_number = 1
--    when a student has already completed all permitted attempts in the room.

ALTER TABLE public.participants
    DROP CONSTRAINT IF EXISTS unique_session_student_name;

ALTER TABLE public.participants
    ADD COLUMN IF NOT EXISTS join_token UUID;

ALTER TABLE public.attempts
    ADD COLUMN IF NOT EXISTS student_started_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS participants_session_join_token_uidx
    ON public.participants (session_id, join_token)
    WHERE join_token IS NOT NULL;

CREATE OR REPLACE FUNCTION public.join_live_session(
    p_room_code VARCHAR,
    p_student_name VARCHAR,
    p_join_token UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.live_sessions%ROWTYPE;
    v_quiz public.quizzes%ROWTYPE;
    v_attempt public.attempts%ROWTYPE;
    v_code VARCHAR(10);
    v_participant_id UUID;
    v_is_approved BOOLEAN;
    v_clean_name VARCHAR(150);
    v_attempt_limit INTEGER := 1;
    v_attempt_count INTEGER := 0;
    v_max_attempt_number INTEGER := 0;
    v_quiz_limit_minutes INTEGER;
    v_has_time_limit BOOLEAN := false;
    v_remaining_seconds INTEGER := 0;
    v_time_limit_seconds INTEGER := 0;
BEGIN
    v_code := upper(trim(p_room_code));
    v_clean_name := trim(p_student_name);

    IF length(v_clean_name) = 0 THEN
        RAISE EXCEPTION 'Student name is required.';
    END IF;
    IF p_join_token IS NULL THEN
        RAISE EXCEPTION 'Join identity is required. Refresh the page and try again.';
    END IF;

    SELECT * INTO v_session FROM public.live_sessions WHERE room_code = v_code;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Room code % does not exist.', v_code;
    END IF;
    IF v_session.status IN ('completed', 'archived') THEN
        RAISE EXCEPTION 'This assessment session has already ended.';
    END IF;
    IF v_session.is_locked THEN
        RAISE EXCEPTION 'This room is currently locked by the instructor.';
    END IF;
    IF v_session.expires_at IS NOT NULL AND now() > v_session.expires_at THEN
        RAISE EXCEPTION 'Assessment deadline has expired.';
    END IF;

    SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_session.quiz_id;
    v_attempt_limit := greatest(1, coalesce(v_quiz.attempt_limit, 1));

    -- Signed-in students reconnect by account identity. Guest students reconnect
    -- by their tab+name token; display name is never globally unique per room.
    IF auth.uid() IS NOT NULL THEN
        SELECT id, is_approved INTO v_participant_id, v_is_approved
        FROM public.participants
        WHERE session_id = v_session.id AND student_id = auth.uid()
        ORDER BY joined_at
        LIMIT 1;
    END IF;

    IF v_participant_id IS NULL THEN
        SELECT id, is_approved INTO v_participant_id, v_is_approved
        FROM public.participants
        WHERE session_id = v_session.id AND join_token = p_join_token
        LIMIT 1;
    END IF;

    -- Claim one legacy guest row on post-migration reconnect if present.
    IF v_participant_id IS NULL THEN
        SELECT id, is_approved INTO v_participant_id, v_is_approved
        FROM public.participants
        WHERE session_id = v_session.id
          AND student_id IS NULL
          AND join_token IS NULL
          AND student_name = v_clean_name
        ORDER BY joined_at
        LIMIT 1
        FOR UPDATE SKIP LOCKED;
    END IF;

    IF v_participant_id IS NULL THEN
        v_is_approved := NOT v_session.require_waiting_room;
        INSERT INTO public.participants (
            session_id, student_id, student_name, is_approved, last_ping_at, join_token
        ) VALUES (
            v_session.id, auth.uid(), v_clean_name, v_is_approved, now(), p_join_token
        )
        ON CONFLICT (session_id, join_token) WHERE join_token IS NOT NULL DO NOTHING
        RETURNING id INTO v_participant_id;

        IF v_participant_id IS NULL THEN
            SELECT id, is_approved INTO v_participant_id, v_is_approved
            FROM public.participants
            WHERE session_id = v_session.id AND join_token = p_join_token
            LIMIT 1;
        END IF;
    END IF;

    -- Lock participant row so concurrent double-taps cannot insert duplicate attempt_number rows.
    PERFORM 1 FROM public.participants WHERE id = v_participant_id FOR UPDATE;

    SELECT is_approved INTO v_is_approved
    FROM public.participants
    WHERE id = v_participant_id;

    UPDATE public.participants
    SET last_ping_at = now(),
        student_name = v_clean_name,
        student_id = coalesce(student_id, auth.uid()),
        join_token = coalesce(join_token, p_join_token)
    WHERE id = v_participant_id;

    -- Resume active in-progress attempt if one exists
    SELECT * INTO v_attempt
    FROM public.attempts
    WHERE session_id = v_session.id
      AND participant_id = v_participant_id
      AND status = 'in_progress'
    ORDER BY attempt_number DESC
    LIMIT 1;

    IF NOT FOUND THEN
        SELECT count(*)::INTEGER, coalesce(max(attempt_number), 0)::INTEGER
        INTO v_attempt_count, v_max_attempt_number
        FROM public.attempts
        WHERE session_id = v_session.id
          AND participant_id = v_participant_id;

        IF v_attempt_count >= v_attempt_limit THEN
            RAISE EXCEPTION 'You have already completed this assessment (maximum % % allowed). Ask your instructor to allow another attempt or launch a new session.',
                v_attempt_limit,
                CASE WHEN v_attempt_limit = 1 THEN 'attempt' ELSE 'attempts' END;
        END IF;

        INSERT INTO public.attempts (
            session_id, quiz_id, participant_id, student_id, attempt_number, status, started_at
        ) VALUES (
            v_session.id, v_session.quiz_id, v_participant_id, auth.uid(),
            v_max_attempt_number + 1, 'in_progress', now()
        )
        ON CONFLICT ON CONSTRAINT unique_participant_session_attempt DO NOTHING
        RETURNING * INTO v_attempt;

        IF NOT FOUND OR v_attempt.id IS NULL THEN
            SELECT * INTO v_attempt
            FROM public.attempts
            WHERE session_id = v_session.id
              AND participant_id = v_participant_id
              AND status = 'in_progress'
            ORDER BY attempt_number DESC
            LIMIT 1;
        END IF;

        IF v_attempt.id IS NULL THEN
            RAISE EXCEPTION 'Could not initialize assessment attempt. Please retry joining.';
        END IF;
    END IF;

    v_quiz_limit_minutes := CASE
        WHEN v_quiz.time_limit_minutes IS NOT NULL AND v_quiz.time_limit_minutes > 0
            THEN v_quiz.time_limit_minutes
        ELSE NULL
    END;

    IF v_quiz_limit_minutes IS NOT NULL THEN
        v_has_time_limit := true;
        v_time_limit_seconds := v_quiz_limit_minutes * 60;
        v_remaining_seconds := greatest(0, v_time_limit_seconds - coalesce(
            floor(extract(epoch FROM (now() - v_attempt.student_started_at)))::INTEGER,
            0
        ));
        IF v_session.expires_at IS NOT NULL THEN
            v_remaining_seconds := least(
                v_remaining_seconds,
                greatest(0, floor(extract(epoch FROM (v_session.expires_at - now())))::INTEGER)
            );
        END IF;
    ELSIF v_session.expires_at IS NOT NULL THEN
        v_has_time_limit := true;
        v_remaining_seconds := greatest(0, floor(extract(epoch FROM (v_session.expires_at - now())))::INTEGER);
        v_quiz_limit_minutes := greatest(
            1,
            ceil(extract(epoch FROM (v_session.expires_at - coalesce(v_session.started_at, v_session.created_at, now()))) / 60.0)::INTEGER
        );
    ELSE
        v_has_time_limit := false;
        v_remaining_seconds := 0;
        v_quiz_limit_minutes := 0;
    END IF;

    RETURN jsonb_build_object(
        'session_id', v_session.id,
        'room_code', v_session.room_code,
        'quiz_id', v_session.quiz_id,
        'mode', v_session.mode,
        'status', v_session.status,
        'current_question_index', v_session.current_question_index,
        'participant_id', v_participant_id,
        'student_name', v_clean_name,
        'is_approved', v_is_approved,
        'attempt_id', v_attempt.id,
        'attempt_number', v_attempt.attempt_number,
        'expires_at', v_session.expires_at,
        'shuffle_questions', false,
        'shuffle_options', false,
        'quiz_title', v_quiz.title,
        'quiz_description', v_quiz.description,
        'quiz_topic', v_quiz.topic,
        'quiz_difficulty', coalesce(v_quiz.difficulty, 'medium'),
        'time_limit_minutes', coalesce(v_quiz_limit_minutes, 0),
        'has_time_limit', v_has_time_limit,
        'has_started', v_attempt.student_started_at IS NOT NULL,
        'remaining_seconds', v_remaining_seconds
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.join_live_session(
    p_room_code VARCHAR,
    p_student_name VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    RETURN public.join_live_session(
        p_room_code,
        p_student_name,
        gen_random_uuid()
    );
END;
$$;

REVOKE ALL ON FUNCTION public.join_live_session(VARCHAR, VARCHAR, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_live_session(VARCHAR, VARCHAR, UUID) TO authenticated, anon;
REVOKE ALL ON FUNCTION public.join_live_session(VARCHAR, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_live_session(VARCHAR, VARCHAR) TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
