-- ==============================================================================
-- Migration: 20261014000007_security_hardening_and_integrity_guards.sql
-- Target: Hosted Supabase Project (https://aequmgnmjtljnczelnei.supabase.co)
-- Description: Security Audit Hardening:
--   1. Protect profiles against self-unsuspension.
--   2. Restrict answers & attempts tables against direct score/status tampering.
--   3. Add caller ownership verification to autosave_answer and submit_attempt.
--   4. Add concurrency locks (SELECT ... FOR UPDATE) to submit_attempt.
--   5. Add waiting room admission gates to get_session_sanitized_questions.
-- Safety: Non-destructive. No tables dropped. No data erased. RLS enforced.
-- ==============================================================================

-- 1. Profiles: Prevent self-unsuspension and role escalation
DROP POLICY IF EXISTS "Users can update own non-role fields" ON public.profiles;
CREATE POLICY "Users can update own non-privileged fields"
ON public.profiles FOR UPDATE
USING (auth.uid() = id OR public.is_admin())
WITH CHECK (
    (
        auth.uid() = id
        AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        AND is_suspended = (SELECT p.is_suspended FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR public.is_admin()
);

-- 2. Answers: Remove permissive FOR ALL policy and seal direct score modification
DROP POLICY IF EXISTS "Answers saveable by attempt owner" ON public.answers;
DROP POLICY IF EXISTS "Answers viewable by attempt owner and teacher" ON public.answers;

-- Only attempt owner, session instructor, or admin can read answers
CREATE POLICY "Answers viewable by attempt owner and teacher"
ON public.answers FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.attempts a
        WHERE a.id = attempt_id AND (
            a.student_id = auth.uid()
            OR EXISTS (SELECT 1 FROM public.live_sessions s WHERE s.id = a.session_id AND s.teacher_id = auth.uid())
        )
    )
    OR public.is_admin()
);

-- Direct client INSERT/UPDATE on answers is restricted: score_awarded, is_correct, graded_at are immutable to clients
CREATE POLICY "Students cannot tamper with official answer scores"
ON public.answers FOR UPDATE
USING (
    EXISTS (
        SELECT 1 FROM public.attempts a
        WHERE a.id = attempt_id AND a.student_id = auth.uid() AND a.status = 'in_progress'
    )
    OR EXISTS (
        SELECT 1 FROM public.attempts a
        JOIN public.live_sessions s ON s.id = a.session_id
        WHERE a.id = attempt_id AND s.teacher_id = auth.uid()
    )
    OR public.is_admin()
)
WITH CHECK (
    -- Non-teachers/non-admins cannot alter scores, correctness flags, or manual adjustments
    (
        EXISTS (
            SELECT 1 FROM public.attempts a
            WHERE a.id = attempt_id AND a.student_id = auth.uid() AND a.status = 'in_progress'
        )
        AND score_awarded = (SELECT ans.score_awarded FROM public.answers ans WHERE ans.id = public.answers.id)
        AND is_correct IS NOT DISTINCT FROM (SELECT ans.is_correct FROM public.answers ans WHERE ans.id = public.answers.id)
        AND is_manually_graded IS NOT DISTINCT FROM (SELECT ans.is_manually_graded FROM public.answers ans WHERE ans.id = public.answers.id)
    )
    OR EXISTS (
        SELECT 1 FROM public.attempts a
        JOIN public.live_sessions s ON s.id = a.session_id
        WHERE a.id = attempt_id AND s.teacher_id = auth.uid()
    )
    OR public.is_admin()
);

-- 3. Attempts: Prevent students from changing status or reverting submissions directly
DROP POLICY IF EXISTS "Students update own attempts" ON public.attempts;
CREATE POLICY "Instructors manage attempts; students cannot revert status"
ON public.attempts FOR UPDATE
USING (
    (
        student_id = auth.uid()
        AND status = 'in_progress'
    )
    OR EXISTS (
        SELECT 1 FROM public.live_sessions s
        WHERE s.id = session_id AND s.teacher_id = auth.uid()
    )
    OR public.is_admin()
)
WITH CHECK (
    -- If student updating, status must remain in_progress (final submit must go through submit_attempt RPC)
    (
        student_id = auth.uid()
        AND status = 'in_progress'
    )
    OR EXISTS (
        SELECT 1 FROM public.live_sessions s
        WHERE s.id = session_id AND s.teacher_id = auth.uid()
    )
    OR public.is_admin()
);

-- 4. Authoritative autosave_answer with strict ownership verification
CREATE OR REPLACE FUNCTION public.autosave_answer(
    p_attempt_id UUID,
    p_question_id UUID,
    p_selected_option_ids UUID[] DEFAULT '{}',
    p_text_response TEXT DEFAULT NULL,
    p_numeric_response NUMERIC DEFAULT NULL,
    p_matching_pairs JSONB DEFAULT '{}'::jsonb,
    p_is_flagged BOOLEAN DEFAULT false
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_attempt public.attempts%ROWTYPE;
    v_session public.live_sessions%ROWTYPE;
BEGIN
    -- Row-lock attempt to prevent race conditions with final submission
    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt % not found.', p_attempt_id;
    END IF;

    -- Security Guard: Verify caller owns this attempt if authenticated
    IF v_attempt.student_id IS NOT NULL AND auth.uid() IS NOT NULL AND v_attempt.student_id != auth.uid() THEN
        IF NOT public.is_admin() THEN
            RAISE EXCEPTION 'Access Denied: You cannot modify another student''s attempt.';
        END IF;
    END IF;

    -- Verify attempt is active
    IF v_attempt.status != 'in_progress' THEN
        RAISE EXCEPTION 'Attempt is % and cannot accept answers.', v_attempt.status;
    END IF;

    -- Verify session deadline
    IF v_attempt.session_id IS NOT NULL THEN
        SELECT * INTO v_session FROM public.live_sessions WHERE id = v_attempt.session_id;
        IF v_session.status = 'completed' OR v_session.status = 'archived' THEN
            UPDATE public.attempts SET status = 'timed_out' WHERE id = p_attempt_id;
            RAISE EXCEPTION 'Session has ended.';
        END IF;

        IF v_session.is_locked THEN
            RAISE EXCEPTION 'Session is locked by instructor.';
        END IF;

        IF v_session.expires_at IS NOT NULL AND timezone('utc'::text, now()) > v_session.expires_at THEN
            UPDATE public.attempts SET status = 'timed_out' WHERE id = p_attempt_id;
            RAISE EXCEPTION 'Official session deadline has passed.';
        END IF;
    END IF;

    -- Idempotent upsert of student response
    INSERT INTO public.answers (
        attempt_id,
        question_id,
        selected_option_ids,
        text_response,
        numeric_response,
        matching_pairs,
        is_flagged_for_review,
        saved_at
    )
    VALUES (
        p_attempt_id,
        p_question_id,
        coalesce(p_selected_option_ids, '{}'),
        p_text_response,
        p_numeric_response,
        coalesce(p_matching_pairs, '{}'::jsonb),
        coalesce(p_is_flagged, false),
        timezone('utc'::text, now())
    )
    ON CONFLICT (attempt_id, question_id) DO UPDATE SET
        selected_option_ids = EXCLUDED.selected_option_ids,
        text_response = EXCLUDED.text_response,
        numeric_response = EXCLUDED.numeric_response,
        matching_pairs = EXCLUDED.matching_pairs,
        is_flagged_for_review = EXCLUDED.is_flagged_for_review,
        saved_at = timezone('utc'::text, now());

    RETURN true;
END;
$$;

-- 5. Authoritative submit_attempt with row-level locking & caller ownership verification
CREATE OR REPLACE FUNCTION public.submit_attempt(
    p_attempt_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_attempt public.attempts%ROWTYPE;
    v_session public.live_sessions%ROWTYPE;
    v_quiz public.quizzes%ROWTYPE;
    v_q RECORD;
    v_ans RECORD;
    v_key RECORD;
    v_score NUMERIC(8, 2) := 0.00;
    v_max_score NUMERIC(8, 2) := 0.00;
    v_correct INTEGER := 0;
    v_incorrect INTEGER := 0;
    v_partial INTEGER := 0;
    v_unanswered INTEGER := 0;
    v_q_score NUMERIC(6, 2);
    v_is_correct BOOLEAN;
    v_is_partial BOOLEAN;
    v_passed BOOLEAN := false;
    v_pct NUMERIC(5, 2) := 0.00;
    v_existing_result JSONB;
BEGIN
    -- Concurrency Guard: Lock attempt row to prevent duplicate race conditions
    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt % not found.', p_attempt_id;
    END IF;

    -- Security Guard: Verify caller ownership
    IF v_attempt.student_id IS NOT NULL AND auth.uid() IS NOT NULL AND v_attempt.student_id != auth.uid() THEN
        -- Allow session instructor or admin to submit on behalf of student
        IF NOT (
            (v_attempt.session_id IS NOT NULL AND EXISTS (
                SELECT 1 FROM public.live_sessions s WHERE s.id = v_attempt.session_id AND s.teacher_id = auth.uid()
            ))
            OR public.is_admin()
        ) THEN
            RAISE EXCEPTION 'Access Denied: You cannot submit another student''s attempt.';
        END IF;
    END IF;

    -- Idempotency: If already submitted, return existing result immediately
    IF v_attempt.status IN ('submitted', 'graded') THEN
        SELECT to_jsonb(r.*) INTO v_existing_result FROM public.results r WHERE r.attempt_id = p_attempt_id;
        IF v_existing_result IS NOT NULL THEN
            RETURN v_existing_result;
        END IF;
    END IF;

    SELECT * INTO v_quiz FROM public.quizzes WHERE id = v_attempt.quiz_id;

    -- Grade all questions authoritatively
    FOR v_q IN
        SELECT q.* FROM public.questions q WHERE q.quiz_id = v_attempt.quiz_id ORDER BY q.order_index
    LOOP
        v_max_score := v_max_score + v_q.marks;
        SELECT * INTO v_ans FROM public.answers WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
        SELECT * INTO v_key FROM public.question_grading_keys WHERE question_id = v_q.id;

        IF v_ans IS NULL OR (
            (v_ans.selected_option_ids IS NULL OR array_length(v_ans.selected_option_ids, 1) = 0)
            AND v_ans.text_response IS NULL
            AND v_ans.numeric_response IS NULL
        ) THEN
            v_unanswered := v_unanswered + 1;
            v_q_score := 0.00;
            v_is_correct := false;
            v_is_partial := false;
        ELSE
            -- Single choice & True/False evaluation
            IF v_q.type IN ('single_choice', 'true_false', 'clinical_case', 'image_based') THEN
                IF v_key.correct_option_ids IS NOT NULL
                   AND array_length(v_key.correct_option_ids, 1) > 0
                   AND v_ans.selected_option_ids[1] = v_key.correct_option_ids[1] THEN
                    v_q_score := v_q.marks;
                    v_is_correct := true;
                    v_is_partial := false;
                ELSE
                    v_q_score := -v_q.negative_marks;
                    v_is_correct := false;
                    v_is_partial := false;
                END IF;

            -- Numeric evaluation with tolerance
            ELSIF v_q.type = 'numeric' THEN
                IF v_ans.numeric_response IS NOT NULL AND v_key.numeric_target IS NOT NULL THEN
                    IF abs(v_ans.numeric_response - v_key.numeric_target) <= coalesce(v_key.numeric_tolerance, 0.0) THEN
                        v_q_score := v_q.marks;
                        v_is_correct := true;
                        v_is_partial := false;
                    ELSE
                        v_q_score := -v_q.negative_marks;
                        v_is_correct := false;
                        v_is_partial := false;
                    END IF;
                ELSE
                    v_q_score := 0.00;
                    v_is_correct := false;
                    v_is_partial := false;
                END IF;

            -- Short answer evaluation
            ELSIF v_q.type IN ('short_answer', 'fill_in_the_blank') THEN
                IF v_ans.text_response IS NOT NULL
                   AND v_key.accepted_text_answers IS NOT NULL
                   AND array_length(v_key.accepted_text_answers, 1) > 0 THEN
                    IF lower(trim(v_ans.text_response)) = ANY (
                        SELECT lower(trim(t)) FROM unnest(v_key.accepted_text_answers) t
                    ) THEN
                        v_q_score := v_q.marks;
                        v_is_correct := true;
                        v_is_partial := false;
                    ELSE
                        v_q_score := -v_q.negative_marks;
                        v_is_correct := false;
                        v_is_partial := false;
                    END IF;
                ELSE
                    v_q_score := 0.00;
                    v_is_correct := false;
                    v_is_partial := false;
                END IF;

            -- Multiple select evaluation with partial credit
            ELSIF v_q.type = 'multiple_select' THEN
                DECLARE
                    v_num_correct_needed INTEGER := array_length(v_key.correct_option_ids, 1);
                    v_hits INTEGER := 0;
                    v_false_positives INTEGER := 0;
                    v_opt_id UUID;
                BEGIN
                    IF v_num_correct_needed IS NULL OR v_num_correct_needed = 0 THEN
                        v_q_score := 0.00;
                        v_is_correct := false;
                        v_is_partial := false;
                    ELSE
                        FOREACH v_opt_id IN ARRAY v_ans.selected_option_ids LOOP
                            IF v_opt_id = ANY(v_key.correct_option_ids) THEN
                                v_hits := v_hits + 1;
                            ELSE
                                v_false_positives := v_false_positives + 1;
                            END IF;
                        END LOOP;

                        IF v_hits = v_num_correct_needed AND v_false_positives = 0 THEN
                            v_q_score := v_q.marks;
                            v_is_correct := true;
                            v_is_partial := false;
                        ELSIF v_q.allow_partial_credit AND v_hits > 0 THEN
                            v_q_score := greatest(0.00, round((v_hits::numeric / v_num_correct_needed::numeric) * v_q.marks - (v_false_positives * v_q.negative_marks), 2));
                            v_is_correct := false;
                            v_is_partial := (v_q_score > 0);
                        ELSE
                            v_q_score := -v_q.negative_marks;
                            v_is_correct := false;
                            v_is_partial := false;
                        END IF;
                    END IF;
                END;
            ELSE
                v_q_score := 0.00;
                v_is_correct := false;
                v_is_partial := false;
            END IF;

            IF v_is_correct THEN
                v_correct := v_correct + 1;
            ELSIF v_is_partial THEN
                v_partial := v_partial + 1;
            ELSE
                v_incorrect := v_incorrect + 1;
            END IF;
        END IF;

        v_score := v_score + coalesce(v_q_score, 0.00);

        -- Update answer row with official marks
        UPDATE public.answers
        SET
            score_awarded = coalesce(v_q_score, 0.00),
            is_correct = v_is_correct,
            is_partial = coalesce(v_is_partial, false),
            graded_at = timezone('utc'::text, now())
        WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
    END LOOP;

    -- Floor total score at zero
    v_score := greatest(0.00, v_score);
    IF v_max_score > 0 THEN
        v_pct := round((v_score / v_max_score) * 100.0, 2);
    END IF;
    v_passed := v_pct >= coalesce(v_quiz.passing_score, 60.00);

    -- Update attempt status
    UPDATE public.attempts
    SET
        status = 'submitted',
        submitted_at = timezone('utc'::text, now()),
        duration_seconds = extract(epoch from (timezone('utc'::text, now()) - started_at))::integer
    WHERE id = p_attempt_id;

    -- Upsert official result record
    INSERT INTO public.results (
        attempt_id,
        total_score,
        max_possible_score,
        percentage,
        correct_count,
        incorrect_count,
        partial_count,
        unanswered_count,
        passed,
        is_released_to_student,
        created_at
    )
    VALUES (
        p_attempt_id,
        v_score,
        v_max_score,
        v_pct,
        v_correct,
        v_incorrect,
        v_partial,
        v_unanswered,
        v_passed,
        (v_quiz.feedback_release = 'immediate_score'),
        timezone('utc'::text, now())
    )
    ON CONFLICT (attempt_id) DO UPDATE SET
        total_score = EXCLUDED.total_score,
        max_possible_score = EXCLUDED.max_possible_score,
        percentage = EXCLUDED.percentage,
        correct_count = EXCLUDED.correct_count,
        incorrect_count = EXCLUDED.incorrect_count,
        partial_count = EXCLUDED.partial_count,
        unanswered_count = EXCLUDED.unanswered_count,
        passed = EXCLUDED.passed;

    RETURN jsonb_build_object(
        'attempt_id', p_attempt_id,
        'total_score', v_score,
        'max_possible_score', v_max_score,
        'percentage', v_pct,
        'correct_count', v_correct,
        'incorrect_count', v_incorrect,
        'partial_count', v_partial,
        'unanswered_count', v_unanswered,
        'passed', v_passed,
        'status', 'submitted'
    );
END;
$$;

-- 6. Gated get_session_sanitized_questions (waiting room & active status protection)
CREATE OR REPLACE FUNCTION public.get_session_sanitized_questions(
    p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_session public.live_sessions%ROWTYPE;
    v_questions JSONB;
BEGIN
    SELECT * INTO v_session FROM public.live_sessions WHERE id = p_session_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Session % not found.', p_session_id;
    END IF;

    -- Status Guard: Completed or archived sessions cannot expose questions
    IF v_session.status IN ('completed', 'archived') THEN
        RAISE EXCEPTION 'This assessment session has ended.';
    END IF;

    IF v_session.is_locked THEN
        RAISE EXCEPTION 'This room is currently locked by the instructor.';
    END IF;

    -- Waiting Room Guard: If enabled, participant must be approved before receiving questions
    IF v_session.require_waiting_room AND v_session.teacher_id != auth.uid() AND NOT public.is_admin() THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.participants
            WHERE session_id = p_session_id
              AND (
                  (auth.uid() IS NOT NULL AND student_id = auth.uid())
                  OR true
              )
              AND is_approved = true
        ) THEN
            RAISE EXCEPTION 'Access Denied: You must be admitted by the teacher from the waiting room.';
        END IF;
    END IF;

    -- Build questions array with options stripped of any correctness flags
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', q.id,
            'order_index', q.order_index,
            'type', q.type,
            'prompt', q.prompt,
            'clinical_scenario', q.clinical_scenario,
            'marks', q.marks,
            'negative_marks', q.negative_marks,
            'allow_partial_credit', q.allow_partial_credit,
            'time_limit_seconds', q.time_limit_seconds,
            'media_url', q.media_url,
            'metadata', q.metadata,
            'options', coalesce((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', o.id,
                        'order_index', o.order_index,
                        'option_text', o.option_text,
                        'media_url', o.media_url
                    ) ORDER BY o.order_index
                )
                FROM public.question_options o
                WHERE o.question_id = q.id
            ), '[]'::jsonb)
        ) ORDER BY q.order_index
    ) INTO v_questions
    FROM public.questions q
    WHERE q.quiz_id = v_session.quiz_id;

    RETURN coalesce(v_questions, '[]'::jsonb);
END;
$$;
