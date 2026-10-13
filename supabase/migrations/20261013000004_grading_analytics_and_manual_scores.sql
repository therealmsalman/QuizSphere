-- ==============================================================================
-- QUIZSPHERE DATABASE MIGRATION: Stage 5 - Grading, Analytics & Manual Scores
-- Migration ID: 20261013000004_grading_analytics_and_manual_scores.sql
-- ==============================================================================

-- 1. Enhance Answers Table with manual grading columns and status metadata
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'answers' AND column_name = 'negative_marks_applied') THEN
        ALTER TABLE public.answers ADD COLUMN negative_marks_applied NUMERIC(6, 2) NOT NULL DEFAULT 0.00;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'answers' AND column_name = 'is_unanswered') THEN
        ALTER TABLE public.answers ADD COLUMN is_unanswered BOOLEAN NOT NULL DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'answers' AND column_name = 'is_manually_graded') THEN
        ALTER TABLE public.answers ADD COLUMN is_manually_graded BOOLEAN NOT NULL DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'answers' AND column_name = 'manual_score') THEN
        ALTER TABLE public.answers ADD COLUMN manual_score NUMERIC(6, 2);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'answers' AND column_name = 'manual_feedback') THEN
        ALTER TABLE public.answers ADD COLUMN manual_feedback TEXT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'answers' AND column_name = 'graded_by') THEN
        ALTER TABLE public.answers ADD COLUMN graded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 2. Enhance Results Table with adjustment metadata and duration
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'results' AND column_name = 'duration_seconds') THEN
        ALTER TABLE public.results ADD COLUMN duration_seconds INTEGER;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'results' AND column_name = 'is_manually_adjusted') THEN
        ALTER TABLE public.results ADD COLUMN is_manually_adjusted BOOLEAN NOT NULL DEFAULT false;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'results' AND column_name = 'adjusted_by') THEN
        ALTER TABLE public.results ADD COLUMN adjusted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'results' AND column_name = 'adjusted_at') THEN
        ALTER TABLE public.results ADD COLUMN adjusted_at TIMESTAMPTZ;
    END IF;
END $$;

