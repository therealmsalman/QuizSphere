# QuizSphere — System Architecture Document

## 1. Executive Overview

QuizSphere is an event-driven, real-time assessment platform inspired by Socrative. It is engineered with a strict client-server decoupling where the frontend executes as a responsive Single Page Application (SPA) built with React, TypeScript, and Tailwind CSS, and the backend is exclusively powered by Supabase (PostgreSQL, Supabase Auth, Supabase Realtime, Supabase Storage, and Supabase Edge Functions).

The core technical challenge is ensuring **absolute assessment integrity** while delivering **sub-second real-time responsiveness** during live classroom sessions with dozens or hundreds of concurrent students.

---

## 2. High-Level Architecture Diagram

```
+---------------------------------------------------------------------------------------+
|                                    CLIENT TIER                                        |
|                                                                                       |
|   +-----------------------+   +-----------------------+   +-----------------------+   |
|   |    Teacher Portal     |   |    Student Portal     |   |      Admin Panel      |   |
|   |  - Quiz Builder       |   |  - Room PIN Join      |   |  - User Management    |   |
|   |  - Room Manager       |   |  - Live Question View |   |  - Session Monitor    |   |
|   |  - Live Monitor Matrix|   |  - Submission Engine  |   |  - Audit Log Viewer   |   |
|   |  - Analytics & Export |   |  - Scorecard / Results|   |                       |   |
|   +-----------+-----------+   +-----------+-----------+   +-----------+-----------+   |
|               |                           |                           |               |
|               +---------------------------+---------------------------+               |
|                                           |                                           |
|                  +------------------------v-------------------------+                 |
|                  |     Core Application Services & State Layers     |                 |
|                  |  - Auth Context & RBAC Guards                   |                 |
|                  |  - Realtime Channel Manager (Presence/Broadcast)|                 |
|                  |  - Assessment Session State Machine              |                 |
|                  |  - Supabase Client (Anon Key with JWT Bearer)   |                 |
|                  +------------------------+-------------------------+                 |
+-------------------------------------------|-------------------------------------------+
                                            | HTTPS / WSS
                                            v
+---------------------------------------------------------------------------------------+
|                                   SUPABASE BACKEND                                    |
|                                                                                       |
|   +-------------------------------------------------------------------------------+   |
|   | Supabase Auth                                                                 |   |
|   | - JWT Issuance & Verification                                                 |   |
|   | - Role Claims / User Identity                                                 |   |
|   +-------------------------------------------------------------------------------+   |
|                                                                                       |
|   +---------------------------------------+   +-----------------------------------+   |
|   | PostgreSQL Database                   |   | Supabase Realtime Engine          |   |
|   | - Relational Schema with Constraints  |   | - WebSocket Channel multiplexing  |   |
|   | - Row Level Security (RLS) Policies   |   | - Presence tracking (connected)   |   |
|   | - Security Definer RPCs (Grading)     |   | - Broadcast (question step events)|   |
|   | - Event Triggers & Audit Records      |   | - Postgres Changes Replication    |   |
|   +-------------------+-------------------+   +-------------------+---------------+   |
|                       ^                                           ^                   |
|                       |                                           |                   |
|   +-------------------+-------------------------------------------+---------------+   |
|   | Supabase Edge Functions (Deno / TypeScript)                                   |   |
|   | - Session Termination & Report Generation (CSV / PDF)                         |   |
|   | - Advanced Analytics Aggregation                                              |   |
|   | - Automated Anti-Cheat / Out-of-bounds Verification                           |   |
|   +-------------------------------------------------------------------------------+   |
+---------------------------------------------------------------------------------------+
```

---

## 3. Core Subsystems

### 3.1. Authentication & Role-Based Access Control (RBAC)
- **Roles:**
  - `admin`: Global access to users, all rooms, logs, system configurations.
  - `teacher`: Ownership of personal quizzes, question banks, rooms, sessions, and student gradebooks.
  - `student`: Access to join authorized rooms, receive unmasked active questions, submit responses, view granted scores.
- **Role Storage & Verification:**
  - Roles are maintained in a dedicated public table `profiles` linked one-to-one with `auth.users(id)`.
  - Roles are checked via Row Level Security (RLS) helper functions (`auth.role_is('teacher')`, `auth.uid() = profile.id`) and synced into JWT app metadata via database triggers.
  - Client-side routes are wrapped with `<RequireAuth role="teacher" />` components; however, database RLS and server RPCs serve as the definitive security boundary.

### 3.2. Quiz & Question Bank Engine
- **Quiz Domain Model:**
  - A Quiz contains metadata (title, category, tags, passing grade, time limit) and an ordered list of Questions.
  - Question types supported:
    1. `multiple_choice`: Single or multi-select options.
    2. `true_false`: Binary evaluation.
    3. `short_answer`: Case-insensitive or regex text matching.
    4. `open_ended`: Qualitative response requiring teacher evaluation.
  - Questions can be saved to or imported from reusable **Question Banks** categorized by subject and grade level.
- **Question Masking Mechanism:**
  - Teachers query raw tables (`questions`, `question_options`) with full access to `is_correct` and `explanation`.
  - Students **never** query `question_options` directly. Instead, students interact via a `SECURITY DEFINER` function `get_active_question()` which omits `is_correct` and internal explanations until the teacher releases results.

