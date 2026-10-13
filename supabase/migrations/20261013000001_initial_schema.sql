-- ==============================================================================
-- Migration: 20261013000001_initial_schema.sql
-- Description: Core Schema, RBAC, Profiles, Classes, Quizzes, Questions, and RLS
-- ==============================================================================

-- 1. Create Enumerated Types
DO $$ BEGIN
    CREATE TYPE public.user_role AS ENUM ('admin', 'teacher', 'student');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE public.question_type AS ENUM (
        'single_choice',
        'multiple_select',
        'true_false',
        'short_answer',
        'fill_in_the_blank',
        'numeric',
        'matching',
        'image_based',
        'clinical_case'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. Create User Profiles Table (Linked 1-to-1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    avatar_url TEXT,
    role public.user_role NOT NULL DEFAULT 'student',
    school_or_institution TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Security Helper Functions
CREATE OR REPLACE FUNCTION public.get_user_role(p_user_id UUID DEFAULT auth.uid())
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = p_user_id;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT coalesce(
        (SELECT role = 'admin' FROM public.profiles WHERE id = auth.uid()),
        false
    );
$$;

CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT coalesce(
        (SELECT role IN ('teacher', 'admin') FROM public.profiles WHERE id = auth.uid()),
        false
    );
$$;

-- 4. Trigger to Automatically Synchronize auth.users -> public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_role public.user_role := 'student';
    v_raw_role TEXT;
BEGIN
    -- Extract requested role from metadata
    v_raw_role := new.raw_user_meta_data->>'role';

    -- SECURITY GUARD: Users cannot self-assign 'admin' role
    IF v_raw_role = 'teacher' THEN
        v_role := 'teacher';
    ELSIF v_raw_role = 'admin' THEN
        -- Only allow if explicitly provisioned internally or first user, else default to student
        v_role := 'student';
    ELSE
        v_role := 'student';
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        avatar_url,
        role,
        school_or_institution,
        created_at,
        updated_at
    )
    VALUES (
        new.id,
        coalesce(new.email, ''),
        coalesce(new.raw_user_meta_data->>'full_name', 'QuizSphere User'),
        new.raw_user_meta_data->>'avatar_url',
        v_role,
        new.raw_user_meta_data->>'school_or_institution',
        now(),
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        updated_at = now();

    RETURN new;
END;
$$;

-- Drop trigger if exists and recreate
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Secure Method for Assigning Privileged Roles
CREATE OR REPLACE FUNCTION public.set_user_role(
    p_target_user_id UUID,
    p_new_role public.user_role
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Verify executing actor is an administrator
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can assign privileged roles.';
    END IF;

    UPDATE public.profiles
    SET role = p_new_role,
        updated_at = now()
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User profile with id % not found.', p_target_user_id;
    END IF;
END;
$$;

-- 6. Classes & Class Memberships
CREATE TABLE IF NOT EXISTS public.classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    section VARCHAR(100),
    join_code VARCHAR(10) UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.class_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    CONSTRAINT unique_student_class UNIQUE(class_id, student_id)
);

-- 7. Quizzes, Questions & Options
CREATE TABLE IF NOT EXISTS public.quizzes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    topic VARCHAR(100),
    difficulty VARCHAR(50) DEFAULT 'medium',
    is_published BOOLEAN NOT NULL DEFAULT false,
    time_limit_minutes INTEGER CHECK (time_limit_minutes IS NULL OR time_limit_minutes > 0),
    attempt_limit INTEGER DEFAULT 1 CHECK (attempt_limit > 0),
    passing_score NUMERIC(6, 2) DEFAULT 60.00 CHECK (passing_score >= 0),
    allow_previous_editing BOOLEAN NOT NULL DEFAULT true,
    feedback_release VARCHAR(50) NOT NULL DEFAULT 'immediate_score',
    settings JSONB NOT NULL DEFAULT '{
        "shuffle_questions": false,
        "shuffle_options": false,
        "allow_partial_credit": true,
        "enable_negative_marking": false
    }'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    type public.question_type NOT NULL,
    prompt TEXT NOT NULL,
    clinical_scenario TEXT,
    explanation TEXT,
    marks NUMERIC(6, 2) NOT NULL DEFAULT 1.00 CHECK (marks >= 0),
    negative_marks NUMERIC(6, 2) NOT NULL DEFAULT 0.00 CHECK (negative_marks >= 0),
    allow_partial_credit BOOLEAN NOT NULL DEFAULT false,
    time_limit_seconds INTEGER CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
    media_url TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_quiz_order UNIQUE(quiz_id, order_index)
);

CREATE TABLE IF NOT EXISTS public.question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    option_text TEXT NOT NULL,
    media_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_question_option_order UNIQUE(question_id, order_index)
);

-- Master confidential grading keys (segregated from student client PostgREST access)
CREATE TABLE IF NOT EXISTS public.question_grading_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL UNIQUE REFERENCES public.questions(id) ON DELETE CASCADE,
    correct_option_ids UUID[] DEFAULT '{}',
    accepted_text_answers TEXT[] DEFAULT '{}',
    numeric_target NUMERIC(12, 4),
    numeric_tolerance NUMERIC(12, 4) DEFAULT 0.0,
    matching_pairs JSONB DEFAULT '[]'::jsonb,
    grading_rubric TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 8. Relational Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_classes_teacher_id ON public.classes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_class_memberships_student_id ON public.class_memberships(student_id);
