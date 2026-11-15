# QuizSphere 🌐

**QuizSphere** is an online testing and real-time classroom assessment platform inspired by Socrative. Designed for schools, universities, and training organizations, QuizSphere enables teachers to launch live interactive evaluations, author structured quizzes and question banks, monitor student progress in real-time on a live response matrix, and grade assessments with server-enforced security.

---

## 🌟 Key Features

- 👨‍🏫 **Teacher Command Center:** Author rich quizzes with 9 question types, manage categorized question banks, launch live rooms, and view deep analytics.
- 📝 **9 Interactive Question Types:** Single Choice, Multiple Select (partial credit & negative marking), True/False, Short Answer, Fill in the Blank, Numeric (with precision tolerance $\pm$), Matching pairs, Image-based diagrams, and Clinical Case scenarios.
- 💾 **Studio Autosaving & Data Portability:** Debounced, serialized draft saves and batched question/option/key writes support large imports without hundreds of sequential requests; includes question reordering, duplicate/archive assessments, and schema-validated JSON import and export.
- 📚 **Standardized Question Banks:** Curate reusable items organized by academic discipline, subject, topic, and difficulty, and import directly into quizzes.
- 🗂️ **Complete Teacher Quiz History:** Browse active and archived quizzes, every launched room and its participants, attempts, released grades, question-by-question responses, and downloadable session reports; retakes are tracked separately.
- 🚀 **Three Assessment Delivery Modes:**
  - **Teacher-Paced:** Teacher controls the pace and advances questions synchronously for the entire class.
  - **Student-Paced:** Students progress at their own speed with synchronized timers.
  - **Practice Mode:** Immediate pedagogical explanations and correctness feedback delivered after each submission.
- 📊 **Real-Time Live Classroom Monitor:** A live 2D grid matrix (Students $\times$ Questions) updating in real-time via Supabase Realtime channels as students respond.
- 🎓 **Frictionless Student Experience:** Instant join via alphanumeric room codes (e.g. `QUIZ89`) with no mandatory registration barrier; different students can share the same display name, guest attempts reconnect by a tab-scoped token, and signed-in students can review their past released results.
- 📣 **Configurable Score Release:** Show scores at submission, automatically when the teacher ends the room, or only after an explicit teacher release.
- ⏳ **Live Result Readiness:** After submission, students see a waiting state while the app checks for their released score and question review, instead of a misleading withheld-results message.
- 📝 **Timed Exam Start:** Students review assessment details and acknowledge instructions before starting; the server records the start once and provides the remaining time on reconnection.
- 🧾 **Student Scorecard:** After score release, students see their marks, percentage, pass status, and question-by-question correctness, earned marks, submitted responses, and available explanations.
- 🔀 **Question & Option Shuffling:** Teacher-enabled shuffle settings randomize quiz order per live session and option order per student attempt, while keeping session question progression aligned and reconnect order stable.
- ⏱️ **Wall-Clock Exam Timer & Auto-Submit Warning:** Synchronizes server deadlines to real wall-clock time (surviving mobile screen sleep and tab throttling), warns students during the final 60 seconds, and automatically grades and submits with a persistent expiry banner when `00:00` arrives.
- 🛡️ **Mobile Exam Lockdown & Native APK Bridge:** Enters immersive Fullscreen (`navigationUI: 'hide'`), locks Screen Wake Lock, disables pull-to-refresh/copy/paste/right-click/back navigation, displays an interruption shield for notification drawer or app switches (keeping incoming phone calls reachable with re-entry), and triggers optional `window.AndroidExamBridge.startLockTask()` hooks inside native Android wrappers. (Note: OS-level Android hardware Power button and Notification Shade blocking require Android Screen/App Pinning or a native `LockTaskMode` APK container.)
- ↩️ **Protected Active Attempts:** Android hardware back and browser back ask for confirmation before leaving an in-progress exam; students can cancel and continue.
- 🔒 **Zero-Trust Security & Integrity:** Answer keys are strictly hidden from students before submission. Correct-option IDs are rebuilt from the saved quiz options, and grading, scores, and time-checks are computed by authoritative PostgreSQL stored procedures.
- 🛠️ **Administrator Portal:** User role assignment, global room oversight, audit logging, and platform metrics.
- ✨ **Minimal Luxury & 3D Spatial UI:** Engineered with a tactile 3D design system featuring multi-layered elevation, top specular rim highlights, physical keycap controls (`shadow-keycap`), recessed 3D input wells (`input-3d`), an interactive 3D perspective classroom telemetry stage, and a spatial grid architecture across light and dark modes.

