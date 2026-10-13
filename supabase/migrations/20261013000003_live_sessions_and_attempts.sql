-- ==============================================================================
-- Migration: 20261013000003_live_sessions_and_attempts.sql
-- Description: Live Assessment Sessions, Waiting Rooms, Participants, Attempts,
--              Authoritative Autosave, Deadline Enforcement, and Idempotent Submission
-- ==============================================================================

-- 1. Create Enums if they do not already exist
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'session_mode') THEN
        CREATE TYPE public.session_mode AS ENUM ('teacher_paced', 'student_paced', 'practice');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'session_status') THEN
        CREATE TYPE public.session_status AS ENUM ('waiting', 'active', 'paused', 'completed', 'archived');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attempt_status') THEN
        CREATE TYPE public.attempt_status AS ENUM ('in_progress', 'submitted', 'graded', 'timed_out', 'abandoned');
    END IF;
END $$;

-- 2. Create Live Sessions Table
CREATE TABLE IF NOT EXISTS public.live_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_code VARCHAR(10) NOT NULL UNIQUE,
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE RESTRICT,
    class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
    mode public.session_mode NOT NULL DEFAULT 'student_paced',
    status public.session_status NOT NULL DEFAULT 'waiting',
    current_question_index INTEGER NOT NULL DEFAULT 0,
    allow_guest_join BOOLEAN NOT NULL DEFAULT true,
    require_waiting_room BOOLEAN NOT NULL DEFAULT false,
    is_locked BOOLEAN NOT NULL DEFAULT false,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_live_sessions_room_code ON public.live_sessions(room_code);
CREATE INDEX IF NOT EXISTS idx_live_sessions_teacher_id ON public.live_sessions(teacher_id);
CREATE INDEX IF NOT EXISTS idx_live_sessions_status ON public.live_sessions(status);

-- 3. Create Participants Table
CREATE TABLE IF NOT EXISTS public.participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.live_sessions(id) ON DELETE CASCADE,
    student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    student_name VARCHAR(150) NOT NULL,
    is_approved BOOLEAN NOT NULL DEFAULT true,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_ping_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_session_student_name UNIQUE (session_id, student_name)
);

CREATE INDEX IF NOT EXISTS idx_participants_session_id ON public.participants(session_id);
CREATE INDEX IF NOT EXISTS idx_participants_student_id ON public.participants(student_id);

-- 4. Create Examination Attempts Table
CREATE TABLE IF NOT EXISTS public.attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.live_sessions(id) ON DELETE CASCADE,
    quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE RESTRICT,
    participant_id UUID REFERENCES public.participants(id) ON DELETE CASCADE,
    student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    status public.attempt_status NOT NULL DEFAULT 'in_progress',
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    submitted_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_participant_session_attempt UNIQUE (session_id, participant_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_attempts_session_id ON public.attempts(session_id);
CREATE INDEX IF NOT EXISTS idx_attempts_participant_id ON public.attempts(participant_id);
CREATE INDEX IF NOT EXISTS idx_attempts_status ON public.attempts(status);

-- 5. Create Answers Table
CREATE TABLE IF NOT EXISTS public.answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    selected_option_ids UUID[] DEFAULT '{}',
    text_response TEXT,
    numeric_response NUMERIC(12, 4),
    matching_pairs JSONB DEFAULT '{}'::jsonb,
    is_flagged_for_review BOOLEAN NOT NULL DEFAULT false,
    is_correct BOOLEAN,
    is_partial BOOLEAN DEFAULT false,
    score_awarded NUMERIC(6, 2) DEFAULT 0.00,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    graded_at TIMESTAMPTZ,
    CONSTRAINT unique_attempt_question UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_answers_attempt_id ON public.answers(attempt_id);
CREATE INDEX IF NOT EXISTS idx_answers_question_id ON public.answers(question_id);

-- 6. Create Results Table
CREATE TABLE IF NOT EXISTS public.results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
    total_score NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    max_possible_score NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    correct_count INTEGER NOT NULL DEFAULT 0,
    incorrect_count INTEGER NOT NULL DEFAULT 0,
    partial_count INTEGER NOT NULL DEFAULT 0,
    unanswered_count INTEGER NOT NULL DEFAULT 0,
    passed BOOLEAN NOT NULL DEFAULT false,
    is_released_to_student BOOLEAN NOT NULL DEFAULT false,
    released_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_results_attempt_id ON public.results(attempt_id);

-- 7. Enable Row Level Security (RLS)
ALTER TABLE public.live_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;

-- 8. Restrictive RLS Policies

-- 8.1 Live Sessions Policies
DROP POLICY IF EXISTS "Anyone can view session by code" ON public.live_sessions;
CREATE POLICY "Anyone can view session by code"
ON public.live_sessions FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Teachers manage their live sessions" ON public.live_sessions;
CREATE POLICY "Teachers manage their live sessions"
ON public.live_sessions FOR ALL
USING (teacher_id = auth.uid() OR public.is_admin());

-- 8.2 Participants Policies
DROP POLICY IF EXISTS "Participants viewable by session teacher and self" ON public.participants;
CREATE POLICY "Participants viewable by session teacher and self"
ON public.participants FOR SELECT
USING (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.live_sessions s WHERE s.id = session_id AND s.teacher_id = auth.uid())
    OR public.is_admin()
);

