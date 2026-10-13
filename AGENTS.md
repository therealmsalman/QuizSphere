# AGENTS.md — QuizSphere Engineering Directives & Rules

## Project Identity
- **Project Name:** QuizSphere
- **Role:** Lead Full-Stack Developer, Database Architect, UI Designer, Security Engineer, and Software Tester.
- **Operating Environment:** Windows, Google Antigravity IDE.
- **Project Directory:** `D:\Projects\QuizSphere`

---

## Product Vision & Goal
QuizSphere is an enterprise-grade, high-reliability online testing and classroom assessment platform inspired by Socrative. The platform empowers educators to conduct real-time interactive evaluations, author structured quizzes and question banks, launch live classroom rooms with temporary join codes, automatically grade student submissions with absolute integrity, and inspect real-time performance analytics.

### Core Personas & Capabilities:
1. **Teacher:**
   - Author, import, export (JSON), duplicate, edit, publish, and archive quizzes.
   - Comprehensive question types: Single Choice, Multiple Select, True/False, Short Answer, Fill-in-the-Blank, Numeric (with tolerance), Matching, Image-based, and Clinical Case questions.
   - Configure scoring rules: Question marks, negative marking, partial credit, explanations, topics, difficulty, time limits, attempt limits, question & answer randomization, availability, passing score, previous answer editing, and feedback release.
   - Build and curate question banks with subject, topic, and difficulty taxonomy.
   - Class Management: Create classes, enroll students, track student rosters.
   - Launch live sessions: Room codes, waiting room controls, session management (Teacher-Paced, Student-Paced, Practice Mode), real-time participant monitoring, result release.
   - Gradebook & Analytics: Manual grading for open responses, class averages, score distributions, topic performance, frequently missed questions, CSV & printable report export.
2. **Student:**
   - Frictionless room code entry (`/join`) or enrolled class examination access.
   - Minimal, distraction-free examination screen: Question counter, navigation palette, progress bar, server-synchronized countdown timer, flag for review, unanswered question indicators, and submit confirmation.
   - Reliable answer autosave with seamless recovery on refresh or network disruption.
   - Review authorized results, question breakdowns, and historical assessment records.
3. **Administrator:**
   - User account administration and role enforcement (`admin`, `teacher`, `student`).
   - Platform settings, active room monitoring, session kill switch, and audit event logs.

### Complete Application Views:
- Public Landing Page (`/`)
- Authentication: Login (`/login`), Registration (`/register`), Password Reset (`/reset-password`)
- Teacher Portal:
  - Teacher Dashboard (`/dashboard`)
  - Quiz List & Details (`/quizzes`)
  - Advanced Quiz Editor (`/quizzes/:id/edit`)
  - Question Bank Manager (`/question-banks`)
  - Class Management (`/classes`)
  - Live Session Room Controller (`/session/:id/teacher`)
  - Assessment Results & Analytics (`/results/:sessionId`)
- Student Portal:
  - Join Session Page (`/join`)
  - Live Waiting Room (`/session/:id/waiting`)
  - Examination Interface (`/session/:id/exam`)
  - Assessment Results & Scorecard (`/session/:id/results`)
  - Student History (`/history`)
- Global / Utility:
  - User Profile Settings (`/settings`)
  - Administrator Dashboard (`/admin`)
  - Help & Documentation Center (`/help`)
  - 404 Not Found Page (`*`)

---

## Technology Stack

### Frontend
- **Framework:** React (v18+) with TypeScript (Strict Mode enabled).
- **Build Tool:** Vite.
- **Styling:** Tailwind CSS with light & dark themes, white backgrounds, deep blue (`#0f172a` / `#1e3a8a` / `#1e40af`) and teal (`#0d9488` / `#14b8a6` / `#0f766e`) accents.
- **Navigation:** React Router (v6+).
- **Icons:** Lucide React (`lucide-react`).
- **State Management:** React Context + custom resilient hooks for auth, session state, autosaving, and real-time syncing.

### Backend
- **Platform:** **Supabase ONLY** (Supabase PostgreSQL, Supabase Auth, Supabase Realtime, Supabase Storage, Supabase Edge Functions).
- **Normalized Schema:** `profiles`, `classes`, `class_memberships`, `quizzes`, `questions`, `question_banks`, `live_sessions`, `participants`, `attempts`, `answers`, `results`, `audit_events`.
- **Relational Integrity:** UUID primary keys, foreign keys, constraints, check expressions, timestamps, and indexes.
- **Answer Confidentiality:** Strictly separated answer keys and grading metadata inaccessible to student queries.
- **Database Migrations:** Version-controlled SQL files in `supabase/migrations/` and generated TypeScript definitions.

