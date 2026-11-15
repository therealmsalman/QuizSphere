import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LandingPage } from '../../src/pages/landing/LandingPage';
import { ExaminationPage } from '../../src/pages/student/ExaminationPage';
import { validateQuizImport } from '../../src/lib/quizSchema';
import { JoinSessionResponse, sessionService } from '../../src/services/sessionService';
import { Result } from '../../src/types';

function makeJoinState(overrides?: Partial<JoinSessionResponse>): JoinSessionResponse {
  return {
    session: {
      id: 'sess-timer-1',
      room_code: 'LOCK01',
      teacher_id: 'teach-1',
      quiz_id: 'quiz-1',
      mode: 'student_paced',
      status: 'active',
      current_question_index: 0,
      allow_guest_join: true,
      require_waiting_room: false,
      is_locked: false,
      created_at: new Date().toISOString(),
    },
    participant: {
      id: 'part-1',
      session_id: 'sess-timer-1',
      student_name: 'Test Student',
      is_approved: true,
      joined_at: new Date().toISOString(),
      last_ping_at: new Date().toISOString(),
    },
    attempt: {
      id: 'att-timer-1',
      session_id: 'sess-timer-1',
      quiz_id: 'quiz-1',
      attempt_number: 1,
      status: 'in_progress',
      started_at: new Date().toISOString(),
    },
    questions: [
      {
        id: 'q-1',
        quiz_id: 'quiz-1',
        order_index: 0,
        type: 'single_choice',
        prompt: 'Which chamber pumps blood into the systemic circulation?',
        marks: 2,
        negative_marks: 0,
        allow_partial_credit: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        options: [
          { id: 'opt-lv', question_id: 'q-1', order_index: 0, option_text: 'Left ventricle' },
          { id: 'opt-rv', question_id: 'q-1', order_index: 1, option_text: 'Right ventricle' },
        ],
      },
    ],
    savedAnswers: {},
    assessment: {
      title: 'Cardiology Midterm',
      difficulty: 'medium',
      timeLimitMinutes: 5,
      hasTimeLimit: true,
      allowPreviousEditing: true,
    },
    hasStarted: false,
    remainingSeconds: 300,
    ...overrides,
  };
}

function makeSubmittedResult(attemptId = 'att-timer-1'): Result {
  return {
    id: 'res-1',
    attempt_id: attemptId,
    total_score: 2,
    max_possible_score: 2,
    percentage: 100,
    correct_count: 1,
    incorrect_count: 0,
    partial_count: 0,
    unanswered_count: 0,
    passed: true,
    is_released_to_student: true,
    created_at: new Date().toISOString(),
  };
}

