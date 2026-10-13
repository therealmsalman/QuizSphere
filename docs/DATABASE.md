# QuizSphere — Database Design & Schema Specification

## 1. Relational Entity Overview

QuizSphere's database is modeled in PostgreSQL on Supabase. It strictly utilizes Row Level Security (RLS) policies, foreign key cascades, unique constraints, check constraints, and custom PostgreSQL stored procedures (`SECURITY DEFINER` functions).

```mermaid
erDiagram
    PROFILES ||--o{ CLASSES : "teachers create"
    PROFILES ||--o{ CLASS_MEMBERSHIPS : "students join"
    CLASSES ||--o{ CLASS_MEMBERSHIPS : "enrolls"
    PROFILES ||--o{ QUIZZES : "authors"
    PROFILES ||--o{ QUESTION_BANKS : "curates"
    CLASSES ||--o{ QUIZZES : "assigned to"
    QUIZZES ||--o{ QUESTIONS : "contains"
    QUESTIONS ||--o{ QUESTION_OPTIONS : "confidential choices"
    QUESTION_BANKS ||--o{ BANK_QUESTIONS : "stores"
    PROFILES ||--o{ LIVE_SESSIONS : "hosts"
    QUIZZES ||--o{ LIVE_SESSIONS : "executed in"
    CLASSES ||--o{ LIVE_SESSIONS : "associated with"
    LIVE_SESSIONS ||--o{ PARTICIPANTS : "joins"
    PARTICIPANTS ||--o{ ATTEMPTS : "undertakes"
    ATTEMPTS ||--o{ ANSWERS : "records"
    ATTEMPTS ||--o{ RESULTS : "computed into"
    PROFILES ||--o{ AUDIT_EVENTS : "triggers"
```

---

## 2. Enumerations & Data Types

```sql
-- Role types for platform users
CREATE TYPE user_role AS ENUM ('admin', 'teacher', 'student');

-- Comprehensive supported question types
CREATE TYPE question_type AS ENUM (
    'single_choice',
    'multiple_select',
    'true_false',
    'short_answer',
    'fill_in_the_blank',
    'numeric',
    'matching',
    'image_based',
    'clinical_case'
);

-- Assessment delivery modes
CREATE TYPE session_mode AS ENUM (
    'teacher_paced',
    'student_paced',
    'practice'
);

-- Assessment session statuses
CREATE TYPE session_status AS ENUM (
    'waiting',
    'active',
    'paused',
    'completed',
    'archived'
);

-- Attempt status
CREATE TYPE attempt_status AS ENUM (
    'in_progress',
    'submitted',
    'graded',
    'timed_out',
    'abandoned'
);
```

---

## 3. Table Definitions

### 3.1. `profiles`
Extends `auth.users` with application metadata and roles.
```sql
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    avatar_url TEXT,
    role user_role NOT NULL DEFAULT 'student',
    school_or_institution TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

### 3.2. `classes` & `class_memberships`
Institutional roster management.
```sql
CREATE TABLE public.classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    section VARCHAR(100),
    join_code VARCHAR(10) UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE public.class_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    CONSTRAINT unique_student_class UNIQUE(class_id, student_id)
);
```

### 3.3. `quizzes`
Stores assessment definitions created by educators.
```sql
CREATE TABLE public.quizzes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    topic VARCHAR(100),
    difficulty VARCHAR(50) DEFAULT 'medium',
    is_published BOOLEAN NOT NULL DEFAULT false,
    time_limit_minutes INTEGER CHECK (time_limit_minutes IS NULL OR time_limit_minutes > 0),
    attempt_limit INTEGER DEFAULT 1 CHECK (attempt_limit > 0),
    passing_score NUMERIC(6, 2) DEFAULT 60.00 CHECK (passing_score >= 0),
    allow_previous_editing BOOLEAN NOT NULL DEFAULT true,
    feedback_release VARCHAR(50) NOT NULL DEFAULT 'immediate_score', -- immediate_score, post_exam, manual_release
    settings JSONB NOT NULL DEFAULT '{
        "shuffle_questions": false,
        "shuffle_options": false,
        "allow_partial_credit": true,
        "enable_negative_marking": false
    }'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

