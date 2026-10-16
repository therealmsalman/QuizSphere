-- Start each student timer exactly once on the server after the student
-- acknowledges the pre-exam instructions. Rejoins reuse the original start.
ALTER TABLE public.attempts
    ADD COLUMN IF NOT EXISTS student_started_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.join_live_session(
    p_room_code VARCHAR,
    p_student_name VARCHAR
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
    v_attempt_id UUID;
    v_clean_name VARCHAR(150);
    v_remaining_seconds INTEGER;
    v_time_limit_seconds INTEGER;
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

    IF v_session.status IN ('completed', 'archived') THEN
        RAISE EXCEPTION 'This assessment session has already ended.';
    END IF;
    IF v_session.is_locked THEN
        RAISE EXCEPTION 'This room is currently locked by the instructor.';
    END IF;
    IF v_session.expires_at IS NOT NULL AND now() > v_session.expires_at THEN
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
        ) VALUES (
            v_session.id, auth.uid(), v_clean_name, v_is_approved, now()
        ) RETURNING id INTO v_participant_id;
    ELSE
        UPDATE public.participants
        SET last_ping_at = now()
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

CREATE OR REPLACE FUNCTION public.start_student_assessment(
    p_attempt_id UUID,
    p_participant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_attempt public.attempts%ROWTYPE;
    v_participant public.participants%ROWTYPE;
    v_session public.live_sessions%ROWTYPE;
    v_quiz public.quizzes%ROWTYPE;
    v_started_at TIMESTAMPTZ;
    v_time_limit_seconds INTEGER;
    v_remaining_seconds INTEGER;
BEGIN
    SELECT * INTO v_attempt
    FROM public.attempts
    WHERE id = p_attempt_id AND participant_id = p_participant_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assessment attempt was not found for this participant.';
    END IF;

    SELECT * INTO v_participant
    FROM public.participants
    WHERE id = v_attempt.participant_id;
    IF NOT FOUND OR v_participant.session_id IS DISTINCT FROM v_attempt.session_id THEN
        RAISE EXCEPTION 'Participant is not valid for this assessment.';
    END IF;
    IF auth.uid() IS NOT NULL AND v_attempt.student_id IS NOT NULL
       AND v_attempt.student_id <> auth.uid() THEN
        RAISE EXCEPTION 'This assessment attempt belongs to another student.';
    END IF;
    IF NOT v_participant.is_approved THEN
        RAISE EXCEPTION 'Wait for your instructor to admit you before starting.';
    END IF;
    IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'This assessment attempt is no longer in progress.';
    END IF;

    SELECT * INTO v_session FROM public.live_sessions WHERE id = v_attempt.session_id;
    IF NOT FOUND OR v_session.status <> 'active' THEN
        RAISE EXCEPTION 'The instructor has not started this assessment yet.';
    END IF;
    IF v_session.is_locked THEN
        RAISE EXCEPTION 'This assessment room is locked.';
    END IF;
    IF v_session.expires_at IS NOT NULL AND now() >= v_session.expires_at THEN
        RAISE EXCEPTION 'The assessment deadline has expired.';
    END IF;

    SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_attempt.quiz_id;
    v_time_limit_seconds := coalesce(v_quiz.time_limit_minutes, 20) * 60;
    v_started_at := coalesce(v_attempt.student_started_at, now());

    IF v_attempt.student_started_at IS NULL THEN
        UPDATE public.attempts
        SET student_started_at = v_started_at,
            started_at = v_started_at,
            updated_at = now()
        WHERE id = v_attempt.id;
    END IF;

    v_remaining_seconds := greatest(0, v_time_limit_seconds - floor(
        extract(epoch FROM (now() - v_started_at))
    )::INTEGER);
    IF v_session.expires_at IS NOT NULL THEN
        v_remaining_seconds := least(
            v_remaining_seconds,
            greatest(0, floor(extract(epoch FROM (v_session.expires_at - now())))::INTEGER)
        );
    END IF;

    RETURN jsonb_build_object('remaining_seconds', v_remaining_seconds);
END;
$$;

REVOKE ALL ON FUNCTION public.join_live_session(VARCHAR, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_live_session(VARCHAR, VARCHAR) TO authenticated, anon;
REVOKE ALL ON FUNCTION public.start_student_assessment(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_student_assessment(UUID, UUID) TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
