# niva — Work that fits your life.

**Niva** is a mobile-first web platform for short-term, flexible online and local gigs designed for teens, students, homemakers, and small local businesses. Every verified member uses a single unified account to both post gigs and apply to others, guarded by age-tiered safety rules (`12–14`, `15–17`, and `18+`), direct UPI/cash payment workflows, 1-to-1 chat, and automated moderation.

---

## Tech Stack

- **Frontend:** React 18 (`react`, `react-dom`), Vite 6 (`vite`), React Router 6 (`react-router-dom`)
- **Backend / Auth / Database / Storage:** Firebase 11 (`firebase` — Auth with `sendEmailVerification` & `sendPasswordResetEmail`, Cloud Firestore, Firebase Storage), with automatic `localStorage` demo persistence (`src/services/demoStore.js`) when Firebase `.env` vars are absent
- **Hosting / Static Server (Render):** Zero-dependency Node HTTP SPA server (`scripts/serveDist.mjs`, built with `node:http` — no Express package required) exposing `/healthz` and SPA fallback for `dist/`
- **PWA Support:** Web app manifest (`public/manifest.webmanifest`), home-screen icons (`public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`, `public/icon.svg`), and service worker (`public/sw.js` keeping Firebase Auth/Firestore/Storage requests live)
- **Styling & Icons:** Plain CSS with low-glare warm-earth tokens (`src/styles/tokens.css`, `base.css`, `components.css`), Google Fonts (`Poppins` & `Inter`), and `lucide-react`
- **Testing:** Vitest 3 (`vitest`), React Testing Library (`@testing-library/react`), `jsdom`

---

## Core Features

- **Unified Accounts:** One verified account can browse/apply to gigs and post/manage gigs (Apply is hidden on your own gigs).
- **Browse & Multi-Criteria Filtering:** Search bar, quick **Online only** toggle switch, and **Filter gigs** drawer supporting multi-select categories, multi-date picker + **Weekend only** toggle, minimum pay pills (`₹500+` to `₹5,000+`), timing (`Urgent` / `Flexible`), experience (`Beginner` / `Experienced`), work mode (`All` / `Online` / `Offline`), dependent **State / City**, physical handoff, minor eligibility, and sorting (`Newest`, `Highest pay`, `Closest`).
- **Post, Edit, Manage & Repost Gigs:** Support for **Online**, **Offline**, and **Either** work modes, optional **Work-from-Home + physical pickup/delivery** (`hasPhysicalHandoff`, `handoffType`), optional `dueDate` reminder tags, **Close / Reopen**, **Duplicate gig**, and **Repost**.
- **Expired Gig Indicators:** Open gigs past their `date` or `dueDate` display an `Expired` pill badge across Browse, Saved Gigs, and My Posted Gigs with applying disabled.
- **Direct UPI & Cash Payments:** Posters choose `UPI` (with optional **Offer advance payment** + custom **Advance %**) or `Cash`. Workers store a private UPI ID revealed only after acceptance; posters get a `upi://pay` deep link + **Copy UPI ID**, and both sides confirm via **Mark as Paid** -> **Confirm Payment Received** (`Paid ✓`).
- **1-to-1 Gig Chat & Real-Time Notifications:** Application chat (`applications/{id}/messages`) unlocks after acceptance with client-side compressed image uploads, preview thumbnails, lightbox zoom, and unread indicators, paired with a real-time `NotificationBell` (new applicants, acceptance, completion, reviews, messages, direct invites).
- **Saved Gigs, Saved Workers, Portfolio & Reviews:** Bookmark gigs under **My Applications → Saved**, bookmark reliable helpers to **Save worker** / send **Direct invites**, showcase up to 5 uploaded samples alongside verified Niva-completed gigs in **Past Work**, and leave 1–5 star reviews with custom free-text tags (plus shareable gig links and **Share to WhatsApp**).
- **Address Privacy:** Public browse cards show only the general area/city (`workLocation`, `city`, `state`); `exactAddress` stays in a private subcollection revealed only to the poster and accepted worker.

---

## Safety & Trust

- **Email Verification:** Signups and logins enforce Firebase email verification (`sendEmailVerification`, `user.reload()`, `getIdToken(true)`); unverified accounts are routed to `/verify-email`, while unverified profiles show an `Unverified` badge with an `(i)` potential-risk popover.
- **Age-Tiered Guidance:** Minimum age `12`. Ages `12–14` see only non-harm gigs with mandatory guardian consent; ages `15–17` require guidance confirmation on possibly harmful work; adult-only hazards remain `18+`.
- **Two-Way Disputes & Reporting:** Accepted/completed gigs support worker and poster **Report an issue** disputes (`disputes` collection, optional compressed screenshot), gig reporting (`reports`), and mutual user blocking (`blockedUsers`).
- **Automated Guardrails & 15-Day Appeal Window:** Gigs reaching `reportCount >= 3` are automatically hidden (`status: "hidden"`, `autoFlagged: true`). Accounts accumulating `2+` strikes (`openDisputesCount` / `strikeCount >= 2` from disputes or spam/fake reports) are automatically restricted (`restricted: true`, blocking new posts and applications) and shown a **15-day** countdown banner (`RestrictedAppealBanner` + `AppealModal`) to submit explanation proof (`appeals` collection).
- **Private `/admin` Moderation:** UID-gated dashboard (`VITE_ADMIN_UID`) with **Pending**, **Disputes**, and **Resolved** tabs to restore/hide flagged gigs, approve/reject appeals, and resolve disputes.

---

## Folder Structure

