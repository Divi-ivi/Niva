# niva — Work that fits your life.

**Niva** is a mobile-first web platform for short-term, flexible online and local gigs designed for teens, students, homemakers, and small local businesses. Posters can publish tasks and review applicants, while Workers can filter gigs by category, mode, and age-tiered safety rules (`12–14`, `15–17`, and `18+`), apply with optional attachments, and exchange reviews after completion.

---

## Tech Stack

- **Frontend:** React 18 (`react`, `react-dom`), Vite 6 (`vite`)
- **Routing:** React Router 6 (`react-router-dom`)
- **Backend / Auth / Storage:** Firebase 11 (`firebase` — Auth with `sendEmailVerification`, Cloud Firestore, Storage), with automatic `localStorage` demo persistence (`src/services/demoStore.js`) when `.env` is unconfigured
- **Styling:** Plain CSS with warm-earth design tokens (`src/styles/tokens.css`, `base.css`, `components.css`) and Google Fonts (`Poppins` + `Inter`)
- **Icons:** `lucide-react`
- **Testing:** Vitest 3 (`vitest`), React Testing Library (`@testing-library/react`), `jsdom`

---

## Folder Structure

```text
Niva/
├── .env.example                 # Firebase environment variable template
├── .gitignore
├── firebase.json                # Firebase Hosting, Firestore, and Storage config
├── firestore.indexes.json       # Firestore composite indexes
├── firestore.rules              # Role, age-tier, duplicate-ID, and ownership rules
├── storage.rules                # Avatar and optional attachment upload rules
├── index.html                   # Entry HTML loading Poppins and Inter fonts
├── package.json
├── vite.config.js
├── README.md
├── scripts/
│   ├── seedFirestore.mjs        # Seed data helper script for Firebase
│   └── serveDist.mjs            # Zero-dependency Node static SPA host for Render
├── tests/
│   ├── nivaCoreLoop.test.js     # Service, validator, safety-tier, and seed tests
│   └── screensRender.test.jsx   # React UI rendering and workflow tests
└── src/
    ├── App.jsx                  # Route definitions across all screens
    ├── main.jsx                 # React root mount and global CSS imports
    ├── firebase.js              # Firebase initialization & configuration check
    ├── context/
    │   └── AuthContext.jsx      # Auth state, user profile, role, and demo indicator
    ├── routes/
    │   └── ProtectedRoute.jsx   # Guest, auth, and role-based route guards
    ├── hooks/
    │   ├── useApplications.js   # Fetch worker or task applications
    │   ├── useProfile.js        # Fetch user profile and received reviews
    │   └── useTasks.js          # Fetch open or poster-owned gigs
    ├── services/
    │   ├── applicationService.js # Apply, withdraw, accept, and list applications
    │   ├── attachmentService.js  # Optional file/photo preparation & uploads
    │   ├── authService.js        # Signup, login, logout, and auth subscription
    │   ├── demoStore.js          # Local browser persistence + seed migration
    │   ├── reviewService.js      # Post-completion reviews and rating averages
    │   ├── safetyService.js      # Reports and mutual user blocking
    │   ├── taskService.js        # Create, filter, complete, and simulated-pay gigs
    │   └── userService.js        # Profile reads/updates, avatars, demo phone OTP
    ├── components/
    │   ├── layout/
    │   │   ├── BottomNav.jsx    # Role-aware mobile bottom navigation bar
    │   │   ├── PageShell.jsx    # Shared shell with TopNav, footer, and BottomNav
    │   │   ├── StickyCta.jsx    # Sticky mobile action bar / inline desktop CTA
    │   │   └── TopNav.jsx       # Guest and desktop navigation header
    │   ├── people/
    │   │   ├── ApplicantCard.jsx # Applicant summary, attachments, and Accept CTA
    │   │   ├── Avatar.jsx        # Circular photo or initials fallback
    │   │   ├── PhotoUpload.jsx   # Profile photo selector
    │   │   └── RatingStars.jsx   # Read-only and interactive 5-star ratings
    │   ├── safety/
    │   │   ├── GuardianConsentBox.jsx # Under-18 consent checkboxes & guardian info
    │   │   ├── ReportBlockMenu.jsx    # Report form and block confirmation menu
    │   │   └── VerifiedBadge.jsx      # Verified badge and Unverified "i" risk popover
    │   ├── task/
    │   │   ├── FilterBar.jsx    # Search bar, filter trigger, category pills
    │   │   ├── FilterDrawer.jsx # Category, mode, city, and minimum-pay drawer
    │   │   └── TaskCard.jsx     # Gig card with mode/risk badges, pay, and trust badge
    │   └── ui/
    │       ├── AttachmentField.jsx # Optional file/photo picker and attachment list
    │       ├── Badge.jsx           # Status, mode, risk, and verification pills
    │       ├── Button.jsx          # Pill buttons (primary, outline, soft, ghost, danger)
    │       ├── Card.jsx            # Warm linen rounded card container
    │       ├── Chip.jsx            # Filter and skill pill chips
    │       ├── EmptyState.jsx      # Line illustration and empty-state messaging
    │       ├── Input.jsx           # Text, textarea, and select inputs
    │       ├── Logo.jsx            # Inline SVG arc mark + niva wordmark
    │       ├── RoleTile.jsx        # Poster / Worker selection tiles
    │       └── SkillChips.jsx      # Starter skill toggles + custom skill input
    ├── pages/
    │   ├── Applicants.jsx       # /my-tasks/:id/applicants
    │   ├── Browse.jsx           # /tasks
    │   ├── EditProfile.jsx      # /profile/edit
    │   ├── FutureScope.jsx      # /coming-soon (with /future redirect)
    │   ├── Landing.jsx          # /
    │   ├── Login.jsx            # /login
    │   ├── MyApplications.jsx   # /my-applications
    │   ├── MyTasks.jsx          # /my-tasks
    │   ├── NotFound.jsx         # *
    │   ├── PostTask.jsx         # /tasks/new
    │   ├── ProfileView.jsx      # /profile/:id
    │   ├── ReviewForm.jsx       # /review/:taskId
    │   ├── Safety.jsx           # /safety
    │   ├── Signup.jsx           # /signup
    │   ├── TaskDetail.jsx       # /tasks/:id
    │   └── VerifyPhone.jsx      # /verify-email (alias /verify-phone) — Firebase Email Verification
    ├── styles/
    │   ├── base.css             # Typography, container, and responsive grid
    │   ├── components.css       # Navigation, cards, inputs, badges, and drawers
    │   └── tokens.css           # Warm earth CSS variables and radii
    └── utils/
        ├── constants.js         # Shared categories, skills, cities, tiers, limits
        ├── format.js            # INR pay, dates, file sizes, and status labels
        ├── seedData.js          # 6 demo users and 43 sample gigs across 14 categories
        └── validators.js        # Age tiers (12–14/15–17/18+), forms, and file checks
```

