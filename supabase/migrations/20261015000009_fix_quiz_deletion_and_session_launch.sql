-- ==============================================================================
-- Migration: 20261015000009_fix_quiz_deletion_and_session_launch.sql
-- Target: Hosted Supabase Project (https://aequmgnmjtljnczelnei.supabase.co)
-- Description:
--   1. Convert foreign key constraints on live_sessions and attempts to ON DELETE CASCADE
--      so teachers can delete test quizzes and their associated test sessions cleanly.
--   2. Implement authoritative delete_quiz(p_quiz_id) RPC.
--   3. Overload/recreate create_live_session with optional p_expires_at parameter so both
--      legacy 7-parameter and extended 8-parameter RPC calls match the schema cache seamlessly.
-- Safety: Non-destructive to existing user accounts and valid active data.
-- ==============================================================================

-- 1. Cascade Foreign Key Constraints for Live Sessions and Attempts
DO $$
BEGIN
    -- Drop old RESTRICT constraint on live_sessions.quiz_id if exists
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_schema = 'public'
          AND table_name = 'live_sessions'
          AND constraint_name = 'live_sessions_quiz_id_fkey'
    ) THEN
        ALTER TABLE public.live_sessions DROP CONSTRAINT live_sessions_quiz_id_fkey;
    END IF;

    -- Add CASCADE constraint
    ALTER TABLE public.live_sessions
    ADD CONSTRAINT live_sessions_quiz_id_fkey
    FOREIGN KEY (quiz_id) REFERENCES public.quizzes(id) ON DELETE CASCADE;

    -- Drop old RESTRICT constraint on attempts.quiz_id if exists
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_schema = 'public'
          AND table_name = 'attempts'
          AND constraint_name = 'attempts_quiz_id_fkey'
    ) THEN
        ALTER TABLE public.attempts DROP CONSTRAINT attempts_quiz_id_fkey;
    END IF;

    -- Add CASCADE constraint
    ALTER TABLE public.attempts
    ADD CONSTRAINT attempts_quiz_id_fkey
    FOREIGN KEY (quiz_id) REFERENCES public.quizzes(id) ON DELETE CASCADE;
END $$;

-- 2. Authoritative Stored Procedure: delete_quiz
CREATE OR REPLACE FUNCTION public.delete_quiz(p_quiz_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_quiz_title TEXT;
BEGIN
    -- Verification 1: Caller must be authenticated
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to delete quiz.';
    END IF;

    -- Verification 2: Verify quiz exists and caller is owner or admin
    SELECT title INTO v_quiz_title
    FROM public.quizzes
    WHERE id = p_quiz_id AND (teacher_id = v_caller_id OR public.is_admin());

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quiz not found or you are not authorized to delete it.';
    END IF;

    -- Delete child live sessions (cascades to participants, attempts, answers, results)
    DELETE FROM public.live_sessions WHERE quiz_id = p_quiz_id;

    -- Delete any unlinked attempts
    DELETE FROM public.attempts WHERE quiz_id = p_quiz_id;

    -- Delete the quiz (cascades to questions, question_options, question_grading_keys)
    DELETE FROM public.quizzes WHERE id = p_quiz_id;

    -- Log audit trail event if log_audit_event exists
    BEGIN
        PERFORM public.log_audit_event(
            'ASSESSMENT_DELETED',
            'quizzes',
            p_quiz_id::text,
            'DELETE_QUIZ',
            jsonb_build_object(
                'title', v_quiz_title,
                'quiz_id', p_quiz_id,
                'deleted_by', v_caller_id
            ),
            v_caller_id
        );
    EXCEPTION WHEN OTHERS THEN
        -- Non-blocking audit failure
        NULL;
    END;

    RETURN jsonb_build_object(
        'success', true,
        'message', format('Quiz "%s" deleted successfully.', v_quiz_title),
        'quiz_id', p_quiz_id
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_quiz(UUID) TO authenticated;

-- 3. Robust create_live_session Procedure
-- Drop existing variations to avoid parameter mismatch conflicts in PostgREST schema cache
DROP FUNCTION IF EXISTS public.create_live_session(UUID, public.session_mode, UUID, INTEGER, BOOLEAN, BOOLEAN, VARCHAR);
DROP FUNCTION IF EXISTS public.create_live_session(UUID, public.session_mode, UUID, INTEGER, BOOLEAN, BOOLEAN, VARCHAR, TIMESTAMPTZ);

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
    v_teacher_id UUID;
    v_code VARCHAR(10);
    v_session_id UUID;
    v_expires_at TIMESTAMPTZ := NULL;
BEGIN
    v_teacher_id := auth.uid();
    IF v_teacher_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Verify quiz exists and teacher owns it (or is admin)
    IF NOT EXISTS (
        SELECT 1 FROM public.quizzes
        WHERE id = p_quiz_id AND (teacher_id = v_teacher_id OR public.is_admin())
    ) THEN
        RAISE EXCEPTION 'Quiz not found or unauthorized.';
    END IF;

    -- Generate or validate Room Code
    IF p_room_code IS NOT NULL AND length(trim(p_room_code)) >= 4 THEN
        v_code := upper(trim(p_room_code));
        IF EXISTS (SELECT 1 FROM public.live_sessions WHERE room_code = v_code AND status != 'completed') THEN
            RAISE EXCEPTION 'Room code % is already active. Choose another or auto-generate.', v_code;
        END IF;
    ELSE
        v_code := public.generate_room_code();
    END IF;

    -- Compute expiration deadline
    IF p_expires_at IS NOT NULL THEN
        v_expires_at := p_expires_at;
    ELSIF p_duration_minutes IS NOT NULL AND p_duration_minutes > 0 THEN
        v_expires_at := timezone('utc'::text, now()) + (p_duration_minutes || ' minutes')::INTERVAL;
    END IF;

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
