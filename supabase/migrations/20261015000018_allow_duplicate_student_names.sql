-- A display name is not a student identity. Keep a per-tab join token for
-- guest reconnection and allow distinct participants to share a room/name.
ALTER TABLE public.participants
    DROP CONSTRAINT IF EXISTS unique_session_student_name;

ALTER TABLE public.participants
    ADD COLUMN IF NOT EXISTS join_token UUID;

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
    v_remaining_seconds INTEGER;
    v_time_limit_seconds INTEGER;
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

    -- Signed-in students reconnect by account identity. Guest students reconnect
    -- by their tab token; the display name is deliberately never unique.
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

    -- Claim one legacy guest row on the first post-migration reconnect so an
    -- already-running attempt isn't lost. Locking prevents simultaneous claims.
    IF v_participant_id IS NULL THEN
        SELECT id, is_approved INTO v_participant_id, v_is_approved
        FROM public.participants
        WHERE session_id = v_session.id
          AND student_id IS NULL
          AND join_token IS NULL
          AND student_name = v_clean_name
        ORDER BY joined_at
        LIMIT 1
        FOR UPDATE;
    END IF;

    IF v_participant_id IS NULL THEN
        v_is_approved := NOT v_session.require_waiting_room;
        INSERT INTO public.participants (
            session_id, student_id, student_name, is_approved, last_ping_at, join_token
        ) VALUES (
            v_session.id, auth.uid(), v_clean_name, v_is_approved, now(), p_join_token
        ) RETURNING id INTO v_participant_id;
    ELSE
        UPDATE public.participants
        SET last_ping_at = now(),
            student_name = v_clean_name,
            student_id = coalesce(student_id, auth.uid()),
            join_token = coalesce(join_token, p_join_token)
        WHERE id = v_participant_id;
    END IF;

    SELECT * INTO v_attempt
    FROM public.attempts
    WHERE session_id = v_session.id
      AND participant_id = v_participant_id
      AND status = 'in_progress'
    LIMIT 1;

    IF NOT FOUND THEN
        INSERT INTO public.attempts (
            session_id, quiz_id, participant_id, student_id, status, started_at
        ) VALUES (
            v_session.id, v_session.quiz_id, v_participant_id, auth.uid(),
            'in_progress', now()
        ) RETURNING * INTO v_attempt;
    END IF;

    SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_session.quiz_id;
    v_time_limit_seconds := coalesce(v_quiz.time_limit_minutes, 20) * 60;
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
        'expires_at', v_session.expires_at,
        'shuffle_questions', coalesce((v_quiz.settings ->> 'shuffle_questions')::BOOLEAN, false),
        'shuffle_options', coalesce((v_quiz.settings ->> 'shuffle_options')::BOOLEAN, false),
        'quiz_title', v_quiz.title,
        'quiz_description', v_quiz.description,
        'quiz_topic', v_quiz.topic,
        'quiz_difficulty', coalesce(v_quiz.difficulty, 'medium'),
        'time_limit_minutes', coalesce(v_quiz.time_limit_minutes, 20),
        'has_started', v_attempt.student_started_at IS NOT NULL,
        'remaining_seconds', v_remaining_seconds
    );
END;
$$;

-- Preserve the old two-argument endpoint for clients that have not refreshed;
-- new clients send a join token and get independent same-name identities.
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
