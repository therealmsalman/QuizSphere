-- ==============================================================================
-- Migration: 20261013000002_question_banks_and_quiz_features.sql
-- Description: Question Banks, Bank Questions, Quiz Duplication, Archival & Availability
-- ==============================================================================

-- 1. Extend public.quizzes with Archival and Availability Windows
ALTER TABLE public.quizzes
    ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS available_from TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS available_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_quizzes_is_archived ON public.quizzes(is_archived);
CREATE INDEX IF NOT EXISTS idx_quizzes_published_archived ON public.quizzes(is_published, is_archived);

-- 2. Create Reusable Question Banks Table
CREATE TABLE IF NOT EXISTS public.question_banks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    subject VARCHAR(100),
    topic VARCHAR(100),
    difficulty VARCHAR(50) DEFAULT 'medium',
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_question_banks_teacher_id ON public.question_banks(teacher_id);
CREATE INDEX IF NOT EXISTS idx_question_banks_subject ON public.question_banks(subject);

-- 3. Create Bank Questions Table
CREATE TABLE IF NOT EXISTS public.bank_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bank_id UUID NOT NULL REFERENCES public.question_banks(id) ON DELETE CASCADE,
    type public.question_type NOT NULL,
    prompt TEXT NOT NULL,
    clinical_scenario TEXT,
    explanation TEXT,
    marks NUMERIC(6, 2) NOT NULL DEFAULT 1.00 CHECK (marks >= 0),
    negative_marks NUMERIC(6, 2) NOT NULL DEFAULT 0.00 CHECK (negative_marks >= 0),
    allow_partial_credit BOOLEAN NOT NULL DEFAULT false,
    media_url TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    options JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array of { id, text, is_correct, media_url }
    grading_key JSONB NOT NULL DEFAULT '{}'::jsonb, -- Confidential grading rubric and targets
    tags TEXT[] DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_bank_questions_bank_id ON public.bank_questions(bank_id);
CREATE INDEX IF NOT EXISTS idx_bank_questions_type ON public.bank_questions(type);

-- 4. Enable Row Level Security (RLS) on Question Banks
ALTER TABLE public.question_banks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_questions ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies for Question Banks
DROP POLICY IF EXISTS "Teachers and admins can view question banks" ON public.question_banks;
CREATE POLICY "Teachers and admins can view question banks"
ON public.question_banks FOR SELECT
USING (teacher_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Teachers and admins can create question banks" ON public.question_banks;
CREATE POLICY "Teachers and admins can create question banks"
ON public.question_banks FOR INSERT
WITH CHECK (
    (teacher_id = auth.uid() AND public.is_teacher())
    OR public.is_admin()
);

DROP POLICY IF EXISTS "Teachers and admins can update own question banks" ON public.question_banks;
CREATE POLICY "Teachers and admins can update own question banks"
ON public.question_banks FOR UPDATE
USING (teacher_id = auth.uid() OR public.is_admin())
WITH CHECK (teacher_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Teachers and admins can delete own question banks" ON public.question_banks;
CREATE POLICY "Teachers and admins can delete own question banks"
ON public.question_banks FOR DELETE
USING (teacher_id = auth.uid() OR public.is_admin());

-- 6. RLS Policies for Bank Questions
DROP POLICY IF EXISTS "Teachers view bank questions" ON public.bank_questions;
CREATE POLICY "Teachers view bank questions"
ON public.bank_questions FOR SELECT
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.question_banks qb
        WHERE qb.id = public.bank_questions.bank_id AND qb.teacher_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Teachers manage bank questions" ON public.bank_questions;
CREATE POLICY "Teachers manage bank questions"
ON public.bank_questions FOR ALL
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.question_banks qb
        WHERE qb.id = public.bank_questions.bank_id AND qb.teacher_id = auth.uid()
    )
);

