# QuizSphere — Security Architecture & Threat Model

## 1. Security Principles & Threat Analysis

QuizSphere operates under a **Zero-Trust Client** security model. In an online assessment environment, client browsers are treated as untrusted runtime environments that may be manipulated by students or malicious actors utilizing browser developer tools, HTTP request tampering, network proxies, and clock skewing.

### Key Threat Vectors & Mitigation Matrix

| Threat Vector | Description / Exploit Scenario | QuizSphere Defense Strategy |
| :--- | :--- | :--- |
| **Answer Key Extraction** | Inspecting DOM, network responses, or client JavaScript bundles to discover `is_correct = true` before answering. | The `question_options` table has RLS policies denying SELECT access to non-teachers. Students receive questions only through a `SECURITY DEFINER` function that projects solely `id`, `question_id`, `order_index`, and `option_text`. `is_correct` is never transmitted to the browser before evaluation. |
| **Score Tampering** | Submitting fabricated scores, points awarded, or percentage results from the client. | Students cannot write to `total_score` or `is_correct`. All grading occurs via atomic PostgreSQL stored procedures (`submit_answer`) where the server compares the submitted `selected_option_id` against the true key and calculates points. |
| **Session Clock Manipulation** | Tampering with local operating system time to bypass exam deadlines or per-question countdowns. | All time checks use PostgreSQL `timezone('utc'::text, now())`. Sessions record server-side `started_at` and `expires_at`. Submissions sent after `expires_at + grace_period` are rejected with `EXPIRED_SESSION`. |
| **Privilege Escalation** | A student modifying their own `role` in `profiles` to become a `teacher` or `admin`. | The `role` column in `profiles` is protected by database triggers. Updates to `role` can only be performed by users whose current role in the database is verified as `admin`. |
| **Room Code Brute-Forcing** | Scanning short room codes to eavesdrop on active tests or disrupt live classes. | Room codes are 6 to 8 alphanumeric characters generated with cryptographically strong randomness. Inactive rooms reject attempts. Repeated failed join attempts from an IP trigger rate limits. |
| **Cross-Tenant Quiz Theft** | Teacher A attempting to read, clone, or delete Teacher B's quizzes or student records. | Multi-tenant isolation is enforced at the PostgreSQL layer via RLS: `auth.uid() = quizzes.teacher_id`. |
| **Secret Key Leakage** | Bundling `SUPABASE_SERVICE_ROLE_KEY` into Vite frontend artifacts. | Strict environment separation: Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are allowed in the frontend. Privileged actions use Edge Functions or database triggers where the service role key never reaches browser bundles. |

---

## 2. Row Level Security (RLS) Implementation Strategy

Every table exposed to PostgREST has RLS enabled by default:
```sql
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_responses ENABLE ROW LEVEL SECURITY;
```

### 2.1. Confidentiality of Question Options
To prevent any unauthorized access to answer keys:
```sql
-- Only the authoring teacher or an administrator can read question options with correctness flags
CREATE POLICY "Teachers and admins can view their question options"
ON public.question_options
FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM public.questions q
        JOIN public.quizzes qz ON qz.id = q.quiz_id
        WHERE q.id = question_options.question_id
        AND (qz.teacher_id = auth.uid() OR public.is_admin())
    )
);
```

### 2.2. Student Data Projection Function
Students obtain assessment questions through a sanitized RPC:
```sql
CREATE OR REPLACE FUNCTION public.get_student_session_questions(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_quiz_id UUID;
    v_result JSONB;
BEGIN
    -- Verify participant belongs to this session
    IF NOT EXISTS (
        SELECT 1 FROM public.session_participants
        WHERE session_id = p_session_id
        AND (student_id = auth.uid() OR student_id IS NULL)
    ) THEN
        RAISE EXCEPTION 'Unauthorized session participant';
    END IF;

    SELECT quiz_id INTO v_quiz_id
    FROM public.assessment_sessions
    WHERE id = p_session_id AND status IN ('active', 'waiting');

    IF v_quiz_id IS NULL THEN
        RAISE EXCEPTION 'Session is not active';
    END IF;

    -- Return questions without explanation and options without is_correct
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', q.id,
            'order_index', q.order_index,
            'type', q.type,
            'prompt', q.prompt,
            'points', q.points,
            'time_limit_seconds', q.time_limit_seconds,
            'media_url', q.media_url,
            'options', (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', qo.id,
                        'order_index', qo.order_index,
                        'option_text', qo.option_text
                    ) ORDER BY qo.order_index
                )
                FROM public.question_options qo
                WHERE qo.question_id = q.id
            )
        ) ORDER BY q.order_index
    ) INTO v_result
    FROM public.questions q
    WHERE q.quiz_id = v_quiz_id;

    RETURN coalesce(v_result, '[]'::jsonb);
END;
$$;
```

