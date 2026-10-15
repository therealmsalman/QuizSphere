# QuizSphere — Production Deployment & Operations Guide

This guide provides end-to-end instructions for deploying, configuring, and operating **QuizSphere** in production using Supabase PostgreSQL, Supabase Auth, Supabase Storage, and Supabase Edge Functions.

---

## 1. Architecture & Security Foundations

- **Frontend:** React 18 SPA (Vite + TypeScript + Tailwind CSS), client routing via React Router v6.
- **Backend:** **Supabase Only**.
  - Database: PostgreSQL 15+ with Row Level Security (RLS) on all exposed tables.
  - Storage: Supabase Storage bucket `quiz-assets` for diagnostic images.
  - Auth: Supabase Auth with metadata synchronization triggers.
  - Realtime: Postgres change streams and presence channels (`room:{PIN}`).
  - Edge Functions: Headless server-side grading and audit event ingestion.
- **Zero-Trust Model:**
  - Browser runtime is strictly untrusted.
  - Answer keys and option correctness flags (`is_correct`) are segregated from client PostgREST queries.
  - All grading, score calculations, time deadlines, and role assignments are enforced authoritatively by PostgreSQL stored procedures.

---

## 2. Prerequisites & Environment Setup

1. **System Requirements:**
   - Node.js 18+ (tested on Node v24.18.0)
   - npm 9+ or pnpm
   - Git
2. **Supabase CLI (Optional for automated deployments):**
   ```bash
   npm install -g supabase
   # Or run via npx:
   npx supabase --version
   ```
