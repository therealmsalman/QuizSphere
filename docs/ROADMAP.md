# QuizSphere — Implementation Roadmap & Development Stages

This roadmap outlines the engineering stages for QuizSphere. In accordance with Rule 13 ("Never claim a feature works without verifying it"), each stage has strict **Verification Checkpoints** that must pass before advancing to the subsequent stage.

---

## Stage 1: Foundation, Toolchain & Architecture Scaffolding
- **Objectives:**
  - Initialize Vite + React (TypeScript Strict Mode) at `D:\Projects\QuizSphere`.
  - Configure Tailwind CSS, React Router v6, Lucide React, and Vitest / RTL testing harness.
  - Setup modular application directory structure (`src/components`, `src/pages`, `src/hooks`, `src/services`, `src/context`, `src/types`, `src/lib`).
  - Configure Supabase client singleton with graceful configuration check & mock/offline fallback strategy.
  - Initialize database migration structure under `supabase/migrations/`.
- **Verification Checkpoint:**
  - `npm run build` succeeds with zero TypeScript errors under strict mode.
  - `npm run test` executes base test suite cleanly.
  - Development server runs and displays the QuizSphere brand layout with healthy state detection.

---

## Stage 2: Authentication, Role Management & Navigation Guards
- **Objectives:**
  - Setup Supabase Auth integration (`useAuth` hook, `AuthContext`).
  - Implement profiles synchronization (`profiles` table trigger).
  - Create Role-Guarded Route wrappers (`<ProtectedRoute>`, `<TeacherRoute>`, `<StudentRoute>`, `<AdminRoute>`).
  - Auth UI: Sign In, Sign Up, Role Selection (Teacher / Student), Password Reset, User Profile Editor.
  - Graceful fallback: If Supabase credentials are empty, inform the user clearly with configuration instructions and enable a development mock toggle.
- **Verification Checkpoint:**
  - Unit tests for `useAuth` state transitions and permission evaluators.
  - Route guards prevent unauthorized cross-role navigation.
  - Profile state preserves role integrity across sessions.

---

## Stage 3: Quiz Builder & Reusable Question Banks
- **Objectives:**
  - Database migrations for `quizzes`, `questions`, and `question_options`.
  - Quiz Manager view: Listing, search, filtering by tags, duplicate quiz, delete with confirmation.
  - Interactive Quiz Builder:
    - Quiz metadata settings (title, description, category, passing percentage, time limits, shuffle settings).
    - Question items: Multiple Choice (with variable options), True/False, Short Answer, Open Ended.
    - Drag-and-drop or up/down question reordering.
    - Points allocation and pedagogical explanations.
    - Media attachments (image uploads to Supabase Storage).
  - Question Banks:
    - Create/manage question banks.
    - Import questions from bank into quiz; export quiz questions into bank.
- **Verification Checkpoint:**
  - Unit tests for quiz validation rules (e.g., at least one correct option for MC, non-empty prompts).
  - Component tests for Question Editor adding/removing choices.
  - SQL migration executes cleanly without schema or foreign key errors.

---

## Stage 4: Virtual Classrooms & Assessment Session Orchestration
- **Objectives:**
  - Database migrations for `rooms` and `assessment_sessions`.
  - Room management dashboard for teachers:
    - Room code allocation (e.g. `MATH101`, `BIO402`).
    - Room settings: Require student sign-in vs. allow guest names, room lock.
  - Launch Assessment Wizard:
    - Select quiz.
    - Select delivery mode: *Teacher-Paced*, *Student-Paced*, or *Instant Feedback*.
    - Configure session limits (countdown timer, randomize questions).
    - Activate room session.
- **Verification Checkpoint:**
  - Stored procedures generate collision-free room codes.
  - Assessment session transition state tests (`waiting` -> `active` -> `paused` -> `completed`).

---