CREATE INDEX IF NOT EXISTS idx_class_memberships_class_id ON public.class_memberships(class_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_teacher_id ON public.quizzes(teacher_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_class_id ON public.quizzes(class_id);
CREATE INDEX IF NOT EXISTS idx_questions_quiz_id ON public.questions(quiz_id);
CREATE INDEX IF NOT EXISTS idx_question_options_question_id ON public.question_options(question_id);
CREATE INDEX IF NOT EXISTS idx_grading_keys_question_id ON public.question_grading_keys(question_id);

-- 9. Row Level Security (RLS) Enablement
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_grading_keys ENABLE ROW LEVEL SECURITY;

-- 10. Restrictive RLS Policies

-- PROFILES
DROP POLICY IF EXISTS "Users can view own profile or admins view all" ON public.profiles;
CREATE POLICY "Users can view own profile or admins view all"
ON public.profiles FOR SELECT
USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own non-role fields" ON public.profiles;
CREATE POLICY "Users can update own non-role fields"
ON public.profiles FOR UPDATE
USING (auth.uid() = id OR public.is_admin())
WITH CHECK (
    -- If not admin, the user cannot alter their role
    (auth.uid() = id AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()))
    OR public.is_admin()
);

-- CLASSES
DROP POLICY IF EXISTS "Teachers and enrolled students can view class" ON public.classes;
CREATE POLICY "Teachers and enrolled students can view class"
ON public.classes FOR SELECT
USING (
    teacher_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.class_memberships
        WHERE class_id = public.classes.id AND student_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Teachers can create classes" ON public.classes;
CREATE POLICY "Teachers can create classes"
ON public.classes FOR INSERT
WITH CHECK (
    (teacher_id = auth.uid() AND public.is_teacher())
    OR public.is_admin()
);

DROP POLICY IF EXISTS "Teachers can update own classes" ON public.classes;
CREATE POLICY "Teachers can update own classes"
ON public.classes FOR UPDATE
USING (teacher_id = auth.uid() OR public.is_admin())
WITH CHECK (teacher_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Teachers can delete own classes" ON public.classes;
CREATE POLICY "Teachers can delete own classes"
ON public.classes FOR DELETE
USING (teacher_id = auth.uid() OR public.is_admin());

-- CLASS MEMBERSHIPS
DROP POLICY IF EXISTS "Members can view membership" ON public.class_memberships;
CREATE POLICY "Members can view membership"
ON public.class_memberships FOR SELECT
USING (
    student_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.classes
        WHERE id = public.class_memberships.class_id AND teacher_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Students can enroll or teachers can add" ON public.class_memberships;
CREATE POLICY "Students can enroll or teachers can add"
ON public.class_memberships FOR INSERT
WITH CHECK (
    student_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.classes
        WHERE id = public.class_memberships.class_id AND teacher_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Students or teachers can unenroll" ON public.class_memberships;
CREATE POLICY "Students or teachers can unenroll"
ON public.class_memberships FOR DELETE
USING (
    student_id = auth.uid()
    OR public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.classes
        WHERE id = public.class_memberships.class_id AND teacher_id = auth.uid()
    )
);

-- QUIZZES
DROP POLICY IF EXISTS "Teachers view own quizzes, students view published in class" ON public.quizzes;
CREATE POLICY "Teachers view own quizzes, students view published in class"
ON public.quizzes FOR SELECT
USING (
    teacher_id = auth.uid()
    OR public.is_admin()
    OR (
        is_published = true
        AND class_id IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM public.class_memberships
            WHERE class_id = public.quizzes.class_id AND student_id = auth.uid()
        )
    )
);

DROP POLICY IF EXISTS "Teachers can create quizzes" ON public.quizzes;
CREATE POLICY "Teachers can create quizzes"
ON public.quizzes FOR INSERT
WITH CHECK (
    (teacher_id = auth.uid() AND public.is_teacher())
    OR public.is_admin()
);

DROP POLICY IF EXISTS "Teachers can update own quizzes" ON public.quizzes;
CREATE POLICY "Teachers can update own quizzes"
ON public.quizzes FOR UPDATE
USING (teacher_id = auth.uid() OR public.is_admin())
WITH CHECK (teacher_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Teachers can delete own quizzes" ON public.quizzes;
CREATE POLICY "Teachers can delete own quizzes"
ON public.quizzes FOR DELETE
USING (teacher_id = auth.uid() OR public.is_admin());

-- QUESTIONS
DROP POLICY IF EXISTS "Teachers and admins view quiz questions" ON public.questions;
CREATE POLICY "Teachers and admins view quiz questions"
ON public.questions FOR SELECT
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.quizzes
        WHERE id = public.questions.quiz_id AND teacher_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Teachers manage quiz questions" ON public.questions;
CREATE POLICY "Teachers manage quiz questions"
ON public.questions FOR ALL
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.quizzes
        WHERE id = public.questions.quiz_id AND teacher_id = auth.uid()
    )
);

-- QUESTION OPTIONS
DROP POLICY IF EXISTS "Teachers manage options" ON public.question_options;
CREATE POLICY "Teachers manage options"
ON public.question_options FOR ALL
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.questions q
        JOIN public.quizzes qz ON qz.id = q.quiz_id
        WHERE q.id = public.question_options.question_id AND qz.teacher_id = auth.uid()
    )
);

-- QUESTION GRADING KEYS (CONFIDENTIAL - TEACHER & ADMIN ONLY)
DROP POLICY IF EXISTS "Strict grading keys isolation" ON public.question_grading_keys;
CREATE POLICY "Strict grading keys isolation"
ON public.question_grading_keys FOR ALL
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.questions q
        JOIN public.quizzes qz ON qz.id = q.quiz_id
        WHERE q.id = public.question_grading_keys.question_id AND qz.teacher_id = auth.uid()
    )
);

-- 11. Schema Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.classes TO anon; -- For validating class join codes
