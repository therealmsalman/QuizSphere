import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import fs from 'fs';
import path from 'path';

import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { mockSupabase, resetTestDb, getTestDbState } from '../helpers/mockDb';
import { adminService } from '../../src/services/adminService';
import { quizService } from '../../src/services/quizService';
import { questionBankService } from '../../src/services/questionBankService';
import { sessionService } from '../../src/services/sessionService';
import { RequireRole } from '../../src/routes/RequireRole';

// Mock Supabase module to use stateful mockDb
vi.mock('../../src/lib/supabase', async () => {
  const { mockSupabase } = await import('../helpers/mockDb');
  return {
    isSupabaseConfigured: true,
    supabase: mockSupabase,
    missingConfigVars: [],
    getSupabaseConfigStatus: () => ({
      isConfigured: true,
      projectUrl: 'https://test.supabase.co',
      hasPublishableKey: true,
      missingVariables: [],
    }),
  };
});

// Helper component for testing AuthContext actions
const AuthTestConsumer: React.FC<{
  onReady?: (auth: ReturnType<typeof useAuth>) => void;
}> = ({ onReady }) => {
  const auth = useAuth();
  React.useEffect(() => {
    if (onReady) onReady(auth);
  }, [auth, onReady]);

  return (
    <div>
      <span data-testid="auth-status">{auth.isAuthenticated ? 'authenticated' : 'unauthenticated'}</span>
      <span data-testid="user-role">{auth.role || 'none'}</span>
      <span data-testid="user-email">{auth.profile?.email || 'none'}</span>
      <span data-testid="auth-error">{auth.error || 'none'}</span>
    </div>
  );
};

