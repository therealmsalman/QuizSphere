-- Give an authenticated student a complete list of their own attempts,
-- without granting broad access to quizzes, sessions, or other students' rows.
-- Scores and grading summaries are included only after their result is released.
CREATE OR REPLACE FUNCTION public.get_student_assessment_history()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT coalesce(jsonb_agg(jsonb_build_object(
        'attempt_id', a.id,
        'quiz_id', a.quiz_id,
        'quiz_title', q.title,
        'room_code', s.room_code,
        'session_status', s.status,
        'attempt_number', a.attempt_number,
        'status', a.status,
        'started_at', a.started_at,
        'submitted_at', a.submitted_at,
        'duration_seconds', a.duration_seconds,
        'result_released', coalesce(r.is_released_to_student, false),
        'total_score', CASE WHEN r.is_released_to_student THEN r.total_score END,
        'max_possible_score', CASE WHEN r.is_released_to_student THEN r.max_possible_score END,
        'percentage', CASE WHEN r.is_released_to_student THEN r.percentage END,
        'passed', CASE WHEN r.is_released_to_student THEN r.passed END,
        'correct_count', CASE WHEN r.is_released_to_student THEN r.correct_count END,
        'incorrect_count', CASE WHEN r.is_released_to_student THEN r.incorrect_count END
    ) ORDER BY coalesce(a.submitted_at, a.started_at) DESC), '[]'::jsonb)
    FROM public.attempts a
    JOIN public.quizzes q ON q.id = a.quiz_id
    LEFT JOIN public.live_sessions s ON s.id = a.session_id
    LEFT JOIN public.results r ON r.attempt_id = a.id
    WHERE auth.uid() IS NOT NULL
      AND a.student_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.get_student_assessment_history() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_assessment_history() TO authenticated;
