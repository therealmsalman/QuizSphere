-- Release post-exam scores automatically and let guest students check their
-- own released result without granting broad SELECT access to results.

CREATE OR REPLACE FUNCTION public.get_released_attempt_result(
    p_attempt_id UUID,
    p_participant_id UUID
)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT jsonb_build_object(
        'id', r.id,
        'attempt_id', r.attempt_id,
        'total_score', r.total_score,
        'max_possible_score', r.max_possible_score,
        'percentage', r.percentage,
        'correct_count', r.correct_count,
        'incorrect_count', r.incorrect_count,
        'partial_count', r.partial_count,
        'unanswered_count', r.unanswered_count,
        'passed', r.passed,
        'is_released_to_student', r.is_released_to_student,
        'released_at', r.released_at,
        'created_at', r.created_at
    )
    FROM public.results r
    JOIN public.attempts a ON a.id = r.attempt_id
    WHERE r.attempt_id = p_attempt_id
      AND a.participant_id = p_participant_id
      AND r.is_released_to_student = true
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_released_attempt_result(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_released_attempt_result(UUID, UUID) TO anon, authenticated;
