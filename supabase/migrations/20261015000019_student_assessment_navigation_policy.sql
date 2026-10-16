-- Return only the navigation rule required by the student's exam UI. The RPC
-- is attempt/participant scoped and exposes no quiz answers or grading keys.
CREATE OR REPLACE FUNCTION public.get_student_assessment_policy(
    p_attempt_id UUID,
    p_participant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_policy JSONB;
BEGIN
    SELECT jsonb_build_object(
        'allow_previous_editing', coalesce(q.allow_previous_editing, true)
    ) INTO v_policy
    FROM public.attempts a
    JOIN public.participants p
      ON p.id = a.participant_id
     AND p.session_id = a.session_id
    JOIN public.quizzes q ON q.id = a.quiz_id
    WHERE a.id = p_attempt_id
      AND a.participant_id = p_participant_id
      AND (auth.uid() IS NULL OR a.student_id IS NULL OR a.student_id = auth.uid());

    IF v_policy IS NULL THEN
        RAISE EXCEPTION 'Assessment navigation settings are unavailable for this participant.';
    END IF;

    RETURN v_policy;
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_assessment_policy(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_assessment_policy(UUID, UUID) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