### 3.3. Live Assessment Session State Machine
Each live assessment runs inside an allocated **Room** identified by an uppercase alphanumeric code (e.g. `QUIZ89`).

#### Assessment Modes:
1. **Teacher-Paced:**
   - Teacher controls the current question index (`current_question_index`).
   - Advancing the question broadcasts a `STEP_QUESTION` event over the Realtime channel.
   - Students cannot advance ahead of the teacher.
2. **Student-Paced:**
   - Students receive the question set (without answer keys) and advance at their individual speed.
   - An optional total countdown timer or per-question timer is enforced both on the client and server.
3. **Instant Feedback:**
   - Student submits an answer to question $N$.
   - The server immediately validates the submission, stores the result, and returns the correctness flag and pedagogical explanation for question $N$ before the student moves to $N+1$.

#### Session States:
```
[ WAITING_ROOM ] ---> [ ACTIVE / IN_PROGRESS ] <---> [ PAUSED ]
                               |
                               v
                         [ COMPLETED ]
                               |
                               v
                        [ ARCHIVED / REPORTED ]
```

### 3.4. Real-Time Telemetry & Presence Architecture
- **Room Channel:** Each active session listens to `room:{room_code}`.
- **Presence:** When a student enters a room, their presence state (`participant_id`, `name`, `current_question`, `status: 'active' | 'disconnected'`) is tracked.
- **Live Teacher Matrix:**
  - The teacher dashboard subscribes to database changes on `participant_responses` scoped to `session_id`.
  - Submissions update a live matrix grid in real-time, displaying green (correct), red (incorrect), yellow (pending manual review), or grey (unanswered) cells for each student.

### 3.5. Secure Grading Engine
- **Client Submission:** The student sends `{ session_id, participant_id, question_id, response_data }`.
- **Database Function (`submit_student_response`):**
  1. Validates that the session is `active` and not expired.
  2. Confirms the participant belongs to the session.
  3. Checks whether a response has already been recorded (prevents duplicate submissions unless configured).
  4. Fetches the true answer key securely inside PostgreSQL.
  5. Computes `is_correct` and `points_earned`.
  6. Stores the response record atomically.
  7. In `instant_feedback` mode, returns `{ is_correct, explanation, score }`. In other modes, returns `{ status: 'received' }`.

---

## 4. Frontend Application Structure

```
D:\Projects\QuizSphere\
├── src/
│   ├── assets/             # Brand logos, icons, static assets
│   ├── components/         # Reusable UI component library
│   │   ├── common/         # Button, Input, Modal, Badge, Card, Spinner, EmptyState
│   │   ├── layout/         # Navbar, Sidebar, Footer, AppLayout, AuthLayout
│   │   ├── quiz/           # QuestionEditor, OptionList, QuizCard, BankSelector
│   │   ├── live/           # LiveMatrix, QuestionPusher, Leaderboard, PresenceList
│   │   └── student/        # QuestionCard, TimerDisplay, PINEntry, Scorecard
│   ├── context/            # React Contexts (AuthContext, LiveRoomContext, ThemeContext)
│   ├── hooks/              # Custom hooks (useAuth, useRealtimeRoom, useQuiz, useCountdown)
│   ├── lib/                # Supabase client singleton, formatting utilities, constants
│   ├── pages/              # Route views
│   │   ├── auth/           # Login, Register, ResetPassword, Profile
│   │   ├── teacher/        # Dashboard, QuizList, QuizBuilder, QuestionBank, LiveSession, Reports
│   │   ├── student/        # JoinRoom, AssessmentArena, FeedbackView, StudentResults
│   │   ├── admin/          # AdminDashboard, UserManagement, SystemAudit
│   │   └── NotFound.tsx
│   ├── routes/             # AppRoutes, RoleGuards (RequireRole, ProtectedRoute)
│   ├── services/           # Supabase API abstraction services (quizzes, rooms, sessions, responses)
│   ├── types/              # TypeScript definitions (database schema models, DTOs, UI types)
│   ├── App.tsx             # Root component with providers
│   ├── main.tsx            # Application entry point
│   └── index.css           # Tailwind base styles and theme tokens
├── supabase/
│   ├── functions/          # Supabase Edge Functions (reports, webhooks, admin)
│   └── migrations/         # Numbered SQL migration files
├── tests/
│   ├── unit/               # Vitest unit tests (grading logic, helpers, hooks)
│   ├── components/         # Component tests via React Testing Library
│   └── e2e/                # Playwright end-to-end integration flows
├── docs/                   # Architectural, database, security, and roadmap specs
├── AGENTS.md               # Engineering guidelines & agent directives
├── package.json
├── tailwind.config.js
├── tsconfig.json
├── vite.config.ts
└── README.md
```

---

## 5. Technology Standards & Code Conventions

1. **Strict TypeScript:** No implicit `any`. Strict null checks enabled. Generics used for data fetching abstractions.
2. **Component Architecture:** Functional components with React hooks. Separation of presentation and stateful logic.
3. **Accessibility (a11y):** Keyboard navigable quiz options, ARIA attributes for live score updates and screen reader compatibility.
4. **Performance:** Virtualized lists for large question banks and class rosters exceeding 100 students; debounced auto-save during quiz creation.