### 3.4. `questions`
Individual assessment items associated with a quiz. Supports all 9 question types.
```sql
CREATE TABLE public.questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    type question_type NOT NULL,
    prompt TEXT NOT NULL,
    clinical_scenario TEXT, -- Case context for clinical_case questions
    explanation TEXT,       -- Pedagogical rationale
    marks NUMERIC(6, 2) NOT NULL DEFAULT 1.00 CHECK (marks >= 0),
    negative_marks NUMERIC(6, 2) NOT NULL DEFAULT 0.00 CHECK (negative_marks >= 0),
    allow_partial_credit BOOLEAN NOT NULL DEFAULT false,
    time_limit_seconds INTEGER CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
    media_url TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb, -- e.g. numeric tolerance, matching pairs left items
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_quiz_order UNIQUE(quiz_id, order_index)
);
```

### 3.5. `question_options` & `question_grading_keys`
Options and confidential grading keys. **Confidential data strictly shielded from students.**
```sql
-- Client selectable options (e.g. choices, matching right items)
CREATE TABLE public.question_options (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    option_text TEXT NOT NULL,
    media_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_question_option_order UNIQUE(question_id, order_index)
);

-- Master grading keys (isolated from student PostgREST queries)
CREATE TABLE public.question_grading_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_id UUID NOT NULL UNIQUE REFERENCES public.questions(id) ON DELETE CASCADE,
    correct_option_ids UUID[] DEFAULT '{}',
    accepted_text_answers TEXT[] DEFAULT '{}',
    numeric_target NUMERIC(12, 4),
    numeric_tolerance NUMERIC(12, 4) DEFAULT 0.0,
    matching_pairs JSONB DEFAULT '[]'::jsonb, -- Array of { "left_id": str, "right_option_id": str }
    grading_rubric TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

### 3.6. `question_banks` & `bank_questions`
Teacher-curated libraries of reusable questions.
```sql
CREATE TABLE public.question_banks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    subject VARCHAR(100),
    topic VARCHAR(100),
    difficulty VARCHAR(50) DEFAULT 'medium',
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE public.bank_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bank_id UUID NOT NULL REFERENCES public.question_banks(id) ON DELETE CASCADE,
    type question_type NOT NULL,
    prompt TEXT NOT NULL,
    clinical_scenario TEXT,
    explanation TEXT,
    marks NUMERIC(6, 2) NOT NULL DEFAULT 1.00,
    negative_marks NUMERIC(6, 2) NOT NULL DEFAULT 0.00,
    allow_partial_credit BOOLEAN NOT NULL DEFAULT false,
    options JSONB NOT NULL DEFAULT '[]'::jsonb,
    grading_key JSONB NOT NULL DEFAULT '{}'::jsonb,
    tags TEXT[] DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

### 3.7. `live_sessions` & `participants`
Live session rooms with room codes.
```sql
CREATE TABLE public.live_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_code VARCHAR(10) NOT NULL UNIQUE,
    teacher_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE RESTRICT,
    class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
    mode session_mode NOT NULL DEFAULT 'student_paced',
    status session_status NOT NULL DEFAULT 'waiting',
    current_question_index INTEGER NOT NULL DEFAULT 0,
    allow_guest_join BOOLEAN NOT NULL DEFAULT true,
    require_waiting_room BOOLEAN NOT NULL DEFAULT false,
    is_locked BOOLEAN NOT NULL DEFAULT false,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE public.participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES public.live_sessions(id) ON DELETE CASCADE,
    student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    student_name VARCHAR(150) NOT NULL,
    is_approved BOOLEAN NOT NULL DEFAULT true, -- waiting room approval
    joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_ping_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_session_student UNIQUE (session_id, student_id)
);
```

