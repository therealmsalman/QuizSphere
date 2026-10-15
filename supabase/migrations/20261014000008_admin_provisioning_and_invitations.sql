-- ==============================================================================
-- Migration: 20261014000008_admin_provisioning_and_invitations.sql
-- Target: Hosted Supabase Project (https://aequmgnmjtljnczelnei.supabase.co)
-- Description:
--   1. Add student_id_number to public.profiles.
--   2. Create public.admin_invitations table with strict RLS.
--   3. Implement is_first_admin_setup_available() RPC.
--   4. Implement setup_first_admin(p_setup_key) one-time privileged bootstrap RPC.
--   5. Implement create_admin_invitation(p_email, p_days) admin-only RPC.
--   6. Implement claim_admin_invitation(p_token) secure claim RPC.
--   7. Update handle_new_user() trigger to store student_id_number and prevent admin escalation.
-- Safety: Non-destructive. No tables dropped. No data erased. RLS enforced.
-- ==============================================================================

-- 1. Extend profiles with student_id_number
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'student_id_number'
    ) THEN
        ALTER TABLE public.profiles ADD COLUMN student_id_number TEXT;
    END IF;
END $$;

-- 2. Create Admin Invitations Table
CREATE TABLE IF NOT EXISTS public.admin_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token TEXT NOT NULL UNIQUE,
    invited_email TEXT NOT NULL,
    invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_claimed BOOLEAN NOT NULL DEFAULT false,
    claimed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    claimed_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_admin_invitations_token ON public.admin_invitations(token);
CREATE INDEX IF NOT EXISTS idx_admin_invitations_email ON public.admin_invitations(lower(invited_email));
CREATE INDEX IF NOT EXISTS idx_admin_invitations_is_claimed ON public.admin_invitations(is_claimed);

-- Enable RLS on admin_invitations
ALTER TABLE public.admin_invitations ENABLE ROW LEVEL SECURITY;

-- Only administrators can read invitation records directly
DROP POLICY IF EXISTS "Admins can view invitations" ON public.admin_invitations;
CREATE POLICY "Admins can view invitations"
ON public.admin_invitations FOR SELECT
USING (public.is_admin());

-- Only administrators can insert invitation records directly
DROP POLICY IF EXISTS "Admins can create invitations" ON public.admin_invitations;
CREATE POLICY "Admins can create invitations"
ON public.admin_invitations FOR INSERT
WITH CHECK (public.is_admin());

-- Only administrators can delete or revoke invitations
DROP POLICY IF EXISTS "Admins can delete invitations" ON public.admin_invitations;
CREATE POLICY "Admins can delete invitations"
ON public.admin_invitations FOR DELETE
USING (public.is_admin());

-- 3. Check if First Administrator Setup is Available
CREATE OR REPLACE FUNCTION public.is_first_admin_setup_available()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE role = 'admin'
    );
$$;

-- 4. Initial Platform Administrator Setup Key Setting
-- Set default initial setup key if no administrator exists yet
INSERT INTO public.platform_settings (key, value, description)
VALUES (
    'initial_admin_setup_key',
    '"QUIZSPHERE-ROOT-ADMIN-2026"'::jsonb,
    'One-time bootstrap key for the initial platform administrator. Automatically deleted upon use.'
)
ON CONFLICT (key) DO NOTHING;