DROP POLICY IF EXISTS "Participants can join" ON public.participants;
CREATE POLICY "Participants can join"
ON public.participants FOR INSERT
WITH CHECK (true);

DROP POLICY IF EXISTS "Teachers can update participant approval" ON public.participants;
CREATE POLICY "Teachers can update participant approval"
ON public.participants FOR UPDATE
USING (
    EXISTS (SELECT 1 FROM public.live_sessions s WHERE s.id = session_id AND s.teacher_id = auth.uid())
    OR public.is_admin()
);

-- 8.3 Attempts Policies
DROP POLICY IF EXISTS "Attempts viewable by owner and teacher" ON public.attempts;
CREATE POLICY "Attempts viewable by owner and teacher"
ON public.attempts FOR SELECT
USING (
    student_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.live_sessions s
        WHERE s.id = session_id AND (s.teacher_id = auth.uid() OR public.is_admin())
    )
);

DROP POLICY IF EXISTS "Students create attempts" ON public.attempts;
CREATE POLICY "Students create attempts"
ON public.attempts FOR INSERT
WITH CHECK (
    student_id = auth.uid()
    OR student_id IS NULL -- Guest attempts
);

DROP POLICY IF EXISTS "Students update own attempts" ON public.attempts;
CREATE POLICY "Students update own attempts"
ON public.attempts FOR UPDATE
USING (
    student_id = auth.uid()
    OR EXISTS (
        SELECT 1 FROM public.live_sessions s
        WHERE s.id = session_id AND s.teacher_id = auth.uid()
    )
);

-- 8.4 Answers Policies (Students only see own answers; grading key NEVER exposed)
DROP POLICY IF EXISTS "Answers viewable by attempt owner and teacher" ON public.answers;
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

DROP POLICY IF EXISTS "Answers saveable by attempt owner" ON public.answers;
CREATE POLICY "Answers saveable by attempt owner"
ON public.answers FOR ALL
USING (
    EXISTS (
        SELECT 1 FROM public.attempts a
        WHERE a.id = attempt_id AND (
            a.student_id = auth.uid()
            OR a.student_id IS NULL -- Guest student
            OR EXISTS (SELECT 1 FROM public.live_sessions s WHERE s.id = a.session_id AND s.teacher_id = auth.uid())
        )
    )
);

