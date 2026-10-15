-- Return only non-sensitive quiz delivery settings from the join RPC.
-- Shuffle order is applied by the client with the attempt UUID as a stable seed,
-- so reconnects preserve the same ordering without revealing answer keys.

CREATE OR REPLACE FUNCTION public.join_live_session(
    p_room_code VARCHAR,
    p_student_name VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_session public.live_sessions%ROWTYPE;
    v_code VARCHAR(10);
    v_participant_id UUID;
    v_is_approved BOOLEAN;
    v_attempt_id UUID;
    v_clean_name VARCHAR(150);
    v_quiz_settings JSONB;
BEGIN
    v_code := upper(trim(p_room_code));
    v_clean_name := trim(p_student_name);

    IF length(v_clean_name) = 0 THEN
        RAISE EXCEPTION 'Student name is required.';
    END IF;

    SELECT * INTO v_session FROM public.live_sessions WHERE room_code = v_code;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Room code % does not exist.', v_code;
    END IF;

    IF v_session.status = 'completed' OR v_session.status = 'archived' THEN
        RAISE EXCEPTION 'This assessment session has already ended.';
    END IF;

    IF v_session.is_locked THEN
        RAISE EXCEPTION 'This room is currently locked by the instructor.';
    END IF;

    IF v_session.expires_at IS NOT NULL AND timezone('utc'::text, now()) > v_session.expires_at THEN
        RAISE EXCEPTION 'Assessment deadline has expired.';
    END IF;

    SELECT id, is_approved INTO v_participant_id, v_is_approved
    FROM public.participants
    WHERE session_id = v_session.id AND (
        (auth.uid() IS NOT NULL AND student_id = auth.uid())
        OR student_name = v_clean_name
    );

    IF NOT FOUND THEN
        v_participant_id := NULL;
        v_is_approved := NOT v_session.require_waiting_room;
    END IF;

    IF v_participant_id IS NULL THEN
        INSERT INTO public.participants (
            session_id, student_id, student_name, is_approved, last_ping_at
        )
        VALUES (
            v_session.id, auth.uid(), v_clean_name, v_is_approved, timezone('utc'::text, now())
        )
        RETURNING id INTO v_participant_id;
    ELSE
        UPDATE public.participants
        SET last_ping_at = timezone('utc'::text, now())
        WHERE id = v_participant_id;
    END IF;

    SELECT id INTO v_attempt_id
    FROM public.attempts
    WHERE session_id = v_session.id
      AND participant_id = v_participant_id
      AND status = 'in_progress';

    IF v_attempt_id IS NULL THEN
        INSERT INTO public.attempts (
            session_id, quiz_id, participant_id, student_id, status, started_at
        )
        VALUES (
            v_session.id, v_session.quiz_id, v_participant_id, auth.uid(),
            'in_progress', timezone('utc'::text, now())
        )
        RETURNING id INTO v_attempt_id;
    END IF;

    SELECT settings INTO v_quiz_settings
    FROM public.quizzes
    WHERE id = v_session.quiz_id;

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
        'attempt_id', v_attempt_id,
        'expires_at', v_session.expires_at,
        'shuffle_questions', coalesce((v_quiz_settings ->> 'shuffle_questions')::BOOLEAN, false),
        'shuffle_options', coalesce((v_quiz_settings ->> 'shuffle_options')::BOOLEAN, false)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.join_live_session(VARCHAR, VARCHAR) TO authenticated, anon;
