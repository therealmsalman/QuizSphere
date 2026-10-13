-- ==============================================================================
-- Migration: 20261014000006_fix_rls_recursion_helper_functions.sql
-- Target: Hosted Supabase Project (https://aequmgnmjtljnczelnei.supabase.co)
-- Description: Fix mutual RLS recursion between classes, class_memberships,
--              quizzes, and questions using SECURITY DEFINER helper functions.
-- Safety: Non-destructive. No tables dropped. No records deleted.
--         RLS remains fully active and restrictive.
-- ==============================================================================

-- 1. Helper Function: Check if user is teacher of a specific class
-- Using SECURITY DEFINER prevents mutual RLS recursion when evaluating class_memberships
CREATE OR REPLACE FUNCTION public.is_class_teacher(p_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.classes
        WHERE id = p_class_id AND teacher_id = auth.uid()
    );
$$;

-- 2. Helper Function: Check if user is enrolled in a specific class
-- Using SECURITY DEFINER prevents mutual RLS recursion when evaluating classes & quizzes
CREATE OR REPLACE FUNCTION public.is_class_member(p_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.class_memberships
        WHERE class_id = p_class_id AND student_id = auth.uid()
    );
$$;

-- Grant execution to authenticated and anonymous users
GRANT EXECUTE ON FUNCTION public.is_class_teacher(UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_class_member(UUID) TO authenticated, anon;

-- 3. Fix CLASSES SELECT Policy
DROP POLICY IF EXISTS "Teachers and enrolled students can view class" ON public.classes;
CREATE POLICY "Teachers and enrolled students can view class"
ON public.classes FOR SELECT
USING (
    teacher_id = auth.uid()
    OR public.is_admin()
    OR public.is_class_member(id)
);

-- 4. Fix CLASS MEMBERSHIPS Policies
DROP POLICY IF EXISTS "Members can view membership" ON public.class_memberships;
CREATE POLICY "Members can view membership"
ON public.class_memberships FOR SELECT
USING (
    student_id = auth.uid()
    OR public.is_admin()
    OR public.is_class_teacher(class_id)
);

DROP POLICY IF EXISTS "Students can enroll or teachers can add" ON public.class_memberships;
CREATE POLICY "Students can enroll or teachers can add"
ON public.class_memberships FOR INSERT
WITH CHECK (
    student_id = auth.uid()
    OR public.is_admin()
    OR public.is_class_teacher(class_id)
);

DROP POLICY IF EXISTS "Students or teachers can unenroll" ON public.class_memberships;
CREATE POLICY "Students or teachers can unenroll"
ON public.class_memberships FOR DELETE
USING (
    student_id = auth.uid()
    OR public.is_admin()
    OR public.is_class_teacher(class_id)
);

-- 5. Fix QUIZZES SELECT Policy
DROP POLICY IF EXISTS "Teachers view own quizzes, students view published in class" ON public.quizzes;
CREATE POLICY "Teachers view own quizzes, students view published in class"
ON public.quizzes FOR SELECT
USING (
    teacher_id = auth.uid()
    OR public.is_admin()
    OR (
        is_published = true
        AND (class_id IS NULL OR public.is_class_member(class_id))
    )
);

-- 6. Fix QUESTIONS SELECT Policy
DROP POLICY IF EXISTS "Teachers and admins view quiz questions" ON public.questions;
CREATE POLICY "Teachers and admins view quiz questions"
ON public.questions FOR SELECT
USING (
    public.is_admin()
    OR EXISTS (
        SELECT 1 FROM public.quizzes
        WHERE id = public.questions.quiz_id
          AND (
              teacher_id = auth.uid()
              OR (is_published = true AND (class_id IS NULL OR public.is_class_member(class_id)))
          )
    )
);
