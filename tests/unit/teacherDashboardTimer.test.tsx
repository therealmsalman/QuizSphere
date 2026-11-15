import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TeacherDashboardPage } from '../../src/pages/teacher/TeacherDashboardPage';
import { quizService } from '../../src/services/quizService';
import { classService } from '../../src/services/classService';
import { questionBankService } from '../../src/services/questionBankService';
import { sessionService } from '../../src/services/sessionService';
import { LiveSession, Quiz } from '../../src/types';

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => ({
    profile: {
      id: 'teach-timer-1',
      email: 'teacher@quizsphere.edu',
      full_name: 'Dr. Cardiology Instructor',
      role: 'teacher',
      status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  }),
}));

vi.mock('../../src/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    from: () => ({
      select: () => ({
        in: async () => ({ count: 0, error: null }),
      }),
    }),
  },
}));

function makeTeacherQuiz(overrides?: Partial<Quiz>): Quiz {
  return {
    id: 'quiz-timer-1',
    teacher_id: 'teach-timer-1',
    title: 'ECG Rhythm Evaluation',
    topic: 'Cardiology',
    difficulty: 'medium',
    is_published: true,
    is_archived: false,
    time_limit_minutes: 2,
    attempt_limit: 1,
    passing_score: 60,
    allow_previous_editing: true,
    feedback_release: 'post_exam',
    settings: {
      shuffle_questions: false,
      shuffle_options: false,
      allow_partial_credit: false,
      enable_negative_marking: false,
    },
    questions: [
      {
        id: 'q-t1',
        quiz_id: 'quiz-timer-1',
        order_index: 0,
        type: 'single_choice',
        prompt: 'Which rhythm shows sawtooth flutter waves?',
        marks: 2,
        negative_marks: 0,
        allow_partial_credit: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        options: [
          { id: 'o-t1', question_id: 'q-t1', order_index: 0, option_text: 'Atrial flutter', is_correct: true },
          { id: 'o-t2', question_id: 'q-t1', order_index: 1, option_text: 'Sinus bradycardia', is_correct: false },
        ],
      },
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeLiveSession(overrides?: Partial<LiveSession>): LiveSession {
  const now = Date.now();
  return {
    id: 'sess-live-timer-1',
    room_code: 'CARD01',
    teacher_id: 'teach-timer-1',
    quiz_id: 'quiz-timer-1',
    quiz_title: 'ECG Rhythm Evaluation',
    mode: 'student_paced',
    status: 'active',
    current_question_index: 0,
    allow_guest_join: true,
    require_waiting_room: false,
    is_locked: false,
    started_at: new Date(now).toISOString(),
    expires_at: new Date(now + 120_000).toISOString(),
    created_at: new Date(now).toISOString(),
    ...overrides,
  };
}

describe('Teacher Dashboard Session Timer & Auto-End', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-15T12:00:00.000Z'));

    const sampleQuiz = makeTeacherQuiz();
    vi.spyOn(quizService, 'getQuizzesByTeacher').mockResolvedValue([sampleQuiz]);
    vi.spyOn(quizService, 'getQuizById').mockResolvedValue(sampleQuiz);
    vi.spyOn(classService, 'getClassesByTeacher').mockResolvedValue([]);
    vi.spyOn(questionBankService, 'getQuestionBanks').mockResolvedValue([]);
    vi.spyOn(sessionService, 'getSessionParticipants').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows live remaining countdown when launching a quiz and automatically ends the activity at 00:00', async () => {
    const now = Date.now();
    const createdSession = makeLiveSession({
      status: 'waiting',
      expires_at: new Date(now + 120_000).toISOString(),
    });
    const activeSession = makeLiveSession({
      status: 'active',
      expires_at: new Date(now + 120_000).toISOString(),
    });
    const completedSession = makeLiveSession({
      status: 'completed',
      ended_at: new Date(now + 120_000).toISOString(),
    });

    vi.spyOn(sessionService, 'getActiveSessionForTeacher').mockResolvedValue(null);
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(activeSession);
    vi.spyOn(sessionService, 'createLiveSession').mockResolvedValue(createdSession);
    const updateStatusSpy = vi
      .spyOn(sessionService, 'updateSessionStatus')
      .mockResolvedValueOnce(activeSession)
      .mockResolvedValueOnce(completedSession);

    await act(async () => {
      render(
        <MemoryRouter>
          <TeacherDashboardPage />
        </MemoryRouter>
      );
    });

    // Open Launch Modal from Standby card and submit launch form with room code
    fireEvent.click(screen.getAllByRole('button', { name: /launch live assessment/i })[0]!);
    const roomInput = screen.getByPlaceholderText(/E\.G\. BIO-101/i);
    fireEvent.change(roomInput, { target: { value: 'CARD01' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /launch room now/i }));
    });

    const timerCard = screen.getByTestId('teacher-session-timer');
    expect(timerCard).toHaveTextContent('TIME REMAINING');
    expect(timerCard).toHaveTextContent('02:00');

    // Advance 35 seconds -> counts down to 01:25
    await act(async () => {
      vi.setSystemTime(now + 35_000);
      await vi.advanceTimersByTimeAsync(250);
    });
    expect(screen.getByTestId('teacher-session-timer')).toHaveTextContent('01:25');

    // Advance past 2-minute expiry -> automatically ends session once
    await act(async () => {
      vi.setSystemTime(now + 120_500);
      await vi.advanceTimersByTimeAsync(250);
    });

    expect(updateStatusSpy).toHaveBeenCalledTimes(2);
    expect(updateStatusSpy).toHaveBeenLastCalledWith('sess-live-timer-1', 'completed');
    expect(screen.queryByTestId('teacher-session-timer')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Time expired for room "CARD01" — activity ended automatically/i)
    ).toBeInTheDocument();
  });

  it('displays HH:MM:SS for long sessions and freezes paused timer without auto-ending', async () => {
    const now = Date.now();
    const longSession = makeLiveSession({
      status: 'paused',
      paused_remaining_ms: 5_400_000, // 90 minutes -> 01:30:00
      expires_at: new Date(now + 1_000).toISOString(),
    });

    vi.spyOn(sessionService, 'getActiveSessionForTeacher').mockResolvedValue(longSession);
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(longSession);
    const updateStatusSpy = vi.spyOn(sessionService, 'updateSessionStatus');

    await act(async () => {
      render(
        <MemoryRouter>
          <TeacherDashboardPage />
        </MemoryRouter>
      );
    });

    const timerCard = screen.getByTestId('teacher-session-timer');
    expect(timerCard).toHaveTextContent('TIME PAUSED');
    expect(timerCard).toHaveTextContent('01:30:00');

    // Even if wall clock passes expires_at while paused, session must NOT auto-end
    await act(async () => {
      vi.setSystemTime(now + 10_000);
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(updateStatusSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('teacher-session-timer')).toHaveTextContent('01:30:00');
  });

  it('renders Untimed and never auto-ends when room has no expiry limit', async () => {
    const untimedSession = makeLiveSession({
      status: 'active',
      expires_at: undefined,
    });

    vi.spyOn(sessionService, 'getActiveSessionForTeacher').mockResolvedValue(untimedSession);
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(untimedSession);
    const updateStatusSpy = vi.spyOn(sessionService, 'updateSessionStatus');

    await act(async () => {
      render(
        <MemoryRouter>
          <TeacherDashboardPage />
        </MemoryRouter>
      );
    });

    const timerCard = screen.getByTestId('teacher-session-timer');
    expect(timerCard).toHaveTextContent('Untimed');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(updateStatusSpy).not.toHaveBeenCalled();
  });
});
