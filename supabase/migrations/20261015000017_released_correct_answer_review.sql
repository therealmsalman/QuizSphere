-- Include the answer key in a student's review only after their own result
-- has been released. The function's participant and release filters prevent
-- this payload from being used to inspect another attempt or an unreleased quiz.
CREATE OR REPLACE FUNCTION public.get_released_attempt_review(
    p_attempt_id UUID,
    p_participant_id UUID
)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT jsonb_build_object(
        'result', jsonb_build_object(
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
        ),
        'answers', coalesce((
            SELECT jsonb_agg(jsonb_build_object(
                'question_id', q.id,
                'is_correct', a.is_correct,
                'is_partial', coalesce(a.is_partial, false),
                'is_unanswered', (
                    a.id IS NULL
                    OR (
                        coalesce(cardinality(a.selected_option_ids), 0) = 0
                        AND a.text_response IS NULL
                        AND a.numeric_response IS NULL
                        AND coalesce(a.matching_pairs, '{}'::jsonb) = '{}'::jsonb
                    )
                ),
                'score_awarded', coalesce(a.score_awarded, 0),
                'max_marks', q.marks,
                'selected_option_ids', coalesce(a.selected_option_ids, ARRAY[]::UUID[]),
                'text_response', a.text_response,
                'numeric_response', a.numeric_response,
                'matching_pairs', coalesce(a.matching_pairs, '{}'::jsonb),
                'correct_option_ids', coalesce(grading_key.correct_option_ids, ARRAY[]::UUID[]),
                'accepted_text_answers', coalesce(grading_key.accepted_text_answers, ARRAY[]::TEXT[]),
                'numeric_target', grading_key.numeric_target,
                'numeric_tolerance', grading_key.numeric_tolerance,
                'correct_matching_pairs', coalesce(grading_key.matching_pairs, '[]'::jsonb)
            ) ORDER BY q.order_index)
            FROM public.questions q
            LEFT JOIN public.answers a
                ON a.question_id = q.id
               AND a.attempt_id = p_attempt_id
            LEFT JOIN public.question_grading_keys grading_key
                ON grading_key.question_id = q.id
            WHERE q.quiz_id = attempt.quiz_id
        ), '[]'::jsonb)
    )
    FROM public.results r
    JOIN public.attempts attempt ON attempt.id = r.attempt_id
    WHERE r.attempt_id = p_attempt_id
      AND attempt.participant_id = p_participant_id
      AND r.is_released_to_student = true
    LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_released_attempt_review(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_released_attempt_review(UUID, UUID) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
