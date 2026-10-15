import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';

export interface SignUpData {
  email: string;
  password: string;
  fullName: string;
  role: 'student' | 'teacher' | 'admin';
  institution?: string;
  studentIdNumber?: string;
  setupKey?: string;
  invitationToken?: string;
}

export interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  role: UserRole;
  isAuthenticated: boolean;
  isLoading: boolean;
  isConfigured: boolean;
  error: string | null;
  signUp: (data: SignUpData) => Promise<{ success: boolean; error?: string }>;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  updatePassword: (newPassword: string) => Promise<{ success: boolean; error?: string }>;
  refreshProfile: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => setError(null);

  // Helper to fetch user profile from public.profiles table
  const fetchProfile = useCallback(async (userId: string) => {
    if (!isSupabaseConfigured) return;
    try {
      const { data, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (profileErr) {
        console.warn('[QuizSphere] Could not fetch profile from table:', profileErr.message);
        return;
      }

      if (data) {
        setProfile(data as UserProfile);
      }
    } catch (err) {
      console.error('[QuizSphere] Error fetching profile:', err);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      await fetchProfile(user.id);
    }
  }, [user?.id, fetchProfile]);

  // Initial Session Restoration & Real-time Auth Listener
  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    // 1. Initial Session Check
    supabase.auth
      .getSession()
      .then(({ data: { session: initialSession }, error: sessionErr }) => {
        if (!mounted) return;
        if (sessionErr) {
          setError(sessionErr.message);
        }
        if (initialSession) {
          setSession(initialSession);
          setUser(initialSession.user);
          fetchProfile(initialSession.user.id);
        }
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });

    // 2. Auth State Change Listener
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);

      if (newSession?.user) {
        await fetchProfile(newSession.user.id);
      } else {
        setProfile(null);
      }
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  // Sign Up with 3 roles: student, teacher, or admin (with secure token verification)
  const signUp = async (data: SignUpData) => {
    setIsLoading(true);
    setError(null);

    if (!isSupabaseConfigured) {
      const errMsg = 'Supabase client is not configured. Please verify environment credentials.';
      setError(errMsg);
      setIsLoading(false);
      return { success: false, error: errMsg };
    }

    // Role-specific verification for administrators
    if (data.role === 'admin') {
      const hasSetupKey = Boolean(data.setupKey?.trim());
      const hasInvitation = Boolean(data.invitationToken?.trim());

      if (!hasSetupKey && !hasInvitation) {
        const adminErr =
          'Administrator registration requires either a valid initial setup key or an invitation token.';
        setError(adminErr);
        setIsLoading(false);
        return { success: false, error: adminErr };
      }
    }

    try {
      // 1. Create base auth account in Supabase
      const { data: authData, error: signUpErr } = await supabase.auth.signUp({
        email: data.email.trim(),
        password: data.password,
        options: {
          data: {
            full_name: data.fullName.trim(),
            role: data.role === 'admin' ? 'student' : data.role, // Safe: database trigger rejects admin self-assignment
            school_or_institution: data.institution?.trim() || null,
            student_id_number: data.studentIdNumber?.trim() || null,
          },
        },
      });

      if (signUpErr) {
        setError(signUpErr.message);
        setIsLoading(false);
        return { success: false, error: signUpErr.message };
      }

      const createdUser = authData.user;
      if (!createdUser) {
        setIsLoading(false);
        return { success: true };
      }

      setUser(createdUser);

      // 2. If registering as administrator, execute server-side verification RPC
      if (data.role === 'admin') {
        if (data.setupKey?.trim()) {
          const { error: setupErr } = await (supabase.rpc as any)('setup_first_admin', {
            p_setup_key: data.setupKey.trim(),
          });

          if (setupErr) {
            setError(`Administrator Setup Failed: ${setupErr.message}`);
            setIsLoading(false);
            return {
              success: false,
              error: `Administrator Setup Failed: ${setupErr.message}`,
            };
          }
        } else if (data.invitationToken?.trim()) {
          const { error: claimErr } = await (supabase.rpc as any)('claim_admin_invitation', {
            p_token: data.invitationToken.trim(),
          });

          if (claimErr) {
            setError(`Invitation Claim Failed: ${claimErr.message}`);
            setIsLoading(false);
            return {
              success: false,
              error: `Invitation Claim Failed: ${claimErr.message}`,
            };
          }
        }
      }

      await fetchProfile(createdUser.id);
      setIsLoading(false);
      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Registration failed unexpectedly';
      setError(message);
      setIsLoading(false);
      return { success: false, error: message };
    }
  };

  // Sign In
  const signIn = async (email: string, password: string) => {
    setIsLoading(true);
    setError(null);

    if (!isSupabaseConfigured) {
      const errMsg = 'Supabase client is not configured.';
      setError(errMsg);
      setIsLoading(false);
      return { success: false, error: errMsg };
    }

    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInErr) {
        setError(signInErr.message);
        setIsLoading(false);
        return { success: false, error: signInErr.message };
      }

      if (data.session) {
        setSession(data.session);
        setUser(data.session.user);
        await fetchProfile(data.session.user.id);
      }

      setIsLoading(false);
      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Sign in failed unexpectedly';
      setError(message);
      setIsLoading(false);
      return { success: false, error: message };
    }
  };

  // Sign Out
  const signOut = async () => {
    setIsLoading(true);
    if (isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch (err) {
        console.warn('Sign out error:', err);
      }
    }
    setUser(null);
    setProfile(null);
    setSession(null);
    setIsLoading(false);
  };

  // Password Recovery Request
  const resetPassword = async (email: string) => {
    setError(null);
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase client is not configured.' };
    }
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetErr) {
        setError(resetErr.message);
        return { success: false, error: resetErr.message };
      }
      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Password reset failed';
      setError(message);
      return { success: false, error: message };
    }
  };

  // Update Password
  const updatePassword = async (newPassword: string) => {
    setError(null);
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase client is not configured.' };
    }
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) {
        setError(updateErr.message);
        return { success: false, error: updateErr.message };
      }
      return { success: true };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Password update failed';
      setError(message);
      return { success: false, error: message };
    }
  };

  const currentRole: UserRole = profile?.role ?? 'student';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        role: currentRole,
        isAuthenticated: Boolean(user),
        isLoading,
        isConfigured: isSupabaseConfigured,
        error,
        signUp,
        signIn,
        signOut,
        resetPassword,
        updatePassword,
        refreshProfile,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