---

## 💻 Tech Stack

- **Frontend:** React 18+, TypeScript (Strict Mode), Vite, Tailwind CSS, React Router v6, Lucide Icons.
- **Backend:** **Supabase Only** (Supabase PostgreSQL, Supabase Auth, Supabase Realtime, Supabase Storage, Supabase Edge Functions).
- **Testing:** Vitest, React Testing Library, Playwright.

---

## 📁 Repository Structure

```
QuizSphere/
├── src/                      # Frontend application source
│   ├── components/           # Reusable UI components & layouts
│   ├── context/              # Authentication & Realtime context providers
│   ├── hooks/                # Custom React hooks (useAuth, useQuiz, etc.)
│   ├── lib/                  # Supabase client singleton & utilities
│   ├── pages/                # Teacher, Student, and Admin page views
│   ├── routes/               # Role-based route definitions and guards
│   ├── services/             # Backend API interaction services
│   └── types/                # Strict TypeScript schemas and interfaces
├── supabase/
│   ├── migrations/           # Numbered SQL migration files
│   └── functions/            # Supabase Edge Functions (Deno/TypeScript)
├── tests/                    # Unit, component, and E2E test suites
├── docs/                     # Architectural, Database, and Security specs
│   ├── ARCHITECTURE.md       # High-level architecture and system design
│   ├── DATABASE.md           # Schema, RLS policies, and stored procedures
│   ├── SECURITY.md           # Threat analysis, zero-trust rules, anti-cheat
│   ├── ROADMAP.md            # Staged implementation plan and milestones
│   └── IMPLEMENTATION_STATUS.md # Live feature tracking and task progress
├── AGENTS.md                 # Antigravity AI engineering directives & rules
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or newer; v24.18.0 detected on current system)
- npm or pnpm
- A Supabase project (Free or Pro tier)

### 1. Clone & Install Dependencies
```bash
cd D:\Projects\QuizSphere
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

*Note: Without Supabase credentials, the interface can load but live authentication, assessment, and data workflows are unavailable. QuizSphere does not provide production mock accounts or records.*

### Install QuizSphere
QuizSphere is an installable Progressive Web App. On Android, open the deployed site over HTTPS in Chrome and tap **Install** in the navigation bar when it appears, or use Chrome’s **⋮ → Install app / Add to Home screen** menu. The browser controls when the in-page install action becomes available. The app adapts to phone and tablet widths and respects mobile safe areas. On iOS, use **Share → Add to Home Screen**. The app shell and previously loaded static assets can reopen offline; authentication, live rooms, and Supabase-backed data still require a network connection.

The PWA manifest, QuizSphere logo, Android launcher icons, and service worker are served from `public/`. Production hosting must serve `sw.js` and `manifest.webmanifest` from the app root and route application navigation requests to `index.html`. The included `vercel.json` configures this fallback for Vercel, so refreshing or directly opening React Router URLs serves the app instead of the host's 404 page.

### 3. Run the Development Server
```bash
npm run dev
```

### 4. Run Automated Tests
```bash
npm run test
```

### 5. Build and preview the installable production app
```bash
npm run build
npm run preview
```
Open the preview on `localhost` to check the install prompt and offline app shell. The service worker intentionally caches only same-origin static assets and the app shell, never assessment API responses.

---

## 📜 Engineering Standards & Documentation
Detailed architectural and engineering documentation can be found in the [`docs/`](docs/) directory:
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema & RLS Policies](docs/DATABASE.md)
- [Security Model & Threat Defense](docs/SECURITY.md)
- [Implementation Roadmap](docs/ROADMAP.md)
- [Implementation Status](docs/IMPLEMENTATION_STATUS.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
- [Agent Guidelines](AGENTS.md)