---

## How to Run

### 1. Install dependencies
```bash
npm install
```

### 2. Configure Firebase environment variables (optional for local demo)
Copy `.env.example` to `.env` (never commit `.env`):
```bash
cp .env.example .env
```
Fill in your 6 Firebase Web App keys (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`), and enable **Email/Password** in Firebase Console -> Authentication -> Sign-in method.

### 3. Start the development server
```bash
npm run dev
```
Open `http://localhost:5173`.

> **Local Demo Mode (default when Firebase env vars are absent):**  
> Data persists in browser `localStorage` (`niva_demo_db_v2`) and comes pre-seeded with **6 demo users** (password `demo123`) and **43 gigs** across all **14 categories** (`meera@niva.demo`, `rohan@niva.demo`, `vikram@niva.demo`, `ananya@niva.demo`, `aarav@niva.demo`, `diya@niva.demo`).

### 4. Run automated tests
```bash
npm test
```

### 5. Build and run production server (Render / Node hosting)
```bash
npm run build
npm start
```
`npm start` (`node scripts/serveDist.mjs`) serves the built `dist/` SPA with zero external server dependencies.

### 6. Optional: Deploy Firebase Rules & Inspect Seed
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
node scripts/seedFirestore.mjs
```

---

## MVP Guardrails

- **Email verification:** Signups and logins enforce Firebase Auth's built-in email verification link (`sendEmailVerification` + `user.reload()`); unverified users (`!user.emailVerified`) cannot browse, post, or apply to gigs until verified. The `Verified` badge confirms email ownership only and does not imply government ID checks. Unverified profiles display an `Unverified` badge with an `i` risk info popover.
- **Payments:** Simulated only (`Mark paid (simulated)`); no real money moves.
- **Safety tiers:** Minimum age is 12; ages `12–14` only see non-harm gigs with mandatory guardian guidance (no cooking, baking, electrical, or possibly harmful work), and ages `15–17` see guidance warnings for possibly harmful work while adult-only hazards remain `18+`.
