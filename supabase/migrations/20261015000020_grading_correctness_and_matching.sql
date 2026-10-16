-- Keep live grading aligned with the saved rubric for all supported answer
-- types. Option membership is compared by UUID value rather than array index,
-- and matching answers are graded from the stored left_id -> option_id map.
CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_attempt public.attempts%ROWTYPE;
    v_quiz public.quizzes%ROWTYPE;
    v_q RECORD;
    v_ans RECORD;
    v_key RECORD;
    v_score NUMERIC(8, 2) := 0;
    v_max_score NUMERIC(8, 2) := 0;
    v_correct INTEGER := 0;
    v_incorrect INTEGER := 0;
    v_partial INTEGER := 0;
    v_unanswered INTEGER := 0;
    v_q_score NUMERIC(8, 2) := 0;
    v_is_correct BOOLEAN := false;
    v_is_partial BOOLEAN := false;
    v_is_unanswered BOOLEAN := false;
    v_passed BOOLEAN := false;
    v_pct NUMERIC(5, 2) := 0;
    v_existing_result JSONB;
    v_result_id UUID;
    v_num_correct_needed INTEGER;
    v_hits INTEGER;
    v_false_positives INTEGER;
    v_match_count INTEGER;
    v_match_total INTEGER;
BEGIN
    SELECT * INTO v_attempt
    FROM public.attempts
    WHERE id = p_attempt_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt % not found.', p_attempt_id;
    END IF;

    IF v_attempt.student_id IS NOT NULL AND auth.uid() IS NOT NULL
       AND v_attempt.student_id <> auth.uid()
       AND NOT (
           (v_attempt.session_id IS NOT NULL AND EXISTS (
               SELECT 1 FROM public.live_sessions s
               WHERE s.id = v_attempt.session_id AND s.teacher_id = auth.uid()
           ))
           OR public.is_admin()
       ) THEN
        RAISE EXCEPTION 'Access denied: you cannot submit another student''s attempt.';
    END IF;

    IF v_attempt.status IN ('submitted', 'graded') THEN
        SELECT to_jsonb(r.*) INTO v_existing_result
        FROM public.results r WHERE r.attempt_id = p_attempt_id;
        IF v_existing_result IS NOT NULL THEN
            RETURN v_existing_result;
        END IF;
    END IF;
    IF v_attempt.status <> 'in_progress' THEN
        RAISE EXCEPTION 'Attempt is % and cannot be graded.', v_attempt.status;
    END IF;

    SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_attempt.quiz_id;

    FOR v_q IN
        SELECT q.* FROM public.questions q
        WHERE q.quiz_id = v_attempt.quiz_id
        ORDER BY q.order_index
    LOOP
        v_max_score := v_max_score + v_q.marks;
        SELECT * INTO v_ans FROM public.answers
        WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
        SELECT * INTO v_key FROM public.question_grading_keys
        WHERE question_id = v_q.id;

        v_is_unanswered := v_ans.id IS NULL OR (
            coalesce(cardinality(v_ans.selected_option_ids), 0) = 0
            AND nullif(trim(v_ans.text_response), '') IS NULL
            AND v_ans.numeric_response IS NULL
            AND coalesce(v_ans.matching_pairs, '{}'::jsonb) = '{}'::jsonb
        );
        v_q_score := 0;
        v_is_correct := false;
        v_is_partial := false;

        IF v_is_unanswered THEN
            v_unanswered := v_unanswered + 1;
        ELSIF v_q.type IN ('single_choice', 'true_false', 'clinical_case', 'image_based') THEN
            IF coalesce(cardinality(v_key.correct_option_ids), 0) > 0
               AND coalesce(cardinality(v_ans.selected_option_ids), 0) > 0
               AND v_ans.selected_option_ids[1] = ANY(v_key.correct_option_ids) THEN
                v_q_score := v_q.marks;
                v_is_correct := true;
            ELSE
                v_q_score := -v_q.negative_marks;
            END IF;
        ELSIF v_q.type = 'multiple_select' THEN
            SELECT count(DISTINCT correct.option_id)::INTEGER INTO v_num_correct_needed
            FROM unnest(coalesce(v_key.correct_option_ids, ARRAY[]::UUID[])) correct(option_id)
            JOIN public.question_options option_row
              ON option_row.id = correct.option_id
             AND option_row.question_id = v_q.id;
            SELECT
                count(*) FILTER (WHERE selected.option_id = ANY(coalesce(v_key.correct_option_ids, ARRAY[]::UUID[])))::INTEGER,
                count(*) FILTER (WHERE NOT (selected.option_id = ANY(coalesce(v_key.correct_option_ids, ARRAY[]::UUID[]))))::INTEGER
            INTO v_hits, v_false_positives
            FROM (
                SELECT DISTINCT unnest(coalesce(v_ans.selected_option_ids, ARRAY[]::UUID[])) AS option_id
            ) selected
            JOIN public.question_options option_row
              ON option_row.id = selected.option_id
             AND option_row.question_id = v_q.id;

            IF v_num_correct_needed > 0 AND v_hits = v_num_correct_needed AND v_false_positives = 0 THEN
                v_q_score := v_q.marks;
                v_is_correct := true;
            ELSIF v_q.allow_partial_credit AND v_num_correct_needed > 0 AND v_hits > 0 THEN
                v_q_score := greatest(0, round(
                    (v_hits::NUMERIC / v_num_correct_needed::NUMERIC) * v_q.marks
                    - v_false_positives * v_q.negative_marks,
                    2
                ));
                v_is_partial := v_q_score > 0;
            ELSE
                v_q_score := -v_q.negative_marks;
            END IF;
        ELSIF v_q.type IN ('short_answer', 'fill_in_the_blank') THEN
            IF EXISTS (
                SELECT 1 FROM unnest(coalesce(v_key.accepted_text_answers, ARRAY[]::TEXT[])) accepted(value)
                WHERE lower(trim(accepted.value)) = lower(trim(v_ans.text_response))
            ) THEN
                v_q_score := v_q.marks;
                v_is_correct := true;
            ELSE
                v_q_score := -v_q.negative_marks;
            END IF;
        ELSIF v_q.type = 'numeric' THEN
            IF v_key.numeric_target IS NOT NULL
               AND v_ans.numeric_response IS NOT NULL
               AND abs(v_ans.numeric_response - v_key.numeric_target) <= coalesce(v_key.numeric_tolerance, 0) + 0.000001 THEN
                v_q_score := v_q.marks;
                v_is_correct := true;
            ELSE
                v_q_score := -v_q.negative_marks;
            END IF;
        ELSIF v_q.type = 'matching' THEN
            SELECT count(*)::INTEGER,
                   count(*) FILTER (
                       WHERE v_ans.matching_pairs ->> (pair.value ->> 'left_id')
                           = pair.value ->> 'right_option_id'
                   )::INTEGER
            INTO v_match_total, v_match_count
            FROM jsonb_array_elements(coalesce(v_key.matching_pairs, '[]'::jsonb)) pair(value);

            IF coalesce(v_match_total, 0) > 0 AND v_match_count = v_match_total THEN
                v_q_score := v_q.marks;
                v_is_correct := true;
            ELSIF coalesce(v_match_total, 0) > 0 AND v_q.allow_partial_credit AND v_match_count > 0 THEN
                v_q_score := round(v_q.marks * v_match_count::NUMERIC / v_match_total::NUMERIC, 2);
                v_is_partial := v_q_score > 0;
            ELSE
                v_q_score := -v_q.negative_marks;
            END IF;
        ELSE
            v_q_score := 0;
        END IF;

        IF NOT v_is_unanswered THEN
            IF v_is_correct THEN
                v_correct := v_correct + 1;
            ELSIF v_is_partial THEN
                v_partial := v_partial + 1;
            ELSE
                v_incorrect := v_incorrect + 1;
            END IF;
        END IF;

        IF v_ans.id IS NOT NULL THEN
            UPDATE public.answers
            SET score_awarded = v_q_score,
                is_correct = v_is_correct,
                is_partial = v_is_partial,
                is_unanswered = v_is_unanswered,
                graded_at = now()
            WHERE id = v_ans.id;
        END IF;
        v_score := v_score + v_q_score;
    END LOOP;

    v_score := greatest(0, v_score);
    IF v_max_score > 0 THEN
        v_pct := round(v_score / v_max_score * 100, 2);
    END IF;
    v_passed := v_pct >= coalesce(v_quiz.passing_score, 60);

    UPDATE public.attempts
    SET status = 'submitted',
        submitted_at = now(),
        duration_seconds = greatest(0, extract(epoch FROM (now() - started_at))::INTEGER),
        updated_at = now()
    WHERE id = p_attempt_id;

    INSERT INTO public.results (
        attempt_id, total_score, max_possible_score, percentage,
        correct_count, incorrect_count, partial_count, unanswered_count,
        passed, is_released_to_student, released_at
    ) VALUES (
        p_attempt_id, v_score, v_max_score, v_pct,
        v_correct, v_incorrect, v_partial, v_unanswered,
        v_passed,
        (v_quiz.feedback_release = 'immediate_score'),
        CASE WHEN v_quiz.feedback_release = 'immediate_score' THEN now() ELSE NULL END
    )
    ON CONFLICT (attempt_id) DO UPDATE SET
        total_score = EXCLUDED.total_score,
        max_possible_score = EXCLUDED.max_possible_score,
        percentage = EXCLUDED.percentage,
        correct_count = EXCLUDED.correct_count,
        incorrect_count = EXCLUDED.incorrect_count,
        partial_count = EXCLUDED.partial_count,
        unanswered_count = EXCLUDED.unanswered_count,
        passed = EXCLUDED.passed,
        is_released_to_student = EXCLUDED.is_released_to_student
    RETURNING id INTO v_result_id;

    RETURN jsonb_build_object(
        'result_id', v_result_id,
        'attempt_id', p_attempt_id,
        'total_score', v_score,
        'max_possible_score', v_max_score,
        'percentage', v_pct,
        'correct_count', v_correct,
        'incorrect_count', v_incorrect,
        'partial_count', v_partial,
        'unanswered_count', v_unanswered,
        'passed', v_passed,
        'is_released_to_student', (v_quiz.feedback_release = 'immediate_score')
    );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_attempt(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_attempt(UUID) TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