-- 3. Stored Procedure: Release / Withhold Session Results
-- Teacher can publish or withhold results from connected students
CREATE OR REPLACE FUNCTION public.release_session_results(
    p_session_id UUID,
    p_is_released BOOLEAN
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_updated_count INTEGER;
BEGIN
    -- Authorization: Teacher of the session or Admin
    IF NOT (
        EXISTS (SELECT 1 FROM public.live_sessions WHERE id = p_session_id AND teacher_id = auth.uid())
        OR public.is_admin()
    ) THEN
        RAISE EXCEPTION 'Unauthorized: only the session instructor or administrator can release results.';
    END IF;

    UPDATE public.results r
    SET
        is_released_to_student = p_is_released,
        released_at = (CASE WHEN p_is_released THEN timezone('utc'::text, now()) ELSE NULL END)
    FROM public.attempts a
    WHERE a.id = r.attempt_id
      AND a.session_id = p_session_id;

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    RETURN v_updated_count;
END;
$$;

-- 4. Stored Procedure: Manual Score Override
-- Teacher manually adjusts an individual question score and recalculates overall attempt result
CREATE OR REPLACE FUNCTION public.override_answer_score(
    p_answer_id UUID,
    p_manual_score NUMERIC,
    p_manual_feedback TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_attempt_id UUID;
    v_session_id UUID;
    v_quiz_id UUID;
    v_question_id UUID;
    v_max_marks NUMERIC;
    v_passing_score NUMERIC;
    v_clamped_score NUMERIC;
    v_new_total NUMERIC;
    v_max_possible NUMERIC;
    v_new_pct NUMERIC;
    v_new_passed BOOLEAN;
    v_correct_count INTEGER;
    v_partial_count INTEGER;
    v_incorrect_count INTEGER;
    v_unanswered_count INTEGER;
BEGIN
    -- Retrieve answer, attempt, and session context
    SELECT a.attempt_id, a.question_id, att.session_id, att.quiz_id, q.marks, qz.passing_score
    INTO v_attempt_id, v_question_id, v_session_id, v_quiz_id, v_max_marks, v_passing_score
    FROM public.answers a
    JOIN public.attempts att ON att.id = a.attempt_id
    JOIN public.questions q ON q.id = a.question_id
    JOIN public.quizzes qz ON qz.id = att.quiz_id
    WHERE a.id = p_answer_id;

    IF v_attempt_id IS NULL THEN
        RAISE EXCEPTION 'Answer record not found.';
    END IF;

    -- Authorization check: Instructor of session or quiz, or Admin
    IF NOT (
        (v_session_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.live_sessions WHERE id = v_session_id AND teacher_id = auth.uid()))
        OR EXISTS (SELECT 1 FROM public.quizzes WHERE id = v_quiz_id AND teacher_id = auth.uid())
        OR public.is_admin()
    ) THEN
        RAISE EXCEPTION 'Unauthorized: only the teacher can override answer scores.';
    END IF;

    -- Clamp manual score: between 0 and max question marks
    v_clamped_score := ROUND(LEAST(GREATEST(p_manual_score, 0.00), v_max_marks), 2);

    -- Update answer row
    UPDATE public.answers
    SET
        is_manually_graded = true,
        manual_score = v_clamped_score,
        score_awarded = v_clamped_score,
        manual_feedback = p_manual_feedback,
        is_correct = (v_clamped_score >= v_max_marks),
        is_partial = (v_clamped_score > 0 AND v_clamped_score < v_max_marks),
        is_unanswered = false,
        graded_by = auth.uid(),
        graded_at = timezone('utc'::text, now())
    WHERE id = p_answer_id;

    -- Recalculate totals across all answers for this attempt
    SELECT
        COALESCE(SUM(ans.score_awarded), 0.00),
        COUNT(*) FILTER (WHERE ans.is_correct = true),
        COUNT(*) FILTER (WHERE ans.is_partial = true),
        COUNT(*) FILTER (WHERE ans.is_correct = false AND ans.is_partial = false AND ans.is_unanswered = false),
        COUNT(*) FILTER (WHERE ans.is_unanswered = true)
    INTO
        v_new_total,
        v_correct_count,
        v_partial_count,
        v_incorrect_count,
        v_unanswered_count
    FROM public.answers ans
    WHERE ans.attempt_id = v_attempt_id;

    -- Retrieve max possible score from quiz questions
    SELECT COALESCE(SUM(marks), 0.00)
    INTO v_max_possible
    FROM public.questions
    WHERE quiz_id = v_quiz_id;

    v_new_total := GREATEST(0.00, ROUND(v_new_total, 2));
    v_new_pct := CASE WHEN v_max_possible > 0 THEN ROUND((v_new_total / v_max_possible) * 100.0, 2) ELSE 0.00 END;
    v_new_passed := (v_new_pct >= COALESCE(v_passing_score, 60.00));

    -- Update or insert into results
    UPDATE public.results
    SET
        total_score = v_new_total,
        max_possible_score = v_max_possible,
        percentage = v_new_pct,
        correct_count = v_correct_count,
        partial_count = v_partial_count,
        incorrect_count = v_incorrect_count,
        unanswered_count = v_unanswered_count,
        passed = v_new_passed,
        is_manually_adjusted = true,
        adjusted_by = auth.uid(),
        adjusted_at = timezone('utc'::text, now())
    WHERE attempt_id = v_attempt_id;

    RETURN jsonb_build_object(
        'attempt_id', v_attempt_id,
        'answer_id', p_answer_id,
        'manual_score', v_clamped_score,
        'new_total_score', v_new_total,
        'new_percentage', v_new_pct,
        'passed', v_new_passed
    );
END;
$$;

-- 5. Stored Procedure: Session Analytics Aggregator
-- Computes class averages, score distribution, pass rate, and question performance
CREATE OR REPLACE FUNCTION public.get_session_analytics(
    p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session RECORD;
    v_total_participants INTEGER;
    v_total_submissions INTEGER;
    v_avg_pct NUMERIC(5, 2);
    v_median_pct NUMERIC(5, 2);
    v_highest_pct NUMERIC(5, 2);
    v_lowest_pct NUMERIC(5, 2);
    v_pass_count INTEGER;
    v_pass_rate NUMERIC(5, 2);
    v_avg_duration INTEGER;
    v_dist_90_100 INTEGER;
    v_dist_75_89 INTEGER;
    v_dist_60_74 INTEGER;
    v_dist_below_60 INTEGER;
    v_questions JSONB;
BEGIN
    -- Verify session existence and authorization
    SELECT s.*, q.title as quiz_title
    INTO v_session
    FROM public.live_sessions s
    JOIN public.quizzes q ON q.id = s.quiz_id
    WHERE s.id = p_session_id;

    IF v_session.id IS NULL THEN
        RAISE EXCEPTION 'Session not found.';
    END IF;

    IF NOT (v_session.teacher_id = auth.uid() OR public.is_admin()) THEN
        RAISE EXCEPTION 'Unauthorized: only the teacher or admin can view session analytics.';
    END IF;

    -- Count participants and submissions
    SELECT COUNT(*) INTO v_total_participants
    FROM public.participants WHERE session_id = p_session_id;

    SELECT
        COUNT(*),
        ROUND(COALESCE(AVG(r.percentage), 0.00), 2),
        ROUND(COALESCE(MAX(r.percentage), 0.00), 2),
        ROUND(COALESCE(MIN(r.percentage), 0.00), 2),
        COUNT(*) FILTER (WHERE r.passed = true),
        COALESCE(AVG(r.duration_seconds), 0)::integer
    INTO
        v_total_submissions,
        v_avg_pct,
        v_highest_pct,
        v_lowest_pct,
        v_pass_count,
        v_avg_duration
    FROM public.results r
    JOIN public.attempts a ON a.id = r.attempt_id
    WHERE a.session_id = p_session_id;

    v_pass_rate := CASE WHEN v_total_submissions > 0 THEN ROUND((v_pass_count::numeric / v_total_submissions) * 100.0, 2) ELSE 0.00 END;

    -- Calculate median percentage
    SELECT COALESCE(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.percentage), 0.00)::numeric(5, 2)
    INTO v_median_pct
    FROM public.results r
    JOIN public.attempts a ON a.id = r.attempt_id
    WHERE a.session_id = p_session_id;

    -- Score distribution buckets
    SELECT
        COUNT(*) FILTER (WHERE r.percentage >= 90.0),
        COUNT(*) FILTER (WHERE r.percentage >= 75.0 AND r.percentage < 90.0),
        COUNT(*) FILTER (WHERE r.percentage >= 60.0 AND r.percentage < 75.0),
        COUNT(*) FILTER (WHERE r.percentage < 60.0)
    INTO
        v_dist_90_100,
        v_dist_75_89,
        v_dist_60_74,
        v_dist_below_60
    FROM public.results r
    JOIN public.attempts a ON a.id = r.attempt_id
    WHERE a.session_id = p_session_id;

    -- Aggregate per-question accuracy and accuracy metrics
    SELECT jsonb_agg(
        jsonb_build_object(
            'question_id', q.id,
            'order_index', q.order_index,
            'prompt', q.prompt,
            'type', q.type,
            'marks', q.marks,
            'total_answers', COUNT(ans.id),
            'correct_count', COUNT(ans.id) FILTER (WHERE ans.is_correct = true),
            'partial_count', COUNT(ans.id) FILTER (WHERE ans.is_partial = true),
            'incorrect_count', COUNT(ans.id) FILTER (WHERE ans.is_correct = false AND ans.is_partial = false AND ans.is_unanswered = false),
            'unanswered_count', COUNT(ans.id) FILTER (WHERE ans.is_unanswered = true),
            'average_score', ROUND(COALESCE(AVG(ans.score_awarded), 0.00), 2),
            'accuracy_percentage', CASE
                WHEN COUNT(ans.id) > 0 THEN ROUND((COUNT(ans.id) FILTER (WHERE ans.is_correct = true)::numeric / COUNT(ans.id)) * 100.0, 2)
                ELSE 0.00
            END,
            'is_frequently_missed', (
                COUNT(ans.id) > 0
                AND (COUNT(ans.id) FILTER (WHERE ans.is_correct = true)::numeric / COUNT(ans.id)) < 0.60
            )
        )
        ORDER BY q.order_index ASC
    )
    INTO v_questions
    FROM public.questions q
    LEFT JOIN public.attempts att ON att.quiz_id = q.quiz_id AND att.session_id = p_session_id
    LEFT JOIN public.answers ans ON ans.question_id = q.id AND ans.attempt_id = att.id
    WHERE q.quiz_id = v_session.quiz_id;

    RETURN jsonb_build_object(
        'session_id', p_session_id,
        'room_code', v_session.room_code,
        'quiz_title', v_session.quiz_title,
        'total_participants', v_total_participants,
        'total_submissions', v_total_submissions,
        'class_average_percentage', v_avg_pct,
        'median_percentage', v_median_pct,
        'highest_score', v_highest_pct,
        'lowest_score', v_lowest_pct,
        'pass_rate_percentage', v_pass_rate,
        'average_duration_seconds', v_avg_duration,
        'score_distribution', jsonb_build_array(
            jsonb_build_object('label', '90–100% (Mastery)', 'count', v_dist_90_100),
            jsonb_build_object('label', '75–89% (Proficient)', 'count', v_dist_75_89),
            jsonb_build_object('label', '60–74% (Passing)', 'count', v_dist_60_74),
            jsonb_build_object('label', '<60% (Needs Review)', 'count', v_dist_below_60)
        ),
        'question_accuracies', COALESCE(v_questions, '[]'::jsonb)
    );
END;
$$;

-- 6. Permissions & Grants
GRANT EXECUTE ON FUNCTION public.release_session_results(UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.override_answer_score(UUID, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_session_analytics(UUID) TO authenticated;
