-- Require a teacher-provided code and reserve each code globally, including
-- codes belonging to completed sessions (live_sessions.room_code is unique).
CREATE OR REPLACE FUNCTION public.create_live_session(
    p_quiz_id UUID,
    p_mode public.session_mode DEFAULT 'student_paced',
    p_class_id UUID DEFAULT NULL,
    p_duration_minutes INTEGER DEFAULT NULL,
    p_require_waiting_room BOOLEAN DEFAULT false,
    p_allow_guest_join BOOLEAN DEFAULT true,
    p_room_code VARCHAR DEFAULT NULL,
    p_expires_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_teacher_id UUID := auth.uid();
    v_code VARCHAR(10);
    v_session_id UUID;
    v_expires_at TIMESTAMPTZ := NULL;
BEGIN
    IF v_teacher_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.quizzes
        WHERE id = p_quiz_id AND (teacher_id = v_teacher_id OR public.is_admin())
    ) THEN
        RAISE EXCEPTION 'Quiz not found or unauthorized.';
    END IF;

    IF p_room_code IS NULL
       OR length(trim(p_room_code)) < 4
       OR length(trim(p_room_code)) > 10
       OR upper(trim(p_room_code)) !~ '^[A-Z0-9-]+$' THEN
        RAISE EXCEPTION 'Room code must contain 4–10 letters, numbers, or hyphens.';
    END IF;

    v_code := upper(trim(p_room_code));

    IF EXISTS (SELECT 1 FROM public.live_sessions WHERE room_code = v_code) THEN
        RAISE EXCEPTION 'Room code % has already been used. Choose a different code.', v_code;
    END IF;

    IF p_expires_at IS NOT NULL THEN
        v_expires_at := p_expires_at;
    ELSIF p_duration_minutes IS NOT NULL AND p_duration_minutes > 0 THEN
        v_expires_at := timezone('utc'::text, now()) + (p_duration_minutes || ' minutes')::INTERVAL;
    END IF;

    BEGIN
        INSERT INTO public.live_sessions (
            room_code,
            teacher_id,
            quiz_id,
            class_id,
            mode,
            status,
            require_waiting_room,
            allow_guest_join,
            expires_at,
            created_at,
            updated_at
        )
        VALUES (
            v_code,
            v_teacher_id,
            p_quiz_id,
            p_class_id,
            coalesce(p_mode, 'student_paced'),
            'waiting',
            coalesce(p_require_waiting_room, false),
            coalesce(p_allow_guest_join, true),
            v_expires_at,
            now(),
            now()
        )
        RETURNING id INTO v_session_id;
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION 'Room code % has already been used. Choose a different code.', v_code;
    END;

    RETURN jsonb_build_object(
        'session_id', v_session_id,
        'room_code', v_code,
        'quiz_id', p_quiz_id,
        'mode', coalesce(p_mode, 'student_paced'),
        'status', 'waiting',
        'require_waiting_room', coalesce(p_require_waiting_room, false),
        'allow_guest_join', coalesce(p_allow_guest_join, true),
        'expires_at', v_expires_at
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_live_session(UUID, public.session_mode, UUID, INTEGER, BOOLEAN, BOOLEAN, VARCHAR, TIMESTAMPTZ) TO authenticated;