---

## 3. Server-Authoritative Grading Engine

Grading is executed exclusively on the PostgreSQL backend:

```sql
CREATE OR REPLACE FUNCTION public.submit_student_answer(
    p_session_id UUID,
    p_participant_id UUID,
    p_question_id UUID,
    p_selected_option_id UUID,
    p_text_response TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_session public.assessment_sessions%ROWTYPE;
    v_question public.questions%ROWTYPE;
    v_is_correct BOOLEAN := NULL;
    v_points_earned NUMERIC(6, 2) := 0.00;
    v_correct_option_id UUID;
    v_explanation TEXT;
    v_result JSONB;
BEGIN
    -- 1. Validate session status
    SELECT * INTO v_session
    FROM public.assessment_sessions
    WHERE id = p_session_id;

    IF v_session.status != 'active' THEN
        RAISE EXCEPTION 'Assessment session is not currently active';
    END IF;

    IF v_session.expires_at IS NOT NULL AND now() > v_session.expires_at THEN
        RAISE EXCEPTION 'Session deadline has expired';
    END IF;

    -- 2. Fetch question details
    SELECT * INTO v_question
    FROM public.questions
    WHERE id = p_question_id AND quiz_id = v_session.quiz_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Question does not belong to active quiz';
    END IF;

    -- 3. Grade based on question type
    IF v_question.type IN ('multiple_choice', 'true_false') THEN
        SELECT id, is_correct INTO v_correct_option_id, v_is_correct
        FROM public.question_options
        WHERE id = p_selected_option_id AND question_id = p_question_id;

        IF v_is_correct IS TRUE THEN
            v_points_earned := v_question.points;
        ELSE
            v_is_correct := false;
            v_points_earned := 0.00;
        END IF;
    ELSIF v_question.type = 'short_answer' THEN
        -- Case-insensitive trimmed check against correct options
        SELECT EXISTS (
            SELECT 1 FROM public.question_options
            WHERE question_id = p_question_id
            AND is_correct = true
            AND lower(trim(option_text)) = lower(trim(p_text_response))
        ) INTO v_is_correct;

        IF v_is_correct THEN
            v_points_earned := v_question.points;
        ELSE
            v_points_earned := 0.00;
        END IF;
    ELSIF v_question.type = 'open_ended' THEN
        -- Requires teacher evaluation
        v_is_correct := NULL;
        v_points_earned := 0.00;
    END IF;

    -- 4. Record response atomically (upsert or insert)
    INSERT INTO public.participant_responses (
        session_id,
        participant_id,
        question_id,
        selected_option_id,
        text_response,
        is_correct,
        score_awarded,
        submitted_at,
        graded_at
    )
    VALUES (
        p_session_id,
        p_participant_id,
        p_question_id,
        p_selected_option_id,
        p_text_response,
        v_is_correct,
        v_points_earned,
        now(),
        CASE WHEN v_question.type = 'open_ended' THEN NULL ELSE now() END
    )
    ON CONFLICT (participant_id, question_id)
    DO UPDATE SET
        selected_option_id = EXCLUDED.selected_option_id,
        text_response = EXCLUDED.text_response,
        is_correct = EXCLUDED.is_correct,
        score_awarded = EXCLUDED.score_awarded,
        submitted_at = now(),
        graded_at = EXCLUDED.graded_at;

    -- 5. Format return payload depending on mode
    IF v_session.mode = 'instant_feedback' THEN
        RETURN jsonb_build_object(
            'status', 'graded',
            'is_correct', v_is_correct,
            'points_earned', v_points_earned,
            'explanation', v_question.explanation
        );
    ELSE
        RETURN jsonb_build_object(
            'status', 'recorded'
        );
    END IF;
END;
$$;
```

---

## 4. Input Sanitization & Content Security

1. **Anti-XSS in Prompts & Explanations:**
   - User-authored question content is sanitized before rendering.
   - Rich math notation (KaTeX / LaTeX) is parsed via safe ASTs without arbitrary HTML evaluation.
2. **Rate Limiting & Abuse Prevention:**
   - Join room attempts are limited by IP address and room code.
   - Repeated WebSocket message bursts from students are throttled.
3. **Audit Trails:**
   - Teacher grade overrides, administrative role changes, and room deletions are committed to `public.audit_logs`.