3. **A Supabase Project:**
   Create an account and new project at [supabase.com](https://supabase.com). Note the project reference ID, Project URL, and API Keys.

### Progressive Web App hosting
Serve the Vite `dist/` output over HTTPS (or `localhost` for development). Preserve `/manifest.webmanifest`, `/sw.js`, `/quizsphere-brand-mark.png`, and `/quizsphere-app-*.png` files at the site root. Configure SPA fallback rewrites for application routes, and set `sw.js` and `manifest.webmanifest` to revalidate rather than cache forever so users receive service worker and install metadata updates. The service worker caches only the static app shell and same-origin `/assets/` files; API and Supabase requests are never cached. Offline launch can show the app shell, but authenticated and live assessment workflows need a connection.

---

## 3. Database Migration Sequence

All schema definitions, indexes, RLS policies, and stored procedures are committed in numbered SQL migration files under `supabase/migrations/`.

### Migration Order:
1. `20261013000001_initial_schema.sql`
   - Defines custom enums (`user_role`, `question_type`).
   - Tables: `profiles`, `classes`, `class_memberships`, `quizzes`, `questions`, `question_options`, `question_grading_keys`.
   - Security helper functions: `is_admin()`, `is_teacher()`, `get_user_role()`.
   - New user trigger (`on_auth_user_created`).
   - Role change procedure (`set_user_role`).
   - Relational indexes and restrictive RLS policies.
2. `20261013000002_question_banks_and_quiz_features.sql`
   - Tables: `question_banks`, `bank_questions`.
   - Quiz archival columns (`is_archived`, `available_from`, `available_until`).
   - Transactional stored procedure `duplicate_quiz`.
3. `20261013000003_live_sessions_and_attempts.sql`
   - Enums: `session_mode`, `session_status`, `attempt_status`.
   - Tables: `live_sessions`, `participants`, `attempts`, `answers`, `results`.
   - Procedures: `generate_room_code`, `create_live_session`, `join_live_session`, `get_session_sanitized_questions`, `autosave_answer`, `submit_attempt`.
4. `20261013000004_grading_analytics_and_manual_scores.sql`
   - Manual grading columns on `answers` and `results`.
   - Procedures: `release_session_results`, `override_answer_score`, `get_session_analytics`.
5. `20261013000005_audit_records_storage_and_admin_governance.sql`
   - Table: `audit_events` (immutable security log).
   - Table: `platform_settings` (system flags and limits).
   - Storage setup: bucket `quiz-assets` and storage RLS policies.
   - Procedures: `admin_set_user_role`, `admin_set_user_status`, `admin_terminate_session`, `admin_update_platform_setting`, `admin_get_platform_metrics`, `get_audit_events`.

### Applying Migrations via Supabase CLI:
```bash
# Link to your Supabase project
npx supabase link --project-ref your-project-id

# Push all unapplied migrations
npx supabase db push
```

### Applying Migrations via Supabase Web Console:
If using the web console, open the **SQL Editor**, open each migration file in chronological order (1 to 5), and click **Run**.

---

## 4. Supabase Storage Configuration

QuizSphere uses a dedicated storage bucket for diagnostic diagrams, radiograph previews, and teacher question images.

- **Bucket Name:** `quiz-assets`
- **Public Read:** `true` (Allows students to render question images in examinations)
- **Max File Size:** `5242880` bytes (5 MB)
- **Allowed MIME Types:** `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/svg+xml`

### Storage RLS Policies:
Migration `000005` automatically applies the following policies to `storage.objects`:
- `SELECT`: Public access for items in bucket `quiz-assets`.
- `INSERT`: Restricted to authenticated teachers and administrators (`public.is_teacher() OR public.is_admin()`).
- `UPDATE` & `DELETE`: Restricted to the object uploader (`auth.uid() = foldername[1]`) or administrators.

To manually verify in the Supabase Dashboard:
1. Navigate to **Storage** > **Buckets**.
2. Confirm `quiz-assets` is visible and marked as **Public Bucket**.
3. Under **Policies**, ensure policies for `SELECT`, `INSERT`, and `DELETE` are active.

---

## 5. Supabase Edge Functions Deployment

Edge Functions provide headless grading execution and audit event logging.

Located in `supabase/functions/`:
- `grade-submission`: Validates tokens and invokes atomic `submit_attempt` RPC.
- `audit-logger`: Ingests operational and administrative audit events.

### Deploying Edge Functions:
```bash
npx supabase functions deploy grade-submission --project-ref your-project-id
npx supabase functions deploy audit-logger --project-ref your-project-id
```

### Function Secrets:
Ensure the required environment secrets are set in your Supabase project:
```bash
npx supabase secrets set SUPABASE_URL=https://your-project-id.supabase.co
npx supabase secrets set SUPABASE_ANON_KEY=your-publishable-anon-key
```

---

## 6. Frontend Environment Configuration

In the root of the project, configure `.env` (or set environment variables in your hosting provider):

```env
# Required: Supabase Project API URL
VITE_SUPABASE_URL=https://your-project-id.supabase.co

# Required: Supabase Public Anon / Publishable Key
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
# (Optional legacy alias)
VITE_SUPABASE_ANON_KEY=your-supabase-publishable-key
```

> [!CAUTION]
> **Never include `SUPABASE_SERVICE_ROLE_KEY` or database passwords in client environment variables.**
> Only publishable anon keys starting with `ey...` are permitted in frontend code.

---

## 7. Production Build & Hosting

### 1. Build the Production Bundle:
```bash
npm run build
```
This runs `tsc -b` (TypeScript strict mode type checking) and `vite build`. Output assets are placed in the `dist/` directory.

### 2. Verify Available Tests:
```bash
npm test
```
Ensure all 83+ automated unit and integration tests pass cleanly before deploying.

### 3. Deploying to Hosting Platforms:

#### Option A: Vercel
1. Install Vercel CLI: `npm i -g vercel`
2. Run `vercel` and follow prompts.
3. Configure Environment Variables in Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
4. Set Build Command: `npm run build`
5. Set Output Directory: `dist`
6. Add `vercel.json` for SPA rewrites:
```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

#### Option B: Netlify
Create `public/_redirects`:
```
/*    /index.html   200
```
Build command: `npm run build`, publish directory: `dist`.

#### Option C: Cloudflare Pages
1. Connect Git repository in Cloudflare Dashboard.
2. Framework preset: **Vite**.
3. Build command: `npm run build`.
4. Output directory: `dist`.
5. Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.

---

## 8. Post-Deployment Verification Smoke Tests

Execute these verification checks immediately following deployment:

1. **Health Check:** Load the landing page (`/`). Verify theme toggle, room PIN input box, and educator navigation work without console errors.
2. **Registration & Auth:** Register a new user (`/register`). Confirm profile creation in Supabase `profiles` table.
3. **Assessment Authoring:** Navigate to `/quizzes/new` as a teacher. Add a Single Choice, Multiple Select, and an Image-Based question (uploading an asset). Save and publish.
4. **Live Assessment Launch:** Launch the quiz in **Student-Paced** mode from the Teacher Dashboard (`/dashboard`). Note the generated 6-character room PIN.
5. **Student Examination:** In an incognito tab, navigate to `/join`, enter the room PIN, and answer questions. Verify autosave indicator updates. Submit the exam.
6. **Live Response Matrix:** On the teacher screen, confirm the student's row appears in the Response Matrix (`/results/:sessionId`) with color-coded status pills.
7. **Manual Score Override:** Click on a cell in the Response Matrix, modify marks, and save. Verify instant score recalculation.
8. **Export:** Click **Export CSV** and confirm RFC 4180-compliant file downloads with student scores and class average footer.
9. **Admin Oversight:** Sign in as an administrator, access `/admin`, verify active room moderation, and test the emergency room kill-switch.
10. **Audit Trail:** In `/admin/audit`, verify that room launches, role updates, and terminations have corresponding immutable audit records.