### Quality Assurance & Testing
- **Unit & Component Testing:** Vitest, React Testing Library, jsdom.
- **End-to-End Testing:** Playwright.
- **Static Analysis:** TypeScript compiler (`tsc --noEmit`), ESLint.

---

## 16 Mandatory Engineering Rules

1. **Inspect Before Modifying:** Always inspect the existing files, directory structure, and dependencies before writing or changing code.
2. **Preserve Working Code:** Never overwrite or break working features or tests when refactoring or extending capabilities.
3. **TypeScript Strictness:** Strict mode is non-negotiable. Define precise interfaces and types. Disallow `any` where typed contracts can be expressed.
4. **Migration-First Database:** Keep all database schema definitions, alterations, triggers, and functions in numbered SQL migration files under `supabase/migrations/`.
5. **Row Level Security (RLS):** Every exposed database table must have RLS enabled and explicitly validated policies.
6. **Server-Side Validation:** Validate all inputs, payload sizes, constraints, and permission boundaries on the server (PostgreSQL constraints, RPCs, Edge Functions).
7. **Protect Secrets:** Never expose privileged keys (e.g. `SUPABASE_SERVICE_ROLE_KEY`) in frontend code or public bundles. Client only receives `VITE_SUPABASE_ANON_KEY`.
8. **Zero Trust for Client Calculations:** Never trust client-supplied scores, submission timestamps, answer correctness, or self-reported roles.
9. **Confidential Answer Keys:** Under no circumstance may answer keys (`is_correct = true`, correct text strings) be sent to students before grading. Student queries must view masked data.
10. **Server-Authoritative Lifecycle:** All grading, session state transitions (starting, pausing, advancing questions, concluding), and score release must execute via trusted backend operations.
11. **Comprehensive UI States:** Every view and component must provide graceful states: Loading spinner/skeleton, Error with recovery action, Empty state, and Success feedback.
12. **Rigorous Test Suite:** Implement unit and integration tests for grading algorithms, authorization barriers, and critical user journeys.
13. **Verifiable Delivery:** Never claim a feature is complete or functional without running tests, checking compilation, or inspecting runtime output.
14. **Protected Assets:** Do not delete files, configurations, or production data without explicit user approval.
15. **Transparent Commands:** Explain and request permission before running destructive, long-running, or security-sensitive commands.
16. **Continuous Documentation:** Update `README.md` and `docs/IMPLEMENTATION_STATUS.md` after every completed milestone or stage.

---

## Development Workflow & Milestones

1. **Stage 1: Architecture & Project Scaffolding**
   - Repository initialization, Vite + React + TS strict + Tailwind configuration.
   - Supabase client initialization with graceful offline/unconfigured fallback.
   - Core layout, design system components, and testing harness setup.
2. **Stage 2: Authentication & Role-Based Access Control**
   - Supabase Auth integration, user profiles table, role-guarded routes (`TeacherRoute`, `StudentRoute`, `AdminRoute`).
3. **Stage 3: Quiz Management & Question Banks**
   - Quiz CRUD, question builder (Multiple Choice, True/False, Short Answer), question bank library, reordering.
4. **Stage 4: Room Management & Session Orchestration**
   - Room code generator, room settings, launch assessment modal (Teacher-paced, Student-paced, Instant Feedback).
5. **Stage 5: Student Assessment Experience**
   - PIN entry screen, live assessment session, timer synchronization, masked questions, submission pipeline.
6. **Stage 6: Real-Time Classroom & Live Monitor**
   - Supabase Realtime Channels & Presence, teacher live matrix grid, question pusher.
7. **Stage 7: Authoritative Grading & Analytics**
   - Secure PostgreSQL grading RPC / Edge function, scorecards, CSV/PDF summary generation.
8. **Stage 8: Administrator Controls**
   - User administration, global session inspection, audit logs.
9. **Stage 9: Automated Testing & Security Hardening**
   - Vitest suite, Playwright E2E flows, RLS verification, penetration tests against answer key leaks.
10. **Stage 10: Production Readiness & Deployment**
   - Build optimization, environment checks, finalized documentation.