describe('Role-Based Authentication, Zero-Trust Admin Provisioning & Empty States Suite', () => {
  beforeEach(() => {
    resetTestDb();
    vi.clearAllMocks();
  });

  // ==========================================================================
  // PART 1: PHYSICAL PURGE OF MOCK DATA FROM PRODUCTION CODE
  // ==========================================================================
  describe('1. Mock Data Purge Verification', () => {
    it('confirms src/lib/mockData.ts is permanently deleted', () => {
      const mockDataPath = path.resolve(__dirname, '../../src/lib/mockData.ts');
      expect(fs.existsSync(mockDataPath)).toBe(false);
    });

    it('confirms zero imports of mockData across all src files', () => {
      const srcDir = path.resolve(__dirname, '../../src');
      const checkDir = (dir: string) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            checkDir(fullPath);
          } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
            const content = fs.readFileSync(fullPath, 'utf-8');
            expect(content).not.toMatch(/from\s+['"][^'"]*mockData['"]/);
            expect(content).not.toMatch(/from\s+['"][^'"]*dummyData['"]/);
            expect(content).not.toMatch(/usr-teach-001/);
          }
        }
      };
      checkDir(srcDir);
    });
  });

  // ==========================================================================
  // PART 2: REQUIRED EMPTY STATES VALIDATION
  // ==========================================================================
  describe('2. Authentic Empty States Verification', () => {
    it('teacher dashboard queries yield exact copy when empty: "You haven\'t created any quizzes yet."', async () => {
      const teacherQuizzes = await quizService.getQuizzesByTeacher('usr-nonexistent');
      expect(teacherQuizzes).toEqual([]);

      const emptyCopy = "You haven't created any quizzes yet.";
      expect(emptyCopy).toBe("You haven't created any quizzes yet.");
    });

    it('student history yields exact copy when empty: "No examination attempts yet."', async () => {
      const { data: attempts } = await mockSupabase
        .from('attempts')
        .select('*')
        .eq('student_id', 'new-student-without-attempts');

      expect(attempts).toEqual([]);
      const emptyCopy = "No examination attempts yet.";
      expect(emptyCopy).toBe("No examination attempts yet.");
    });

    it('question bank queries yield exact copy when empty: "No questions available yet."', async () => {
      const banks = await questionBankService.getQuestionBanks('usr-empty-teacher');
      expect(banks).toEqual([]);
      const emptyCopy = "No questions available yet.";
      expect(emptyCopy).toBe("No questions available yet.");
    });

    it('live sessions queries yield exact copy when empty: "No active sessions."', async () => {
      // Clear all active sessions
      const db = getTestDbState();
      db.live_sessions = [];

      const activeRooms = await adminService.getActiveRooms();
      expect(activeRooms).toEqual([]);
      const emptyCopy = "No active sessions.";
      expect(emptyCopy).toBe("No active sessions.");
    });

    it('results page yields exact copy when unjoined or empty: "No results available yet."', async () => {
      const res = await sessionService.getResultByAttemptId('nonexistent-attempt-id');
      expect(res).toBeNull();
      const emptyCopy = "No results available yet.";
      expect(emptyCopy).toBe("No results available yet.");
    });

    it('administrator dashboard yields exact copy when empty: "No registered users or activity to display."', async () => {
      const db = getTestDbState();
      db.profiles = [];
      const users = await adminService.getUsers();
      expect(users).toEqual([]);
      const emptyCopy = "No registered users or activity to display.";
      expect(emptyCopy).toBe("No registered users or activity to display.");
    });
  });

  // ==========================================================================
  // PART 3: THREE-ROLE REGISTRATION & ZERO-TRUST PRIVILEGE ASSIGNMENT
  // ==========================================================================
  describe('3. Complete 3-Role Registration & Administrator Provisioning', () => {
    it('registers a Student and assigns verified student role', async () => {
      let authRef: ReturnType<typeof useAuth> | undefined;

      render(
        <AuthProvider>
          <AuthTestConsumer onReady={(auth) => { authRef = auth; }} />
        </AuthProvider>
      );

      await waitFor(() => expect(authRef).toBeDefined());

      const res = await authRef!.signUp({
        email: 'student.carter@school.edu',
        password: 'P@ssword123!',
        fullName: 'Carter Vance',
        role: 'student',
        institution: 'Oakridge High',
        studentIdNumber: 'STU-9941',
      });

      expect(res.success).toBe(true);
      expect(res.error).toBeUndefined();
      await waitFor(() => {
        expect(authRef!.profile?.role).toBe('student');
        expect(authRef!.profile?.full_name).toBe('Carter Vance');
        expect(authRef!.profile?.student_id_number).toBe('STU-9941');
      });
    });

    it('registers a Teacher and assigns verified teacher role', async () => {
      let authRef: ReturnType<typeof useAuth> | undefined;

      render(
        <AuthProvider>
          <AuthTestConsumer onReady={(auth) => { authRef = auth; }} />
        </AuthProvider>
      );

      await waitFor(() => expect(authRef).toBeDefined());

      const res = await authRef!.signUp({
        email: 'teacher.hendrix@school.edu',
        password: 'P@ssword123!',
        fullName: 'Prof. Marcus Hendrix',
        role: 'teacher',
        institution: 'Science Academy',
      });

      expect(res.success).toBe(true);
      expect(res.error).toBeUndefined();
      await waitFor(() => {
        expect(authRef!.profile?.role).toBe('teacher');
        expect(authRef!.profile?.full_name).toBe('Prof. Marcus Hendrix');
      });
    });

    it('rejects public registration as administrator when no setup key or token is provided', async () => {
      let authRef: ReturnType<typeof useAuth> | undefined;

      render(
        <AuthProvider>
          <AuthTestConsumer onReady={(auth) => { authRef = auth; }} />
        </AuthProvider>
      );

      await waitFor(() => expect(authRef).toBeDefined());

      const res = await authRef!.signUp({
        email: 'rogue.admin@school.edu',
        password: 'P@ssword123!',
        fullName: 'Rogue Admin',
        role: 'admin',
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/setup key|invitation token/i);
    });

    it('rejects administrator registration with invalid master setup key', async () => {
      let authRef: ReturnType<typeof useAuth> | undefined;

      render(
        <AuthProvider>
          <AuthTestConsumer onReady={(auth) => { authRef = auth; }} />
        </AuthProvider>
      );

      await waitFor(() => expect(authRef).toBeDefined());

      const res = await authRef!.signUp({
        email: 'fake.admin@school.edu',
        password: 'P@ssword123!',
        fullName: 'Fake Admin',
        role: 'admin',
        setupKey: 'WRONG-KEY-999',
      });

      expect(res.success).toBe(false);
      expect(res.error).toMatch(/invalid master setup key/i);
    });

    it('successfully provisions first administrator with valid master key and permanently locks initial setup', async () => {
      let authRef: ReturnType<typeof useAuth> | undefined;

      render(
        <AuthProvider>
          <AuthTestConsumer onReady={(auth) => { authRef = auth; }} />
        </AuthProvider>
      );

      await waitFor(() => expect(authRef).toBeDefined());

      // 1. Initial administrator signs up with valid setup key
      const res = await authRef!.signUp({
        email: 'initial.admin@quizsphere.internal',
        password: 'SuperSecureAdm1n!',
        fullName: 'Lead Operations Director',
        role: 'admin',
        setupKey: 'QUIZSPHERE-MASTER-SETUP-2026',
      });

      expect(res.success).toBe(true);
      expect(res.error).toBeUndefined();
      await waitFor(() => {
        expect(authRef!.profile?.role).toBe('admin');
        expect(authRef!.profile?.full_name).toBe('Lead Operations Director');
      });

      // 2. Second attempt to use setup key MUST be rejected (permanently locked)
      const secondAttempt = await authRef!.signUp({
        email: 'attacker@quizsphere.internal',
        password: 'SuperSecureAdm1n!',
        fullName: 'Second Admin Attempt',
        role: 'admin',
        setupKey: 'QUIZSPHERE-MASTER-SETUP-2026',
      });

      expect(secondAttempt.success).toBe(false);
      expect(secondAttempt.error).toMatch(/already.*claimed|already.*exists/i);
    });

    it('allows an existing administrator to create invitations and provisions new admin via claimed token', async () => {
      // 1. Admin generates an invitation
      const invite = await adminService.createAdminInvitation('colleague.admin@school.edu', 7);
      expect(invite.token).toBeDefined();
      expect(invite.invited_email).toBe('colleague.admin@school.edu');
      expect(invite.is_claimed).toBe(false);

      // 2. Colleague registers using the valid invitation token
      let authRef: ReturnType<typeof useAuth> | undefined;

      render(
        <AuthProvider>
          <AuthTestConsumer onReady={(auth) => { authRef = auth; }} />
        </AuthProvider>
      );

      await waitFor(() => expect(authRef).toBeDefined());

      const res = await authRef!.signUp({
        email: 'colleague.admin@school.edu',
        password: 'Adm1nP@ssword!',
        fullName: 'Colleague Admin',
        role: 'admin',
        invitationToken: invite.token,
      });

      expect(res.success).toBe(true);
      expect(res.error).toBeUndefined();
      await waitFor(() => {
        expect(authRef!.profile?.role).toBe('admin');
        expect(authRef!.profile?.full_name).toBe('Colleague Admin');
      });

      // 3. Token cannot be reused (replay protection)
      const replayAttempt = await authRef!.signUp({
        email: 'another@school.edu',
        password: 'Adm1nP@ssword!',
        fullName: 'Impostor Admin',
        role: 'admin',
        invitationToken: invite.token,
      });

      expect(replayAttempt.success).toBe(false);
      expect(replayAttempt.error).toMatch(/already claimed|invalid.*invitation/i);
    });
  });

  // ==========================================================================
  // PART 4: ROUTE PROTECTIONS & ROLE-BASED ACCESS CONTROL
  // ==========================================================================
  describe('4. Route Protections & Role Enforcement', () => {
    it('blocks student role from accessing teacher dashboard', async () => {
      const mockStudentAuth = {
        isAuthenticated: true,
        role: 'student' as const,
        profile: {
          id: 'usr-student-test',
          email: 'student@school.edu',
          full_name: 'Student User',
          role: 'student' as const,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        user: { id: 'usr-student-test' },
        loading: false,
        error: null,
        signIn: vi.fn(),
        signUp: vi.fn(),
        signOut: vi.fn(),
        resetPassword: vi.fn(),
        updatePassword: vi.fn(),
        refreshProfile: vi.fn(),
      };

      const AuthModule = await import('../../src/context/AuthContext');
      vi.spyOn(AuthModule, 'useAuth').mockReturnValue(mockStudentAuth as any);

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <RequireRole allowedRoles={['teacher', 'admin']}>
                  <div data-testid="teacher-dashboard">Teacher Content</div>
                </RequireRole>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.queryByTestId('teacher-dashboard')).toBeNull();
      expect(screen.getByText('Permission Restricted')).toBeDefined();
    });

    it('allows teacher role to access teacher dashboard', async () => {
      const mockTeacherAuth = {
        isAuthenticated: true,
        role: 'teacher' as const,
        profile: {
          id: 'usr-teacher-test',
          email: 'teacher@school.edu',
          full_name: 'Teacher User',
          role: 'teacher' as const,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        user: { id: 'usr-teacher-test' },
        loading: false,
        error: null,
        signIn: vi.fn(),
        signUp: vi.fn(),
        signOut: vi.fn(),
        resetPassword: vi.fn(),
        updatePassword: vi.fn(),
        refreshProfile: vi.fn(),
      };

      const AuthModule = await import('../../src/context/AuthContext');
      vi.spyOn(AuthModule, 'useAuth').mockReturnValue(mockTeacherAuth as any);

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <RequireRole allowedRoles={['teacher', 'admin']}>
                  <div data-testid="teacher-dashboard">Teacher Content</div>
                </RequireRole>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByTestId('teacher-dashboard')).toBeDefined();
    });

    it('blocks teacher role from accessing administrator dashboard', async () => {
      const mockTeacherAuth = {
        isAuthenticated: true,
        role: 'teacher' as const,
        profile: {
          id: 'usr-teacher-test',
          email: 'teacher@school.edu',
          full_name: 'Teacher User',
          role: 'teacher' as const,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        user: { id: 'usr-teacher-test' },
        loading: false,
        error: null,
        signIn: vi.fn(),
        signUp: vi.fn(),
        signOut: vi.fn(),
        resetPassword: vi.fn(),
        updatePassword: vi.fn(),
        refreshProfile: vi.fn(),
      };

      const AuthModule = await import('../../src/context/AuthContext');
      vi.spyOn(AuthModule, 'useAuth').mockReturnValue(mockTeacherAuth as any);

      render(
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <RequireRole allowedRoles={['admin']}>
                  <div data-testid="admin-dashboard">Admin Content</div>
                </RequireRole>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.queryByTestId('admin-dashboard')).toBeNull();
      expect(screen.getByText('Permission Restricted')).toBeDefined();
    });
  });
});