-- 8.5 Results Policies
DROP POLICY IF EXISTS "Results viewable when released" ON public.results;
CREATE POLICY "Results viewable when released"
ON public.results FOR SELECT
USING (
    (
        is_released_to_student = true
        AND EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_id AND a.student_id = auth.uid())
    )
    OR EXISTS (
        SELECT 1 FROM public.attempts a
        JOIN public.live_sessions s ON s.id = a.session_id
        WHERE a.id = attempt_id AND (s.teacher_id = auth.uid() OR public.is_admin())
    )
);

-- ==============================================================================
-- 9. Authoritative Stored Procedures (Idempotent, Transactional & Secure)
-- ==============================================================================

-- 9.1 Helper: Generate Unique Room Code
CREATE OR REPLACE FUNCTION public.generate_room_code()
RETURNS VARCHAR(10)
LANGUAGE plpgsql
AS $$
DECLARE
    chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- Omitted ambiguous 0/O, 1/I
    result VARCHAR(10) := '';
    i INTEGER;
    collision BOOLEAN := true;
BEGIN
    WHILE collision LOOP
        result := '';
        FOR i IN 1..6 LOOP
            result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
        END LOOP;
        SELECT EXISTS(SELECT 1 FROM public.live_sessions WHERE room_code = result AND status != 'completed') INTO collision;
    END LOOP;
    RETURN result;
END;
$$;

-- 9.2 Create Live Session
CREATE OR REPLACE FUNCTION public.create_live_session(
    p_quiz_id UUID,
    p_mode public.session_mode DEFAULT 'student_paced',
    p_class_id UUID DEFAULT NULL,
    p_duration_minutes INTEGER DEFAULT NULL,
    p_require_waiting_room BOOLEAN DEFAULT false,
    p_allow_guest_join BOOLEAN DEFAULT true,
    p_room_code VARCHAR DEFAULT NULL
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

    -- Verify quiz exists and teacher owns it
    IF NOT EXISTS (SELECT 1 FROM public.quizzes WHERE id = p_quiz_id AND (teacher_id = v_teacher_id OR public.is_admin())) THEN
        RAISE EXCEPTION 'Quiz not found or unauthorized.';
    END IF;

    -- Room Code
    IF p_room_code IS NOT NULL AND length(trim(p_room_code)) >= 4 THEN
        v_code := upper(trim(p_room_code));
        IF EXISTS (SELECT 1 FROM public.live_sessions WHERE room_code = v_code AND status != 'completed') THEN
            RAISE EXCEPTION 'Room code % is already active. Choose another or auto-generate.', v_code;
        END IF;
    ELSE
        v_code := public.generate_room_code();
    END IF;

    IF p_duration_minutes IS NOT NULL AND p_duration_minutes > 0 THEN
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
        expires_at
    )
    VALUES (
        v_code,
        v_teacher_id,
        p_quiz_id,
        p_class_id,
        p_mode,
        'waiting',
        p_require_waiting_room,
        p_allow_guest_join,
        v_expires_at
    )
    RETURNING id INTO v_session_id;

    RETURN jsonb_build_object(
        'session_id', v_session_id,
        'room_code', v_code,
        'mode', p_mode,
        'status', 'waiting'
    );
END;
$$;