### 3.8. `attempts`, `answers` & `results`
Student examination attempts, individual answers, and verified results.
```sql
CREATE TABLE public.attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID REFERENCES public.live_sessions(id) ON DELETE CASCADE,
    quiz_id UUID NOT NULL REFERENCES public.quizzes(id) ON DELETE RESTRICT,
    participant_id UUID REFERENCES public.participants(id) ON DELETE SET NULL,
    student_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    status attempt_status NOT NULL DEFAULT 'in_progress',
    started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    submitted_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    CONSTRAINT unique_participant_attempt UNIQUE (session_id, participant_id, attempt_number)
);

CREATE TABLE public.answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
    question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
    selected_option_ids UUID[] DEFAULT '{}',
    text_response TEXT,
    matching_pairs JSONB DEFAULT '[]'::jsonb,
    is_flagged_for_review BOOLEAN NOT NULL DEFAULT false,
    is_correct BOOLEAN, -- Computed on server
    is_partial BOOLEAN DEFAULT false,
    score_awarded NUMERIC(6, 2) DEFAULT 0.00,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    graded_at TIMESTAMPTZ,
    manual_feedback TEXT,
    CONSTRAINT unique_attempt_question UNIQUE (attempt_id, question_id)
);

CREATE TABLE public.results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    attempt_id UUID NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
    total_score NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    max_possible_score NUMERIC(8, 2) NOT NULL DEFAULT 0.00,
    percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    correct_count INTEGER NOT NULL DEFAULT 0,
    incorrect_count INTEGER NOT NULL DEFAULT 0,
    unanswered_count INTEGER NOT NULL DEFAULT 0,
    passed BOOLEAN NOT NULL DEFAULT false,
    is_released_to_student BOOLEAN NOT NULL DEFAULT false,
    released_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

### 3.9. `audit_events`
Security, integrity, and administrative activity records.
```sql
CREATE TABLE public.audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    event_type VARCHAR(100) NOT NULL,
    entity_name VARCHAR(100) NOT NULL,
    entity_id UUID,
    payload JSONB DEFAULT '{}'::jsonb,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);
```

---

## 4. Row Level Security (RLS) Matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
| :--- | :--- | :--- | :--- | :--- |
| `profiles` | Authenticated user (self) & Admin | System Auth Trigger | Owner or Admin | Admin only |
| `classes` | Class teacher, enrolled students, Admin | Teacher | Teacher (owner) | Teacher (owner) |
| `class_memberships` | Class teacher, member student, Admin | Student (via code) or Teacher | Teacher | Teacher or Student (unenroll) |
| `quizzes` | Teacher (owner), Admin, or published to enrolled students | Teacher | Teacher (owner) & Admin | Teacher (owner) & Admin |
| `questions` | Teacher (owner) & Admin. *(Students via sanitized RPC)* | Teacher (owner) | Teacher (owner) | Teacher (owner) |
| `question_options`| Teacher (owner) & Admin. *(Students view option text only via RPC)* | Teacher (owner) | Teacher (owner) | Teacher (owner) |
| `question_grading_keys` | Teacher (owner) & Admin. **Blocked for Students** | Teacher (owner) | Teacher (owner) | Teacher (owner) |
| `question_banks` | Teacher (owner) & Admin | Teacher | Teacher (owner) | Teacher (owner) |
| `live_sessions` | Teacher (owner), Admin, active participants by code | Teacher | Teacher (owner) | Teacher (owner) |
| `participants` | Teacher (owner), Admin, self | Self (via join RPC) | Teacher / Self | Teacher / Admin |
| `attempts` | Teacher (owner), Admin, self (student) | Self (via start RPC)| Self (autosave/submit) | Teacher / Admin |
| `answers` | Teacher (owner), Admin, self (student) | Self (via save RPC) | Self / Teacher (grade override) | Teacher / Admin |
| `results` | Teacher (owner), Admin, self (if released) | Server grading RPC only | Teacher (re-grade) | Teacher / Admin |
| `audit_events` | Admin only | System / Trigger only | No updates allowed | Admin only |

---

## 5. Critical Stored Procedures & Server Functions

1. **`get_student_session_questions(p_session_id UUID)`:**
   Returns the questions for the current session with options stripped of `is_correct` and `explanation`.
2. **`join_room(p_room_code TEXT, p_student_name TEXT)`:**
   Validates room code, ensures session is active and not locked, creates or resumes `session_participants` record.
3. **`submit_answer(p_session_id UUID, p_question_id UUID, p_selected_option_id UUID, p_text_response TEXT)`:**
   Validates session status and time limits, grades multiple choice / true-false items against actual keys on the server, calculates score, updates participant tally, and returns feedback according to session mode.
4. **`finish_session(p_session_id UUID)`:**
   Ends session, computes final totals, flags missing questions as 0, updates session status to `completed`.
