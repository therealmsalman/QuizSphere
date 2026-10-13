import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { UserProfile, UserRole } from '../types';
import {
  DEMO_USER_TEACHER,
  DEMO_USER_STUDENT,
  DEMO_USER_ADMIN,
} from '../lib/mockData';

export interface SignUpData {
  email: string;
  password: string;
  fullName: string;
  role: 'teacher' | 'student';
  institution?: string;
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
  switchDemoRole: (role: UserRole) => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_STORAGE_MOCK_USER_KEY = 'quizsphere-mock-user-role';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    if (!isSupabaseConfigured && typeof window !== 'undefined') {
      const savedMockRole =
        (localStorage.getItem(LOCAL_STORAGE_MOCK_USER_KEY) as UserRole) || 'teacher';
      return savedMockRole === 'admin'
        ? DEMO_USER_ADMIN
        : savedMockRole === 'student'
        ? DEMO_USER_STUDENT
        : DEMO_USER_TEACHER;
    }
    return null;
  });

  const [user, setUser] = useState<User | null>(() => {
    if (!isSupabaseConfigured && typeof window !== 'undefined') {
      const savedMockRole =
        (localStorage.getItem(LOCAL_STORAGE_MOCK_USER_KEY) as UserRole) || 'teacher';
      const mockProfile =
        savedMockRole === 'admin'
          ? DEMO_USER_ADMIN
          : savedMockRole === 'student'
          ? DEMO_USER_STUDENT
          : DEMO_USER_TEACHER;
      return {
        id: mockProfile.id,
        email: mockProfile.email,
        app_metadata: { role: mockProfile.role },
        user_metadata: { full_name: mockProfile.full_name },
        aud: 'authenticated',
        created_at: mockProfile.created_at,
      } as User;
    }
    return null;
  });

  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => isSupabaseConfigured);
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

  // Initial Session Restoration & Real-time Auth Listener
  useEffect(() => {
    let mounted = true;

    if (!isSupabaseConfigured) {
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

  // Sign Up
  const signUp = async (data: SignUpData) => {
    setIsLoading(true);
    setError(null);

    if (!isSupabaseConfigured) {
      // Offline mock registration
      const newMockProfile: UserProfile = {
        id: `mock-${Date.now()}`,
        email: data.email,
        full_name: data.fullName,
        role: data.role,
        school_or_institution: data.institution,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setProfile(newMockProfile);
      setUser({
        id: newMockProfile.id,
        email: newMockProfile.email,
        app_metadata: { role: newMockProfile.role },
        user_metadata: { full_name: newMockProfile.full_name },
        aud: 'authenticated',
        created_at: newMockProfile.created_at,
      } as User);
      localStorage.setItem(LOCAL_STORAGE_MOCK_USER_KEY, data.role);
      setIsLoading(false);
      return { success: true };
    }

    try {
      const { data: authData, error: signUpErr } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            full_name: data.fullName,
            role: data.role, // Safe: database trigger prevents admin escalation
            school_or_institution: data.institution,
          },
        },
      });

      if (signUpErr) {
        setError(signUpErr.message);
        setIsLoading(false);
        return { success: false, error: signUpErr.message };
      }

      if (authData.user) {
        setUser(authData.user);
        await fetchProfile(authData.user.id);
      }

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
      // Offline mock sign-in based on email pattern
      let targetRole: UserRole = 'teacher';
      if (email.includes('student')) targetRole = 'student';
      if (email.includes('admin')) targetRole = 'admin';

      const mock =
        targetRole === 'admin'
          ? DEMO_USER_ADMIN
          : targetRole === 'student'
          ? DEMO_USER_STUDENT
          : DEMO_USER_TEACHER;

      setProfile(mock);
      setUser({
        id: mock.id,
        email: mock.email,
        app_metadata: { role: mock.role },
        user_metadata: { full_name: mock.full_name },
        aud: 'authenticated',
        created_at: mock.created_at,
      } as User);
      localStorage.setItem(LOCAL_STORAGE_MOCK_USER_KEY, targetRole);
      setIsLoading(false);
      return { success: true };
    }

    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email,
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
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setSession(null);
    localStorage.removeItem(LOCAL_STORAGE_MOCK_USER_KEY);
    setIsLoading(false);
  };

  // Password Recovery Request
  const resetPassword = async (email: string) => {
    setError(null);
    if (!isSupabaseConfigured) {
      return { success: true };
    }
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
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

  // Update Password (Used upon visiting reset password link)
  const updatePassword = async (newPassword: string) => {
    setError(null);
    if (!isSupabaseConfigured) {
      return { success: true };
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

  // Switch demo persona (useful in dev/mock mode)
  const switchDemoRole = (targetRole: UserRole) => {
    const mock =
      targetRole === 'admin'
        ? DEMO_USER_ADMIN
        : targetRole === 'student'
        ? DEMO_USER_STUDENT
        : DEMO_USER_TEACHER;

    setProfile(mock);
    setUser({
      id: mock.id,
      email: mock.email,
      app_metadata: { role: mock.role },
      user_metadata: { full_name: mock.full_name },
      aud: 'authenticated',
      created_at: mock.created_at,
    } as User);
    localStorage.setItem(LOCAL_STORAGE_MOCK_USER_KEY, targetRole);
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
        switchDemoRole,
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