```text
Niva/
├── .env.example                    # Environment variable template (Firebase + VITE_ADMIN_UID)
├── .gitignore
├── firebase.json                   # Firebase CLI config (firestore, storage)
├── firestore.indexes.json          # Firestore composite indexes
├── firestore.rules                 # Auth, verification, age-tier, private subcollection, dispute & admin rules
├── storage.rules                   # Avatar and compressed attachment upload rules
├── index.html                      # Entry HTML, PWA manifest/meta tags, and Google Fonts
├── package.json                    # Scripts and dependencies
├── vite.config.js                  # Vite + manual chunking + Vitest configuration
├── README.md
├── public/
│   ├── manifest.webmanifest        # PWA app manifest
│   ├── sw.js                       # Service worker caching app shell while bypassing Firebase APIs
│   ├── apple-touch-icon.png
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon.svg
├── scripts/
│   ├── seedFirestore.mjs           # Seed data helper script for Firestore
│   └── serveDist.mjs               # Node HTTP SPA server (Render start target + /healthz)
├── tests/
│   ├── nivaCoreLoop.test.js        # Service, validator, dispute, guardrail, and rules tests
│   └── screensRender.test.jsx      # React UI rendering and end-to-end screen flow tests
└── src/
    ├── App.jsx                     # Route table including /admin, /my-tasks, /my-applications
    ├── main.jsx                    # React root mount + service worker registration
    ├── firebase.js                 # Firebase Auth, Firestore, Storage setup & test/demo detection
    ├── context/
    │   └── AuthContext.jsx         # Auth session, profile auto-creation, notifications & saved state
    ├── routes/
    │   └── ProtectedRoute.jsx      # Guest, auth, and verified-email route guards
    ├── hooks/
    │   ├── useApplications.js      # Fetch worker or gig applications
    │   ├── useProfile.js           # Fetch user profile and reviews
    │   └── useTasks.js             # Fetch browse or poster-owned gigs
    ├── services/
    │   ├── adminService.js         # Admin queue queries, gig restore/hide, dispute/appeal actions
    │   ├── appealService.js        # 15-day appeal window helpers and appeal proof submission
    │   ├── applicationService.js   # Apply, withdraw, accept, work-done, and UPI payment state
    │   ├── attachmentService.js    # Client-side image compression (<canvas>) & Storage uploads
    │   ├── authService.js          # Signup, login, verification reload, password reset
    │   ├── chatService.js          # 1-to-1 chat messages and image messages
    │   ├── demoStore.js            # Local browser persistence (`niva_demo_db_v2`) + seed migration
    │   ├── disputeService.js       # Two-way dispute creation and lookups
    │   ├── notificationService.js  # Real-time notifications (`onSnapshot`, mark read)
    │   ├── reviewService.js        # Reviews, free-text tags, and rating averages
    │   ├── safetyService.js        # Reports, blocks, and automated strike restrictions
    │   ├── taskService.js          # Create, edit, filter, pause/reopen, complete & exactAddress reads
    │   └── userService.js          # Profiles, private UPI IDs, saved gigs/workers, portfolio samples
    ├── components/
    │   ├── layout/                 # BottomNav, NotificationBell, PageShell, StickyCta, TopNav
    │   ├── people/                 # ApplicantCard, Avatar, PhotoUpload, RatingStars, ReviewModal
    │   ├── safety/                 # AppealModal, GuardianConsentBox, ReportBlockMenu, RestrictedAppealBanner, VerifiedBadge
    │   ├── task/                   # DirectUpiPaymentBox, DisputeModal, FilterBar, FilterDrawer, GigChatDrawer, GigProgressTracker, TaskCard
    │   └── ui/                     # AttachmentField, Badge, Button, Card, Chip, EmptyState, Input, Logo, RoleTile, SkillChips
    ├── pages/                      # AdminDashboard, Applicants, Browse, EditProfile, FutureScope, Landing, Login, MyApplications, MyTasks, NotFound, PostTask, ProfileView, ReviewForm, Safety, Signup, TaskDetail, VerifyPhone
    ├── styles/                     # base.css, components.css, tokens.css
    └── utils/                      # admin.js, constants.js, format.js, seedData.js (6 demo users, 55 sample gigs across 14 categories), share.js, validators.js
```

---

## Setup & Commands

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` (never commit `.env`):
```bash
cp .env.example .env
```
Add your Firebase Web App credentials and moderation admin UID:
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_ADMIN_UID` — Firebase Auth UID permitted to access `/admin`

> **Local Demo Mode (default when `.env` is blank):** Runs completely in the browser with `localStorage` (`niva_demo_db_v2`) pre-seeded with **6 demo accounts** (password `demo123`) and **55 sample gigs** across **14 categories**.

### 3. Firebase setup & publishing `firestore.rules`
1. In **Firebase Console → Authentication → Sign-in method**, enable **Email/Password**.
2. In [firestore.rules](firestore.rules), confirm `isAdmin()` matches your `VITE_ADMIN_UID`.
3. Publish rules, indexes, and Storage rules via Firebase CLI (or paste [firestore.rules](firestore.rules) directly in **Firebase Console → Firestore Database → Rules** and click **Publish**):
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```
Optional initial Firestore seeding:
```bash
node scripts/seedFirestore.mjs
```

### 4. Run locally & test
```bash
npm run dev       # Start Vite dev server at http://localhost:5173
npm test          # Run Vitest unit & screen test suites
```

### 5. Build & run in production (Render)
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start` (runs `node scripts/serveDist.mjs` serving `dist/` with `/healthz` health check)
- Set all 6 `VITE_FIREBASE_*` keys plus `VITE_ADMIN_UID` in **Render Dashboard → Environment** before building.
