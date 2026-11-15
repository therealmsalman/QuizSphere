-- Server-authoritative live session completion helper.
-- Ends the session atomically, finalizes & grades any remaining open student
-- attempts so disconnected participants are still recorded accurately, and releases
-- post_exam results immediately when configured.

CREATE OR REPLACE FUNCTION public.complete_live_session(
    p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.live_sessions%ROWTYPE;
    v_quiz_feedback public.feedback_release;
    v_open_attempt RECORD;
    v_finalized_count INTEGER := 0;
BEGIN
    SELECT * INTO v_session
    FROM public.live_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Live session not found.';
    END IF;

    IF NOT (
        v_session.teacher_id = auth.uid()
        OR public.is_admin()
    ) THEN
        RAISE EXCEPTION 'Unauthorized: only the session instructor or administrator can end this session.';
    END IF;

    UPDATE public.live_sessions
    SET status = 'completed',
        ended_at = coalesce(ended_at, timezone('utc'::text, now())),
        updated_at = timezone('utc'::text, now()),
        settings = coalesce(settings, '{}'::jsonb) - 'paused_remaining_ms' - 'paused_at'
    WHERE id = p_session_id
    RETURNING * INTO v_session;

    FOR v_open_attempt IN
        SELECT id
        FROM public.attempts
        WHERE session_id = p_session_id
          AND status IN ('in_progress', 'timed_out')
    LOOP
        PERFORM public.submit_attempt(v_open_attempt.id);
        v_finalized_count := v_finalized_count + 1;
    END LOOP;

    SELECT feedback_release INTO v_quiz_feedback
    FROM public.quizzes
    WHERE id = v_session.quiz_id;

    IF v_quiz_feedback = 'post_exam' THEN
        PERFORM public.release_session_results(p_session_id, true);
    END IF;

    RETURN jsonb_build_object(
        'session_id', v_session.id,
        'status', v_session.status,
        'ended_at', v_session.ended_at,
        'finalized_attempts', v_finalized_count
    );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_live_session(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_live_session(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
