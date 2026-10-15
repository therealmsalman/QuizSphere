import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';

// Mock Supabase client
const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockSignOut = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockUpdateUser = vi.fn();
const mockFrom = vi.fn();

vi.mock('../../src/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
    },
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

// Test consumer component
const AuthConsumer = () => {
  const {
    isAuthenticated,
    role,
    profile,
    error,
    signIn,
    signUp,
    signOut,
    resetPassword,
  } = useAuth();

  return (
    <div>
      <span data-testid="auth-status">{isAuthenticated ? 'authenticated' : 'unauthenticated'}</span>
      <span data-testid="user-role">{role}</span>
      <span data-testid="user-email">{profile?.email || 'none'}</span>
      <span data-testid="auth-error">{error || 'none'}</span>

      <button
        onClick={() => signIn('teacher@quizsphere.edu', 'secret123')}
        data-testid="login-btn"
      >
        Login
      </button>

      <button
        onClick={() =>
          signUp({
            email: 'student@school.edu',
            password: 'password123',
            fullName: 'Jane Student',
            role: 'student',
          })
        }
        data-testid="signup-btn"
      >
        Sign Up
      </button>

      <button onClick={() => signOut()} data-testid="logout-btn">
        Logout
      </button>

      <button
        onClick={() => resetPassword('teacher@quizsphere.edu')}
        data-testid="reset-btn"
      >
        Reset Password
      </button>
    </div>
  );
};

describe('Supabase Authentication & Session Management Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockOnAuthStateChange.mockReturnValue({
      data: {
        subscription: {
          unsubscribe: vi.fn(),
        },
      },
    });

    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: 'usr-123',
              email: 'teacher@quizsphere.edu',
              full_name: 'Dr. Sarah Mitchell',
              role: 'teacher',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            error: null,
          }),
        }),
      }),
    });
  });

  it('restores authenticated session and user profile on mount', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'usr-123', email: 'teacher@quizsphere.edu' },
        },
      },
      error: null,
    });

    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });
    expect(screen.getByTestId('user-role')).toHaveTextContent('teacher');
    expect(screen.getByTestId('user-email')).toHaveTextContent('teacher@quizsphere.edu');
  });

  it('handles user login via signInWithPassword', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    mockSignInWithPassword.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'usr-123', email: 'teacher@quizsphere.edu' },
        },
      },
      error: null,
    });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await user.click(screen.getByTestId('login-btn'));

    expect(mockSignInWithPassword).toHaveBeenCalledWith({
      email: 'teacher@quizsphere.edu',
      password: 'secret123',
    });

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });
  });

  it('handles sign-out and clears session', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: 'usr-123', email: 'teacher@quizsphere.edu' },
        },
      },
      error: null,
    });
    mockSignOut.mockResolvedValueOnce({ error: null });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('authenticated');
    });

    await user.click(screen.getByTestId('logout-btn'));
    expect(mockSignOut).toHaveBeenCalled();

    await waitFor(() => {
      expect(screen.getByTestId('auth-status')).toHaveTextContent('unauthenticated');
    });
  });

  it('handles user registration via signUp with role metadata', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    mockSignUp.mockResolvedValueOnce({
      data: {
        user: { id: 'usr-stud-99', email: 'student@school.edu' },
      },
      error: null,
    });

    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          single: async () => ({
            data: {
              id: 'usr-stud-99',
              email: 'student@school.edu',
              full_name: 'Jane Student',
              role: 'student',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            },
            error: null,
          }),
        }),
      }),
    });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await user.click(screen.getByTestId('signup-btn'));

    expect(mockSignUp).toHaveBeenCalledWith({
      email: 'student@school.edu',
      password: 'password123',
      options: {
        data: {
          full_name: 'Jane Student',
          role: 'student',
          school_or_institution: null,
          student_id_number: null,
        },
      },
    });

    await waitFor(() => {
      expect(screen.getByTestId('user-role')).toHaveTextContent('student');
    });
  });

  it('dispatches password recovery request via resetPasswordForEmail', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    mockResetPasswordForEmail.mockResolvedValueOnce({ error: null });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthConsumer />
      </AuthProvider>
    );

    await user.click(screen.getByTestId('reset-btn'));
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      'teacher@quizsphere.edu',
      expect.objectContaining({
        redirectTo: expect.stringContaining('/reset-password'),
      })
    );
  });
});