-- 9.3 Join Session RPC (Safe Reconnection & Idempotent Participant Registry)
CREATE OR REPLACE FUNCTION public.join_live_session(
    p_room_code VARCHAR,
    p_student_name VARCHAR
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_session public.live_sessions%ROWTYPE;
    v_code VARCHAR(10);
    v_participant_id UUID;
    v_is_approved BOOLEAN;
    v_attempt_id UUID;
    v_clean_name VARCHAR(150);
BEGIN
    v_code := upper(trim(p_room_code));
    v_clean_name := trim(p_student_name);

    IF length(v_clean_name) = 0 THEN
        RAISE EXCEPTION 'Student name is required.';
    END IF;

    -- 1. Validate session
    SELECT * INTO v_session FROM public.live_sessions WHERE room_code = v_code;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Room code % does not exist.', v_code;
    END IF;

    IF v_session.status = 'completed' OR v_session.status = 'archived' THEN
        RAISE EXCEPTION 'This assessment session has already ended.';
    END IF;

    IF v_session.is_locked THEN
        RAISE EXCEPTION 'This room is currently locked by the instructor.';
    END IF;

    IF v_session.expires_at IS NOT NULL AND timezone('utc'::text, now()) > v_session.expires_at THEN
        RAISE EXCEPTION 'Assessment deadline has expired.';
    END IF;

    -- 2. Determine approval (if waiting room required, initially false unless already approved)
    v_is_approved := NOT v_session.require_waiting_room;

    -- 3. Register or Recover Participant
    SELECT id, is_approved INTO v_participant_id, v_is_approved
    FROM public.participants
    WHERE session_id = v_session.id AND (
        (auth.uid() IS NOT NULL AND student_id = auth.uid())
        OR student_name = v_clean_name
    );

    IF v_participant_id IS NULL THEN
        INSERT INTO public.participants (
            session_id,
            student_id,
            student_name,
            is_approved,
            last_ping_at
        )
        VALUES (
            v_session.id,
            auth.uid(),
            v_clean_name,
            v_is_approved,
            timezone('utc'::text, now())
        )
        RETURNING id INTO v_participant_id;
    ELSE
        -- Update last ping on reconnection
        UPDATE public.participants
        SET last_ping_at = timezone('utc'::text, now())
        WHERE id = v_participant_id;
    END IF;

    -- 4. Get or Create Attempt
    SELECT id INTO v_attempt_id
    FROM public.attempts
    WHERE session_id = v_session.id AND participant_id = v_participant_id AND status = 'in_progress';

    IF v_attempt_id IS NULL THEN
        INSERT INTO public.attempts (
            session_id,
            quiz_id,
            participant_id,
            student_id,
            status,
            started_at
        )
        VALUES (
            v_session.id,
            v_session.quiz_id,
            v_participant_id,
            auth.uid(),
            'in_progress',
            timezone('utc'::text, now())
        )
        RETURNING id INTO v_attempt_id;
    END IF;

    RETURN jsonb_build_object(
        'session_id', v_session.id,
        'room_code', v_session.room_code,
        'quiz_id', v_session.quiz_id,
        'mode', v_session.mode,
        'status', v_session.status,
        'current_question_index', v_session.current_question_index,
        'participant_id', v_participant_id,
        'student_name', v_clean_name,
        'is_approved', v_is_approved,
        'attempt_id', v_attempt_id,
        'expires_at', v_session.expires_at
    );
END;
$$;

-- 9.4 Sanitized Questions RPC (Zero Answer Key Leakage to Students)
CREATE OR REPLACE FUNCTION public.get_session_sanitized_questions(
    p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_quiz_id UUID;
    v_questions JSONB;
BEGIN
    SELECT quiz_id INTO v_quiz_id FROM public.live_sessions WHERE id = p_session_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Session % not found.', p_session_id;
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
    WHERE q.quiz_id = v_quiz_id;

    RETURN coalesce(v_questions, '[]'::jsonb);
END;
$$;

-- 9.5 Authoritative Autosave Answer RPC (Strict Deadline & Status Validation)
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
    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt % not found.', p_attempt_id;
    END IF;

    IF v_attempt.status != 'in_progress' THEN
        RAISE EXCEPTION 'Attempt is % and cannot accept answers.', v_attempt.status;
    END IF;

    -- Verify session deadline
    IF v_attempt.session_id IS NOT NULL THEN
        SELECT * INTO v_session FROM public.live_sessions WHERE id = v_attempt.session_id;
        IF v_session.status = 'completed' THEN
            UPDATE public.attempts SET status = 'timed_out' WHERE id = p_attempt_id;
            RAISE EXCEPTION 'Session has ended.';
        END IF;

        IF v_session.expires_at IS NOT NULL AND timezone('utc'::text, now()) > v_session.expires_at THEN
            UPDATE public.attempts SET status = 'timed_out' WHERE id = p_attempt_id;
            RAISE EXCEPTION 'Official session deadline has passed.';
        END IF;
    END IF;

    -- Idempotent upsert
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

-- 9.6 Idempotent Final Submission & Authoritative Server Grading RPC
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
    v_result_id UUID;
    v_existing_result JSONB;
BEGIN
    SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Attempt % not found.', p_attempt_id;
    END IF;

    -- Idempotency: If already submitted, return the existing result directly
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
                    v_correct := v_correct + 1;
                ELSE
                    v_q_score := -v_q.negative_marks;
                    v_is_correct := false;
                    v_is_partial := false;
                    v_incorrect := v_incorrect + 1;
                END IF;
            -- Numeric evaluation
            ELSIF v_q.type = 'numeric' THEN
                IF v_key.numeric_target IS NOT NULL
                   AND abs(coalesce(v_ans.numeric_response, 0) - v_key.numeric_target) <= coalesce(v_key.numeric_tolerance, 0) + 1e-6 THEN
                    v_q_score := v_q.marks;
                    v_is_correct := true;
                    v_is_partial := false;
                    v_correct := v_correct + 1;
                ELSE
                    v_q_score := -v_q.negative_marks;
                    v_is_correct := false;
                    v_is_partial := false;
                    v_incorrect := v_incorrect + 1;
                END IF;
            -- Short answer evaluation
            ELSIF v_q.type IN ('short_answer', 'fill_in_the_blank') THEN
                IF v_ans.text_response IS NOT NULL
                   AND lower(trim(v_ans.text_response)) = ANY(
                       SELECT lower(trim(val)) FROM unnest(coalesce(v_key.accepted_text_answers, '{}')) val
                   ) THEN
                    v_q_score := v_q.marks;
                    v_is_correct := true;
                    v_is_partial := false;
                    v_correct := v_correct + 1;
                ELSE
                    v_q_score := -v_q.negative_marks;
                    v_is_correct := false;
                    v_is_partial := false;
                    v_incorrect := v_incorrect + 1;
                END IF;
            ELSE
                v_q_score := 0.00;
                v_is_correct := false;
                v_is_partial := false;
                v_incorrect := v_incorrect + 1;
            END IF;

            -- Update answer row with official mark
            UPDATE public.answers
            SET is_correct = v_is_correct,
                is_partial = v_is_partial,
                score_awarded = v_q_score,
                graded_at = timezone('utc'::text, now())
            WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
        END IF;

        v_score := v_score + v_q_score;
    END LOOP;

    -- Floor score at 0
    IF v_score < 0 THEN
        v_score := 0.00;
    END IF;

    IF v_max_score > 0 THEN
        v_pct := round((v_score / v_max_score) * 100, 2);
    END IF;

    v_passed := v_pct >= coalesce(v_quiz.passing_score, 60.0);

    -- Update attempt status
    UPDATE public.attempts
    SET status = 'submitted',
        submitted_at = timezone('utc'::text, now()),
        duration_seconds = extract(epoch from (timezone('utc'::text, now()) - v_attempt.started_at))::integer,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_attempt_id;

    -- Insert or update final result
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
        released_at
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
        CASE WHEN v_quiz.feedback_release = 'immediate_score' THEN timezone('utc'::text, now()) ELSE NULL END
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

-- 10. Grants
GRANT ALL ON TABLE public.live_sessions TO authenticated, anon;
GRANT ALL ON TABLE public.participants TO authenticated, anon;
GRANT ALL ON TABLE public.attempts TO authenticated, anon;
GRANT ALL ON TABLE public.answers TO authenticated, anon;
GRANT ALL ON TABLE public.results TO authenticated, anon;

GRANT EXECUTE ON FUNCTION public.generate_room_code TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_live_session TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_live_session TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.get_session_sanitized_questions TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.autosave_answer TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.submit_attempt TO authenticated, anon;
