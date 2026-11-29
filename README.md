# niva — Work that fits your life.

**Niva** is a mobile-first web platform for short-term, flexible online and local gigs designed for teens, students, homemakers, and small local businesses. Posters can publish tasks and review applicants, while Workers can filter gigs by category, mode, and age-tiered safety rules (`12–14`, `15–17`, and `18+`), apply with optional attachments, and exchange reviews after completion.

---

## Tech Stack

- **Frontend:** React 18 (`react`, `react-dom`), Vite 6 (`vite`)
- **Routing:** React Router 6 (`react-router-dom`)
- **Backend / Auth / Storage:** Firebase 11 (`firebase` — Auth, Cloud Firestore, Storage), with automatic `localStorage` demo persistence (`src/services/demoStore.js`) when `.env` is unconfigured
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
│   └── seedFirestore.mjs        # Seed data helper script for Firebase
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
    │   └── VerifyPhone.jsx      # /verify-phone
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

### 2. Start the development server
```bash
npm run dev
```
Open the URL printed in your terminal (default `http://localhost:5173`).

> **Local Demo Mode (default when `.env` is absent/empty):**  
> Data persists in browser `localStorage` (`niva_demo_db_v2`) and comes pre-seeded with **6 demo users** (password `demo123`) and **43 gigs** across all **14 categories** (`meera@niva.demo`, `rohan@niva.demo`, `vikram@niva.demo`, `ananya@niva.demo`, `aarav@niva.demo`, `diya@niva.demo`).

### 3. Run automated tests
```bash
npm test
```

### 4. Build and preview production bundle
```bash
npm run build
npm run preview
```

### 5. Optional: Connect Live Firebase
1. Create a Firebase project with **Authentication (Email/Password)**, **Cloud Firestore**, and **Firebase Storage**.
2. Copy `.env.example` to `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Fill in `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID`, then restart `npm run dev`.
4. Deploy security rules and indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
5. To inspect the seed payload summary:
   ```bash
   node scripts/seedFirestore.mjs
   ```

---

## MVP Guardrails

- **Phone verification:** Demo placeholder only (any 6-digit code verifies); the `Verified` badge does not imply government ID or background checks. Unverified profiles display an `Unverified` badge with an `i` risk info popover.
- **Payments:** Simulated only (`Mark paid (simulated)`); no real money moves.
- **Safety tiers:** Minimum age is 12; ages `12–14` only see non-harm gigs with mandatory guardian guidance (no cooking, baking, electrical, or possibly harmful work), and ages `15–17` see guidance warnings for possibly harmful work while adult-only hazards remain `18+`.