## Stage 5: Student Assessment Arena
- **Objectives:**
  - Frictionless PIN entry screen (`/join`):
    - Enter room code and student name (or automatic recognition if logged in).
    - Validation via `join_room` RPC.
  - Waiting Room view when session is waiting for teacher to start.
  - Assessment Arena view:
    - Clean, responsive, distraction-free test interface.
    - Sanitized question rendering (answer keys strictly omitted).
    - Synchronized timer with local countdown and server deadline reconciliation.
    - Instant Feedback mode: Immediate correctness and explanation modal/inline card.
    - Student-Paced mode: Navigation bar, flag questions for review, question jump.
    - Teacher-Paced mode: Automatic lock when teacher pauses or advances.
  - Submission confirmation and final scorecard review (if permitted by teacher settings).
- **Verification Checkpoint:**
  - Network inspector verification: zero exposure of `is_correct` in student payloads.
  - Local storage resilience: student can refresh page and restore in-progress answers without data loss.

---

## Stage 6: Real-Time Classroom Monitor & Live Matrix
- **Objectives:**
  - Supabase Realtime channel integration (`room:{code}`):
    - Realtime Presence: Track online/offline status of connected students.
    - Broadcast events: `SESSION_START`, `SESSION_PAUSE`, `STEP_QUESTION`, `SESSION_FINISH`.
    - Postgres Changes: Teacher receives instant updates as students submit answers.
  - Live Teacher Matrix Dashboard:
    - Socrative-style 2D grid: Rows = Students, Columns = Questions.
    - Cell status: Green (Correct), Red (Incorrect), Yellow (Needs Review), Grey (Unanswered), Blue (Currently Viewing).
    - Teacher controls: "Show/Hide Names", "Show/Hide Answers", "Advance Question", "End Activity".
    - Live Class Performance metric (% class accuracy per question).
- **Verification Checkpoint:**
  - Realtime synchronization test between two browser windows (Teacher and Student).
  - Teacher advancing question updates all connected student screens in < 500ms.

---

## Stage 7: Authoritative Grading Engine, Analytics & Reporting
- **Objectives:**
  - Secure PostgreSQL grading RPC (`submit_student_answer`) handling single and multi-type grading.
  - Calculation of participant aggregate scores, percentages, and class averages.
  - Manual teacher grading interface for open-ended questions.
  - Analytics & Reports view:
    - Question breakdown: Item difficulty index, most common incorrect choices.
    - Individual student scorecard.
    - Export reports to CSV and printable summary sheet.
- **Verification Checkpoint:**
  - Grading unit tests with edge cases (empty strings, whitespace trimming, case-insensitivity, negative points prevention).
  - Verification that student clients cannot forge `is_correct` or `score_awarded`.

---

## Stage 8: Administrator Controls & Audit Logging
- **Objectives:**
  - Administrator portal (`/admin`):
    - User list, role changes (elevate to teacher, demote, deactivate).
    - Active rooms inspection and emergency session termination.
    - System health stats: Total quizzes, active sessions, concurrent participants.
    - Audit log viewer for security-relevant events.
- **Verification Checkpoint:**
  - Non-admin users are strictly blocked at both UI and PostgreSQL RLS levels.
  - Role modifications correctly logged in `audit_logs`.

---

## Stage 9: Comprehensive Test Suite & Security Hardening
- **Objectives:**
  - Vitest unit tests: 100% coverage on core grading and validation logic.
  - React Testing Library component tests: Quiz Builder, Live Matrix, Student Arena.
  - Playwright E2E tests:
    - Teacher signs in -> creates quiz -> launches room.
    - Student joins via PIN -> answers questions -> receives scorecard.
    - Teacher observes live matrix updates and ends session.
  - Security Penetration verification:
    - Direct API requests attempting to query `question_options` as student role.
    - Direct attempts to write to `participant_responses.score_awarded`.
- **Verification Checkpoint:**
  - All automated test suites pass cleanly.
  - Security audit checklist verified.

---

## Stage 10: Production Readiness & Handover
- **Objectives:**
  - Production build optimization (chunk splitting, asset compression).
  - Supabase deployment guide (migration instructions, environment variable setup).
  - Final documentation update in `README.md` and `docs/IMPLEMENTATION_STATUS.md`.
- **Verification Checkpoint:**
  - Zero build warnings.
  - Clear, reproducible setup steps for end users.