-- 5. One-Time Secure Setup Procedure for First Administrator
CREATE OR REPLACE FUNCTION public.setup_first_admin(
    p_setup_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_admin_exists BOOLEAN;
    v_stored_key TEXT;
    v_caller_email TEXT;
BEGIN
    -- Verification 1: Caller must be authenticated
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to setup administrator account.';
    END IF;

    -- Verification 2: Check if any administrator exists on the platform
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') INTO v_admin_exists;
    IF v_admin_exists THEN
        RAISE EXCEPTION 'Access Denied: Platform administrator already provisioned. Initial setup is permanently locked.';
    END IF;

    -- Verification 3: Verify the supplied setup key against server-side secret in platform_settings
    SELECT (value #>> '{}') INTO v_stored_key
    FROM public.platform_settings
    WHERE key = 'initial_admin_setup_key';

    IF v_stored_key IS NULL OR v_stored_key = 'CONSUMED_PERMANENTLY' THEN
        RAISE EXCEPTION 'Initial administrator setup key has already been consumed or disabled.';
    END IF;

    IF p_setup_key IS NULL OR trim(p_setup_key) != v_stored_key THEN
        RAISE EXCEPTION 'Invalid administrator setup key provided.';
    END IF;

    -- Elevate the authenticated user to administrator
    UPDATE public.profiles
    SET role = 'admin',
        updated_at = now()
    WHERE id = v_caller_id
    RETURNING email INTO v_caller_email;

    -- Permanently lock first-time administrator setup
    UPDATE public.platform_settings
    SET value = '"CONSUMED_PERMANENTLY"'::jsonb,
        updated_at = now(),
        updated_by = v_caller_id
    WHERE key = 'initial_admin_setup_key';

    -- Log immutable audit event
    PERFORM public.log_audit_event(
        'SECURITY_ADMIN_PROVISIONED',
        'profiles',
        v_caller_id::text,
        'INITIAL_ADMIN_SETUP',
        jsonb_build_object(
            'email', v_caller_email,
            'actor_id', v_caller_id,
            'message', 'Initial platform administrator account successfully provisioned.'
        ),
        v_caller_id
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Primary administrator privileges successfully activated.',
        'user_id', v_caller_id
    );
END;
$$;

-- 6. Administrator Invites New Administrator Procedure
CREATE OR REPLACE FUNCTION public.create_admin_invitation(
    p_invited_email TEXT,
    p_expires_days INT DEFAULT 7
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_token TEXT;
    v_inv_id UUID;
    v_expires TIMESTAMPTZ;
BEGIN
    -- Strict gate: Only existing administrators can invite other administrators
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Access Denied: Only administrators can issue administrator invitations.';
    END IF;

    IF p_invited_email IS NULL OR length(trim(p_invited_email)) < 5 THEN
        RAISE EXCEPTION 'Valid email address is required.';
    END IF;

    -- Generate a cryptographic 32-character token
    v_token := 'QS-ADM-' || upper(encode(gen_random_bytes(16), 'hex'));
    v_expires := now() + (greatest(1, coalesce(p_expires_days, 7)) || ' days')::interval;

    INSERT INTO public.admin_invitations (
        token,
        invited_email,
        invited_by,
        expires_at,
        created_at
    )
    VALUES (
        v_token,
        lower(trim(p_invited_email)),
        auth.uid(),
        v_expires,
        now()
    )
    RETURNING id INTO v_inv_id;

    -- Log audit event
    PERFORM public.log_audit_event(
        'SECURITY_ADMIN_INVITED',
        'admin_invitations',
        v_inv_id::text,
        'CREATE_ADMIN_INVITATION',
        jsonb_build_object(
            'invited_email', lower(trim(p_invited_email)),
            'expires_at', v_expires,
            'invited_by', auth.uid()
        ),
        auth.uid()
    );

    RETURN jsonb_build_object(
        'success', true,
        'invitation_id', v_inv_id,
        'token', v_token,
        'invited_email', lower(trim(p_invited_email)),
        'expires_at', v_expires
    );
END;
$$;

-- 7. Claim Administrator Invitation Procedure
CREATE OR REPLACE FUNCTION public.claim_admin_invitation(
    p_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_id UUID := auth.uid();
    v_caller_email TEXT;
    v_inv public.admin_invitations%ROWTYPE;
BEGIN
    -- Verification 1: Caller must be authenticated
    IF v_caller_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to claim administrator invitation.';
    END IF;

    -- Verification 2: Find invitation
    SELECT * INTO v_inv
    FROM public.admin_invitations
    WHERE token = trim(p_token);

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid invitation token.';
    END IF;

    IF v_inv.is_claimed THEN
        RAISE EXCEPTION 'This invitation token has already been claimed.';
    END IF;

    IF v_inv.expires_at < now() THEN
        RAISE EXCEPTION 'This invitation token has expired.';
    END IF;

    -- Verification 3: Verify caller's email matches invited email
    SELECT email INTO v_caller_email FROM public.profiles WHERE id = v_caller_id;

    IF v_caller_email IS NULL OR lower(trim(v_caller_email)) != lower(trim(v_inv.invited_email)) THEN
        RAISE EXCEPTION 'Access Denied: This invitation was issued for %, but you are signed in as %.',
            v_inv.invited_email, coalesce(v_caller_email, 'unknown');
    END IF;

    -- Mark invitation claimed
    UPDATE public.admin_invitations
    SET is_claimed = true,
        claimed_by = v_caller_id,
        claimed_at = now()
    WHERE id = v_inv.id;

    -- Elevate user profile to admin
    UPDATE public.profiles
    SET role = 'admin',
        updated_at = now()
    WHERE id = v_caller_id;

    -- Log audit event
    PERFORM public.log_audit_event(
        'SECURITY_ADMIN_PROVISIONED',
        'profiles',
        v_caller_id::text,
        'CLAIM_ADMIN_INVITATION',
        jsonb_build_object(
            'email', v_caller_email,
            'invitation_id', v_inv.id,
            'invited_by', v_inv.invited_by
        ),
        v_caller_id
    );

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Administrator account successfully activated.',
        'user_id', v_caller_id
    );
END;
$$;

-- 8. Synchronize auth.users Trigger with student_id_number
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

    -- SECURITY INVARIANT: Users can only self-register as 'teacher' or 'student'
    -- 'admin' role can NEVER be granted via registration metadata
    IF v_raw_role = 'teacher' THEN
        v_role := 'teacher';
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
        student_id_number,
        is_suspended,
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
        new.raw_user_meta_data->>'student_id_number',
        false,
        now(),
        now()
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        school_or_institution = EXCLUDED.school_or_institution,
        student_id_number = coalesce(EXCLUDED.student_id_number, public.profiles.student_id_number),
        updated_at = now();

    RETURN new;
END;
$$;