-- 7. Transactional Stored Procedure: Duplicate Quiz
CREATE OR REPLACE FUNCTION public.duplicate_quiz(
    p_quiz_id UUID,
    p_new_title TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_source public.quizzes%ROWTYPE;
    v_new_quiz_id UUID;
    v_q RECORD;
    v_new_q_id UUID;
    v_opt RECORD;
    v_new_opt_id UUID;
    v_key RECORD;
    v_opt_mapping JSONB := '{}'::jsonb;
    v_new_correct_ids UUID[];
BEGIN
    -- 1. Verify access to source quiz
    SELECT * INTO v_source FROM public.quizzes WHERE id = p_quiz_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Source quiz % not found.', p_quiz_id;
    END IF;

    IF v_source.teacher_id != auth.uid() AND NOT public.is_admin() THEN
        RAISE EXCEPTION 'Unauthorized: You can only duplicate your own quizzes.';
    END IF;

    -- 2. Create duplicate quiz record
    INSERT INTO public.quizzes (
        teacher_id,
        class_id,
        title,
        description,
        topic,
        difficulty,
        is_published,
        is_archived,
        time_limit_minutes,
        attempt_limit,
        passing_score,
        allow_previous_editing,
        feedback_release,
        settings,
        available_from,
        available_until
    )
    VALUES (
        auth.uid(),
        v_source.class_id,
        coalesce(p_new_title, v_source.title || ' (Copy)'),
        v_source.description,
        v_source.topic,
        v_source.difficulty,
        false, -- Always unpublish copied quiz by default
        false,
        v_source.time_limit_minutes,
        v_source.attempt_limit,
        v_source.passing_score,
        v_source.allow_previous_editing,
        v_source.feedback_release,
        v_source.settings,
        v_source.available_from,
        v_source.available_until
    )
    RETURNING id INTO v_new_quiz_id;

    -- 3. Duplicate questions and their confidential options & grading keys
    FOR v_q IN
        SELECT * FROM public.questions WHERE quiz_id = p_quiz_id ORDER BY order_index
    LOOP
        INSERT INTO public.questions (
            quiz_id,
            order_index,
            type,
            prompt,
            clinical_scenario,
            explanation,
            marks,
            negative_marks,
            allow_partial_credit,
            time_limit_seconds,
            media_url,
            metadata
        )
        VALUES (
            v_new_quiz_id,
            v_q.order_index,
            v_q.type,
            v_q.prompt,
            v_q.clinical_scenario,
            v_q.explanation,
            v_q.marks,
            v_q.negative_marks,
            v_q.allow_partial_credit,
            v_q.time_limit_seconds,
            v_q.media_url,
            v_q.metadata
        )
        RETURNING id INTO v_new_q_id;

        -- Reset option ID mapping for this question
        v_opt_mapping := '{}'::jsonb;

        -- Copy options
        FOR v_opt IN
            SELECT * FROM public.question_options WHERE question_id = v_q.id ORDER BY order_index
        LOOP
            INSERT INTO public.question_options (
                question_id,
                order_index,
                option_text,
                media_url
            )
            VALUES (
                v_new_q_id,
                v_opt.order_index,
                v_opt.option_text,
                v_opt.media_url
            )
            RETURNING id INTO v_new_opt_id;

            v_opt_mapping := v_opt_mapping || jsonb_build_object(v_opt.id::text, v_new_opt_id::text);
        END LOOP;

        -- Copy confidential grading key with mapped option IDs
        SELECT * INTO v_key FROM public.question_grading_keys WHERE question_id = v_q.id;
        IF FOUND THEN
            -- Remap correct_option_ids to new option IDs
            v_new_correct_ids := ARRAY[]::UUID[];
            IF v_key.correct_option_ids IS NOT NULL THEN
                FOR i IN 1..array_length(v_key.correct_option_ids, 1) LOOP
                    v_new_correct_ids := array_append(
                        v_new_correct_ids,
                        (v_opt_mapping->>(v_key.correct_option_ids[i]::text))::UUID
                    );
                END LOOP;
            END IF;

            INSERT INTO public.question_grading_keys (
                question_id,
                correct_option_ids,
                accepted_text_answers,
                numeric_target,
                numeric_tolerance,
                matching_pairs,
                grading_rubric
            )
            VALUES (
                v_new_q_id,
                v_new_correct_ids,
                v_key.accepted_text_answers,
                v_key.numeric_target,
                v_key.numeric_tolerance,
                v_key.matching_pairs,
                v_key.grading_rubric
            );
        END IF;
    END LOOP;

    RETURN v_new_quiz_id;
END;
$$;

-- 8. Grants
GRANT ALL ON TABLE public.question_banks TO authenticated;
GRANT ALL ON TABLE public.bank_questions TO authenticated;
GRANT EXECUTE ON FUNCTION public.duplicate_quiz TO authenticated;