function renderExamWithState(joinState: JoinSessionResponse) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/session/${joinState.session.id}/exam`, state: joinState }]}>
      <Routes>
        <Route path="/session/:id/exam" element={<ExaminationPage />} />
        <Route path="/join" element={<div>Join Portal</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Landing Page Cleanup & Exam Timer / Lockdown Suite', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.AndroidExamBridge;
  });

  it('does not render Muhammad Salman badge in the middle of the home page', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.queryByText(/Muhammad Salman/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/KMU IHS Swabi/i)).not.toBeInTheDocument();
  });

  it('counts down using wall-clock time and automatically submits with a warning when time expires', async () => {
    const startSpy = vi
      .spyOn(sessionService, 'startStudentAssessment')
      .mockResolvedValue({ remainingSeconds: 5, hasTimeLimit: true, timeLimitMinutes: 1 });
    const submitSpy = vi
      .spyOn(sessionService, 'submitAttempt')
      .mockResolvedValue(makeSubmittedResult());
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(makeJoinState().session);

    renderExamWithState(makeJoinState({ remainingSeconds: 5 }));

    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /acknowledge & enter paper/i }));
    });

    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('exam-timer')).toHaveTextContent('00:05');
    expect(screen.getByText(/Final Warning: 5s remaining/i)).toBeInTheDocument();

    // Advance 3 seconds -> timer decrements accurately
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByTestId('exam-timer').textContent).toMatch(/00:0[12]/);

    // Advance past deadline -> triggers automatic submit & warning screen
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });

    expect(submitSpy).toHaveBeenCalledWith('att-timer-1');
    expect(screen.getByText(/Time Over — Assessment Automatically Submitted/i)).toBeInTheDocument();
    expect(screen.getByText(/timer reached 00:00/i)).toBeInTheDocument();
  });

  it('catches up elapsed countdown time accurately after mobile screen sleep/visibility restore', async () => {
    vi.spyOn(sessionService, 'startStudentAssessment').mockResolvedValue({
      remainingSeconds: 70,
      hasTimeLimit: true,
      timeLimitMinutes: 2,
    });
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(makeJoinState().session);

    renderExamWithState(makeJoinState({ remainingSeconds: 70 }));

    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /acknowledge & enter paper/i }));
    });

    expect(screen.getByTestId('exam-timer')).toHaveTextContent('01:10');

    // Simulate mobile sleep / clock advance of 65s without per-second JS interval firing
    const originalNow = Date.now();
    vi.setSystemTime(originalNow + 65_000);
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });

    expect(screen.getByTestId('exam-timer').textContent).toMatch(/00:0[45]/);
  });

  it('keeps untimed assessments open without auto-submitting at 00:00', async () => {
    vi.spyOn(sessionService, 'startStudentAssessment').mockResolvedValue({
      remainingSeconds: 0,
      hasTimeLimit: false,
      timeLimitMinutes: 0,
    });
    const submitSpy = vi.spyOn(sessionService, 'submitAttempt');
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(makeJoinState().session);

    renderExamWithState(
      makeJoinState({
        assessment: {
          title: 'Untimed Practice',
          difficulty: 'easy',
          timeLimitMinutes: 0,
          hasTimeLimit: false,
          allowPreviousEditing: true,
        },
        remainingSeconds: 0,
      })
    );

    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /acknowledge & enter paper/i }));
    });

    expect(screen.getByTestId('exam-timer')).toHaveTextContent('Untimed');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('engages mobile exam lockdown, triggers AndroidLock bridge, blocks copy, and auto-submits after 3 interruptions', async () => {
    const startLockTask = vi.fn();
    const stopLockTask = vi.fn();
    window.AndroidExamBridge = { startLockTask, stopLockTask };

    const submitSpy = vi
      .spyOn(sessionService, 'submitAttempt')
      .mockResolvedValue(makeSubmittedResult());
    vi.spyOn(sessionService, 'getSessionById').mockResolvedValue(makeJoinState().session);

    renderExamWithState(
      makeJoinState({
        hasStarted: true,
        remainingSeconds: 300,
      })
    );

    expect(document.body.classList.contains('exam-lockdown-active')).toBe(true);
    expect(startLockTask).toHaveBeenCalledTimes(1);

    // Verify copy / contextmenu is blocked
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true });
    document.dispatchEvent(copyEvent);
    expect(copyEvent.defaultPrevented).toBe(true);

    // Interruption 1: Notification drawer / tab switch (visibilityState hidden)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByText(/Exam Screen Interrupted/i)).toBeInTheDocument();
    expect(screen.getByText(/LOCKDOWN WARNING 1 OF 3/i)).toBeInTheDocument();

    // Tap Re-enter Locked Exam Mode
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    fireEvent.click(screen.getByRole('button', { name: /re-enter locked exam mode/i }));
    expect(screen.queryByText(/Exam Screen Interrupted/i)).not.toBeInTheDocument();

    // Interruption 2 & 3 -> auto-submits with lockdown limit warning
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Lockdown Limit Reached — Assessment Automatically Submitted/i)).toBeInTheDocument();
    expect(stopLockTask).toHaveBeenCalled();
    expect(document.body.classList.contains('exam-lockdown-active')).toBe(false);

    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });

  it('keeps shuffle_questions and shuffle_options disabled even for legacy JSON imports', () => {
    const legacyShuffledJson = JSON.stringify({
      title: 'Ordered Assessment',
      settings: {
        shuffle_questions: true,
        shuffle_options: true,
        allow_partial_credit: true,
        enable_negative_marking: false,
      },
      questions: [
        {
          prompt: 'Q1 prompt',
          type: 'single_choice',
          options: [
            { option_text: 'Alpha', is_correct: true },
            { option_text: 'Beta', is_correct: false },
          ],
        },
        {
          prompt: 'Q2 prompt',
          type: 'single_choice',
          options: [
            { option_text: 'Gamma', is_correct: false },
            { option_text: 'Delta', is_correct: true },
          ],
        },
      ],
    });

    const parsed = validateQuizImport(legacyShuffledJson);
    expect(parsed.valid).toBe(true);
    expect(parsed.data?.settings?.shuffle_questions).toBe(false);
    expect(parsed.data?.settings?.shuffle_options).toBe(false);
    expect(parsed.data?.questions?.map((q) => q.prompt)).toEqual(['Q1 prompt', 'Q2 prompt']);
    expect(parsed.data?.questions?.[0]?.options?.map((o) => o.option_text)).toEqual(['Alpha', 'Beta']);
  });
});
