-- ====================================================================================
-- Migration: 20261013000005_audit_records_storage_and_admin_governance.sql
-- Description: Stage 6 - Audit logs, administrative controls, platform settings,
--              secure role management, and Supabase Storage security policies.
-- ====================================================================================

-- 1. Extend Profiles Table with Account Status
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'is_suspended'
    ) THEN
        ALTER TABLE public.profiles ADD COLUMN is_suspended BOOLEAN NOT NULL DEFAULT false;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_profiles_is_suspended ON public.profiles(is_suspended);

-- 2. Create Audit Events Table (Immutable Security & Operations Trail)
CREATE TABLE IF NOT EXISTS public.audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_email VARCHAR(255),
    event_type VARCHAR(100) NOT NULL,
    entity_name VARCHAR(100) NOT NULL,
    entity_id VARCHAR(100),
    action VARCHAR(100) NOT NULL,
    payload JSONB DEFAULT '{}'::jsonb,
    ip_address VARCHAR(45),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Indexes for efficient audit log analysis & compliance reporting
CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON public.audit_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_event_type ON public.audit_events(event_type);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor_id ON public.audit_events(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON public.audit_events(entity_name, entity_id);

-- 3. Create Platform Settings Table
CREATE TABLE IF NOT EXISTS public.platform_settings (
    key VARCHAR(100) PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Seed Baseline Platform Settings
INSERT INTO public.platform_settings (key, value, description)
VALUES 
    ('maintenance_mode', 'false'::jsonb, 'Toggle platform-wide maintenance mode to restrict non-admin access'),
    ('allow_guest_join', 'true'::jsonb, 'Allow anonymous/guest students to join live rooms using PINs'),
    ('max_room_duration_hours', '4'::jsonb, 'Maximum permitted duration for live classroom assessment sessions'),
    ('storage_upload_max_mb', '5'::jsonb, 'Maximum file size in megabytes for teacher asset uploads'),
    ('require_email_verification', 'false'::jsonb, 'Enforce verified email before teacher role can author quizzes')
ON CONFLICT (key) DO NOTHING;

-- 4. Audit Logging Stored Procedure
CREATE OR REPLACE FUNCTION public.log_audit_event(
    p_event_type VARCHAR(100),
    p_entity_name VARCHAR(100),
    p_entity_id VARCHAR(100),
    p_action VARCHAR(100),
    p_payload JSONB DEFAULT '{}'::jsonb,
    p_actor_id UUID DEFAULT auth.uid()
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_actor_email VARCHAR(255) := NULL;
    v_audit_id UUID;
BEGIN
    -- Resolve actor email if actor ID exists
    IF p_actor_id IS NOT NULL THEN
        SELECT email INTO v_actor_email
        FROM public.profiles
        WHERE id = p_actor_id;
    END IF;

    INSERT INTO public.audit_events (
        actor_id,
        actor_email,
        event_type,
        entity_name,
        entity_id,
        action,
        payload,
        created_at
    )
    VALUES (
        p_actor_id,
        v_actor_email,
        p_event_type,
        p_entity_name,
        p_entity_id,
        p_action,
        p_payload,
        timezone('utc'::text, now())
    )
    RETURNING id INTO v_audit_id;

    RETURN v_audit_id;
END;
$$;

-- 5. Secure Admin Procedure: Assign User Role
CREATE OR REPLACE FUNCTION public.admin_set_user_role(
    p_target_user_id UUID,
    p_new_role public.user_role
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_role public.user_role;
    v_target_email VARCHAR(255);
BEGIN
    -- Strict security gate: only administrators can invoke
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can assign privileged roles.';
    END IF;

    -- Fetch existing user details
    SELECT role, email INTO v_old_role, v_target_email
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target user profile % not found.', p_target_user_id;
    END IF;

    -- Update role
    UPDATE public.profiles
    SET role = p_new_role,
        updated_at = now()
    WHERE id = p_target_user_id;

    -- Log immutable audit entry
    PERFORM public.log_audit_event(
        'SECURITY_ROLE_CHANGE',
        'profiles',
        p_target_user_id::text,
        'UPDATE_ROLE',
        jsonb_build_object(
            'old_role', v_old_role,
            'new_role', p_new_role,
            'target_email', v_target_email,
            'admin_id', auth.uid()
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_target_user_id,
        'new_role', p_new_role
    );
END;
$$;

-- 6. Secure Admin Procedure: Toggle User Suspension
CREATE OR REPLACE FUNCTION public.admin_set_user_status(
    p_target_user_id UUID,
    p_is_suspended BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_target_email VARCHAR(255);
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can modify user suspension status.';
    END IF;

    -- Prevent an admin from suspending themselves
    IF p_target_user_id = auth.uid() THEN
        RAISE EXCEPTION 'Safety Violation: Administrators cannot suspend their own account.';
    END IF;

    SELECT email INTO v_target_email
    FROM public.profiles
    WHERE id = p_target_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Target user profile % not found.', p_target_user_id;
    END IF;

    UPDATE public.profiles
    SET is_suspended = p_is_suspended,
        updated_at = now()
    WHERE id = p_target_user_id;

    -- Log audit entry
    PERFORM public.log_audit_event(
        'USER_STATUS_CHANGE',
        'profiles',
        p_target_user_id::text,
        CASE WHEN p_is_suspended THEN 'SUSPEND_USER' ELSE 'ACTIVATE_USER' END,
        jsonb_build_object(
            'target_email', v_target_email,
            'is_suspended', p_is_suspended,
            'admin_id', auth.uid()
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'user_id', p_target_user_id,
        'is_suspended', p_is_suspended
    );
END;
$$;

-- 7. Secure Admin Procedure: Emergency Terminate Live Session
CREATE OR REPLACE FUNCTION public.admin_terminate_session(
    p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_room_code VARCHAR(10);
    v_teacher_id UUID;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can execute emergency room termination.';
    END IF;

    SELECT room_code, teacher_id INTO v_room_code, v_teacher_id
    FROM public.live_sessions
    WHERE id = p_session_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Live session % not found.', p_session_id;
    END IF;

    -- Atomically lock and complete session
    UPDATE public.live_sessions
    SET status = 'completed',
        is_locked = true,
        ended_at = now()
    WHERE id = p_session_id;

    -- Log audit entry
    PERFORM public.log_audit_event(
        'EMERGENCY_ROOM_KILL',
        'live_sessions',
        p_session_id::text,
        'TERMINATE_SESSION',
        jsonb_build_object(
            'room_code', v_room_code,
            'teacher_id', v_teacher_id,
            'terminated_by', auth.uid()
        )
    );

    RETURN jsonb_build_object(
        'success', true,
        'session_id', p_session_id,
        'room_code', v_room_code,
        'status', 'completed'
    );
END;
$$;

-- 8. Secure Admin Procedure: Update Platform Setting
CREATE OR REPLACE FUNCTION public.admin_update_platform_setting(
    p_key VARCHAR(100),
    p_value JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can update platform settings.';
    END IF;

    INSERT INTO public.platform_settings (key, value, updated_by, updated_at)
    VALUES (p_key, p_value, auth.uid(), now())
    ON CONFLICT (key) DO UPDATE SET
        value = EXCLUDED.value,
        updated_by = auth.uid(),
        updated_at = now();

    -- Log audit entry
    PERFORM public.log_audit_event(
        'PLATFORM_SETTING_CHANGE',
        'platform_settings',
        p_key,
        'UPDATE_SETTING',
        jsonb_build_object(
            'key', p_key,
            'value', p_value,
            'admin_id', auth.uid()
        )
    );

    RETURN jsonb_build_object('success', true, 'key', p_key, 'value', p_value);
END;
$$;

-- 9. Secure Admin Procedure: Get Platform Telemetry & Metrics
CREATE OR REPLACE FUNCTION public.admin_get_platform_metrics()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_total_users INTEGER;
    v_total_teachers INTEGER;
    v_total_students INTEGER;
    v_total_admins INTEGER;
    v_active_rooms INTEGER;
    v_total_quizzes INTEGER;
    v_total_attempts INTEGER;
    v_total_audits INTEGER;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can retrieve platform telemetry.';
    END IF;

    SELECT count(*) INTO v_total_users FROM public.profiles;
    SELECT count(*) INTO v_total_teachers FROM public.profiles WHERE role = 'teacher';
    SELECT count(*) INTO v_total_students FROM public.profiles WHERE role = 'student';
    SELECT count(*) INTO v_total_admins FROM public.profiles WHERE role = 'admin';
    SELECT count(*) INTO v_active_rooms FROM public.live_sessions WHERE status IN ('waiting', 'active');
    SELECT count(*) INTO v_total_quizzes FROM public.quizzes;
    SELECT count(*) INTO v_total_attempts FROM public.attempts WHERE status = 'submitted';
    SELECT count(*) INTO v_total_audits FROM public.audit_events;

    RETURN jsonb_build_object(
        'total_users', v_total_users,
        'total_teachers', v_total_teachers,
        'total_students', v_total_students,
        'total_admins', v_total_admins,
        'active_live_rooms', v_active_rooms,
        'total_quizzes', v_total_quizzes,
        'total_completed_attempts', v_total_attempts,
        'total_audit_events', v_total_audits
    );
END;
$$;

-- 10. Secure Admin Procedure: Query Audit Events
CREATE OR REPLACE FUNCTION public.get_audit_events(
    p_limit INTEGER DEFAULT 50,
    p_offset INTEGER DEFAULT 0,
    p_event_type TEXT DEFAULT NULL,
    p_search TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_events JSONB;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can view audit logs.';
    END IF;

    SELECT coalesce(jsonb_agg(
        jsonb_build_object(
            'id', ae.id,
            'actor_id', ae.actor_id,
            'actor_email', ae.actor_email,
            'event_type', ae.event_type,
            'entity_name', ae.entity_name,
            'entity_id', ae.entity_id,
            'action', ae.action,
            'payload', ae.payload,
            'created_at', ae.created_at
        ) ORDER BY ae.created_at DESC
    ), '[]'::jsonb)
    INTO v_events
    FROM (
        SELECT *
        FROM public.audit_events
        WHERE (p_event_type IS NULL OR p_event_type = '' OR event_type = p_event_type)
          AND (
            p_search IS NULL OR p_search = '' OR 
            actor_email ILIKE '%' || p_search || '%' OR
            action ILIKE '%' || p_search || '%' OR
            entity_name ILIKE '%' || p_search || '%'
          )
        ORDER BY created_at DESC
        LIMIT p_limit OFFSET p_offset
    ) ae;

    RETURN v_events;
END;
$$;

-- 11. Row Level Security (RLS) Configuration

-- Enable RLS on new tables
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- AUDIT EVENTS: Admins can SELECT; direct INSERT/UPDATE/DELETE blocked
DROP POLICY IF EXISTS "Admins can view audit events" ON public.audit_events;
CREATE POLICY "Admins can view audit events"
ON public.audit_events FOR SELECT
USING (public.is_admin());

-- PLATFORM SETTINGS: Anyone can read settings; only Admins can mutate
DROP POLICY IF EXISTS "Anyone can view platform settings" ON public.platform_settings;
CREATE POLICY "Anyone can view platform settings"
ON public.platform_settings FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Admins can update platform settings" ON public.platform_settings;
CREATE POLICY "Admins can update platform settings"
ON public.platform_settings FOR ALL
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 12. Supabase Storage Setup & Security Policies for 'quiz-assets'
DO $$
BEGIN
    -- Check if storage schema exists (standard in Supabase environments)
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'storage') THEN
        -- Create 'quiz-assets' bucket if not already configured
        INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
        VALUES (
            'quiz-assets',
            'quiz-assets',
            true, -- Public read for diagnostic diagrams and question illustrations
            5242880, -- 5 MB upload limit
            ARRAY['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml']
        )
        ON CONFLICT (id) DO UPDATE SET
            public = true,
            file_size_limit = 5242880,
            allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'];

        -- Enable RLS on storage.objects if not already enabled
        ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

        -- Policy: Anyone can view quiz-assets (read-only)
        DROP POLICY IF EXISTS "Quiz assets are publicly readable" ON storage.objects;
        CREATE POLICY "Quiz assets are publicly readable"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'quiz-assets');

        -- Policy: Only authenticated teachers and admins can upload quiz assets
        DROP POLICY IF EXISTS "Teachers and admins can upload quiz assets" ON storage.objects;
        CREATE POLICY "Teachers and admins can upload quiz assets"
        ON storage.objects FOR INSERT
        WITH CHECK (
            bucket_id = 'quiz-assets'
            AND (public.is_teacher() OR public.is_admin())
        );

        -- Policy: Object owners or admins can update / delete their uploaded assets
        DROP POLICY IF EXISTS "Asset owners and admins can update own assets" ON storage.objects;
        CREATE POLICY "Asset owners and admins can update own assets"
        ON storage.objects FOR UPDATE
        USING (
            bucket_id = 'quiz-assets'
            AND (
                auth.uid()::text = (storage.foldername(name))[1]
                OR public.is_admin()
            )
        );

        DROP POLICY IF EXISTS "Asset owners and admins can delete own assets" ON storage.objects;
        CREATE POLICY "Asset owners and admins can delete own assets"
        ON storage.objects FOR DELETE
        USING (
            bucket_id = 'quiz-assets'
            AND (
                auth.uid()::text = (storage.foldername(name))[1]
                OR public.is_admin()
            )
        );
    END IF;
END $$;
