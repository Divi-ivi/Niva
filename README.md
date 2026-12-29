# niva — Work that fits your life.

**Niva** is a mobile-first web platform for short-term, flexible online and local gigs designed for teens, students, homemakers, and small local businesses. Every verified member uses a single unified account to both post gigs and apply to others, guarded by age-tiered safety rules (`12–14`, `15–17`, and `18+`), direct UPI/cash payment workflows with in-app UPI QR display, 1-to-1 chat with moderation controls, and automated trust guardrails.

---

## Tech Stack

- **Frontend:** React 18 (`react`, `react-dom`), Vite 6 (`vite`), React Router 6 (`react-router-dom`)
- **Backend / Auth / Database / Storage:** Firebase 11 (`firebase` — Auth with `sendEmailVerification`, `sendPasswordResetEmail`, and `deleteUser`, Cloud Firestore, Firebase Storage), with automatic `localStorage` demo persistence (`src/services/demoStore.js`) when Firebase `.env` vars are absent
- **Hosting / Static Server (Render):** Zero-dependency Node HTTP SPA server (`scripts/serveDist.mjs`, built with `node:http` — no Express package required) exposing `/healthz` and SPA fallback for `dist/`
- **PWA & Social Previews:** Web app manifest (`public/manifest.webmanifest`), home-screen icons (`public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`, `public/icon.svg`), Open Graph preview image (`public/og-image.png`), install banner (`InstallPrompt`), and service worker (`public/sw.js` keeping Firebase APIs live)
- **Styling, Icons & QR:** Plain CSS with low-glare warm earth (`#E6DCCF` / `#F2ECE1` / forest sage) and Warm Charcoal dark mode (`#141413` / `#1E1E1C`) tokens (`src/styles/tokens.css`, `base.css`, `components.css`), Google Fonts (`Poppins` & `Inter`), `lucide-react`, and `qrcode.react`
- **Testing:** Vitest 3 (`vitest`), React Testing Library (`@testing-library/react`), `jsdom`

---

## Core Features

- **Unified Accounts & Dark Mode:** One verified account can browse/apply to gigs and post/manage gigs (Apply is hidden on your own gigs). Includes a global Sun/Moon theme toggle (`ThemeContext`, persisted in `niva_theme`) switching between the low-glare warm earth palette and Warm Charcoal dark mode (`#141413` / `#1E1E1C`).
- **Browse, Onboarding Strip & Skeleton Loaders:** Search bar, quick **Online only** toggle switch, dismissible **"How Niva Works"** 3-step onboarding strip (`niva_onboarding_dismissed`), skeleton loading cards, scroll-position restoration when returning from gig details via **Back**, and a **Filter gigs** drawer supporting multi-select categories, multi-date picker + **Weekend only** toggle, minimum pay pills (`₹500+` to `₹5,000+`), timing (`Urgent` / `Flexible`), experience (`Beginner` / `Experienced`), work mode (`All` / `Online` / `Offline`), dependent **State / City** across all Indian states/UTs, physical handoff, minor eligibility, and sorting (`Newest`, `Highest pay`, `Closest`).
- **Gig Alerts / Saved Searches (`savedSearches`):** Clicking **Notify me** saves active Browse/Filter combinations to the `savedSearches` Firestore collection (or demo store).
- **Post, Edit, Manage & Repost Gigs:** Support for **Online**, **Offline**, and **Either** work modes, optional **Work-from-Home + physical pickup/delivery** (`hasPhysicalHandoff`, `handoffType`), optional `dueDate` reminder tags, **Close / Reopen**, **Duplicate gig**, and **Repost**.
- **Expired Gig Indicators:** Open gigs past their `date` or `dueDate` display an `Expired` pill badge across Browse, Saved Gigs, and My Posted Gigs with applying disabled.
- **Direct UPI Payments & In-App UPI QR Code:** Posters choose `UPI` (with optional **Offer advance payment** + custom **Advance %**) or `Cash`. Workers store a private UPI ID revealed only after acceptance (`users/{uid}/private/payout` synced to accepted `applications/{appId}/private/payout`); accepted posters get a `upi://pay` deep link, **Copy UPI ID**, and a **Show UPI QR** modal powered by `qrcode.react` (with crisp `#FFFFFF` scan frame in both light and dark modes), while both sides confirm via **Mark as Paid** -> **Confirm Payment Received** (`Paid ✓`).
- **1-to-1 Gig Chat, Read Receipts & In-Chat Safety:** Application chat (`applications/{id}/messages`) unlocks after acceptance with client-side compressed image uploads, preview thumbnails, lightbox zoom, unread count badges, and **Seen** read receipts (`readBy` / `seenAt`), paired with a real-time `NotificationBell` (new applicants, acceptance, completion, reviews, messages, direct invites). Includes an in-chat `⋮` menu for **Report user** (`userReports`) and **Block / Unblock user** (`blockedUsers`), disabling messaging cleanly when blocked.
- **Streamlined Profile Header, Availability & Unified Settings Sheet:** Clean 2-line Profile header displaying name, verified shield, rating summary, and **Availability** (`Available` / `Unavailable` / `Don't show`, also shown on applicant cards), plus a unified tags row (`Online & Offline`, up to 5 starter skill chips, and review tags) with UPI ID kept strictly inside **Edit profile**. Clicking the circular **Settings** (`⚙️`) button opens an iOS/Notion-style Settings sheet with **Account** (**Edit profile**, **Privacy & visibility** toggles, **Notifications** preferences, and **Blocked users** list with one-tap **Unblock**), **App & Data** (**Install app** when installable and **Download my data** exporting `niva-my-data.json`), and **Session & Danger Zone** (**Log out** and permanent **Delete account** with typed `DELETE` confirmation).
- **Saved Gigs, Saved Workers, Portfolio & Reviews:** Bookmark gigs under **My Applications → Saved**, bookmark reliable helpers to **Save worker** / send **Direct invites**, showcase up to 5 uploaded samples alongside verified Niva-completed gigs in **Past Work**, leave 1–5 star reviews with free-text tags, submit app feedback (`FeedbackModal`), and share gig links (**Copy link** / **Share to WhatsApp**).
- **Address Privacy & Global UX Polish:** Public cards show only general area/city (`workLocation`, `city`, `state`) while `exactAddress` stays in `tasks/{id}/private/location` until acceptance. All modals/drawers share `useModalBehavior` (`Escape`-to-close, backdrop click-outside with `stopPropagation`, stacked background scroll lock, primary-input auto-focus, and trigger focus return), forms enforce double-submit protection (`Posting...`, `Sending...`, `Saving...`, `Deleting...`), mobile form fields use `>= 16px` typography to prevent iOS Safari auto-zoom, and an **OfflineBanner** notifies users when offline (`"You're offline — some actions are paused"`).

---

## Safety & Trust

- **Email Verification:** Signups and logins enforce Firebase email verification (`sendEmailVerification`, `user.reload()`, `getIdToken(true)`); unverified accounts are routed to `/verify-email`, while unverified profiles show an `Unverified` badge with an `(i)` potential-risk popover.
- **Age-Tiered Guidance:** Minimum age `12`. Ages `12–14` see only non-harm gigs with mandatory guardian consent; ages `15–17` require guidance confirmation on possibly harmful work; adult-only hazards remain `18+`.
- **Two-Way Disputes, Chat Reports & Blocking:** Accepted/completed gigs support worker and poster **Report an issue** disputes (`disputes` collection, optional compressed screenshot), gig reporting (`reports`), in-chat user reporting (`userReports`), and mutual user blocking (`blockedUsers` / `blockedUids`, manageable from Chat or **Settings → Blocked users**).
- **Automated Guardrails & 15-Day Appeal Window:** Gigs reaching `reportCount >= 3` are automatically hidden (`status: "hidden"`, `autoFlagged: true`). Accounts accumulating `2+` strikes (`openDisputesCount` / `strikeCount >= 2` from disputes or spam/fake reports) are automatically restricted (`restricted: true`, blocking new posts and applications) and shown a **15-day** countdown banner (`RestrictedAppealBanner` + `AppealModal`) to submit explanation proof (`appeals` collection).
- **Private `/admin` Moderation:** UID-gated dashboard (`VITE_ADMIN_UID`) with **Pending**, **Disputes**, **Resolved**, and **Feedback** tabs to restore/hide flagged gigs, approve/reject appeals, resolve disputes, and review/delete submitted feedback.

---

## Firestore Collections & Rules

Security rules in [firestore.rules](firestore.rules) govern:

- `users/{userId}` — Profile doc (`availability`, `privacy`, `notificationPrefs`, `blockedUsers`, `blockedUids`, age-tier & safety fields), owner read/update/delete, plus `users/{userId}/private/{docId}` (`upiId` readable/writable/deletable only by owner)
- `tasks/{taskId}` — Gig listings (`status`, `workMode`, age-tier risk, `hasPhysicalHandoff`, `reportCount`), plus `tasks/{taskId}/private/{docId}` (`exactAddress` readable only by poster or `acceptedWorkerId`)
- `applications/{appId}` — Gig applications, status/payment tracking, `applications/{appId}/private/{docId}` (private worker UPI ID on acceptance), and `applications/{appId}/messages/{messageId}` (1-to-1 chat + `readBy`/`seenAt` updates)
- `savedSearches/{id}` — Owner-scoped Gig Alert filter subscriptions (`allow read, create, update, delete` where `userId == request.auth.uid`)
- `userReports/{id}` — In-chat user reports (`allow create` when `request.resource.data.reporterId == request.auth.uid`; admin-only `read, update, delete`)
- `reports/{reportId}`, `disputes/{disputeId}`, `appeals/{appealId}` — Safety reports, two-way disputes, and 15-day appeal submissions
- `reviews/{reviewId}` & `notifications/{notificationId}` — Two-way ratings/tags and real-time in-app notifications
- `feedback/{feedbackId}` — Publicly creatable app feedback/bug reports, admin-only `read, delete`

---

## Folder Structure

```text
Niva/
├── .env.example                    # Environment variable template (Firebase + VITE_ADMIN_UID)
├── .gitignore
├── firebase.json                   # Firebase CLI config (firestore, storage)
├── firestore.indexes.json          # Firestore composite indexes
├── firestore.rules                 # Auth, verification, privacy, savedSearches, userReports & admin rules
├── storage.rules                   # Avatar and compressed attachment upload rules
├── index.html                      # Entry HTML, PWA manifest/OG meta tags, and Google Fonts
├── package.json                    # Scripts and dependencies (including qrcode.react)
├── vite.config.js                  # Vite + manual chunking + Vitest configuration
├── README.md
├── public/
│   ├── manifest.webmanifest        # PWA app manifest
│   ├── sw.js                       # Service worker caching app shell while bypassing Firebase APIs
│   ├── og-image.png                # Social share preview banner
│   ├── apple-touch-icon.png
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon.svg
├── scripts/
│   ├── seedFirestore.mjs           # Seed data helper script for Firestore
│   └── serveDist.mjs               # Node HTTP SPA server (Render start target + /healthz)
├── tests/
│   ├── nivaCoreLoop.test.js        # Service, validator, dispute, moderation, guardrail, and rules tests
│   └── screensRender.test.jsx      # React UI rendering, modal polish, Settings, and end-to-end tests
└── src/
    ├── App.jsx                     # Route table, OfflineBanner, and ScrollManager
    ├── main.jsx                    # React root mount + service worker registration
    ├── firebase.js                 # Firebase Auth, Firestore, Storage setup & test/demo detection
    ├── data/
    │   └── locations.js            # All-India States/UTs and city mappings
    ├── context/
    │   ├── AuthContext.jsx         # Auth session, profile auto-creation, notifications & saved state
    │   └── ThemeContext.jsx        # Light / Warm Charcoal dark mode state & localStorage persistence
    ├── routes/
    │   └── ProtectedRoute.jsx      # Guest, auth, and verified-email route guards
    ├── hooks/
    │   ├── useApplications.js      # Fetch worker or gig applications
    │   ├── useInstallPrompt.js     # PWA beforeinstallprompt & iOS Safari detection hook
    │   ├── useModalBehavior.js     # Escape/backdrop dismiss, scroll lock, auto-focus & focus restore
    │   ├── useProfile.js           # Fetch user profile and reviews
    │   └── useTasks.js             # Fetch browse or poster-owned gigs
    ├── services/
    │   ├── adminService.js         # Admin queue queries, gig restore/hide, dispute/appeal actions
    │   ├── alertService.js         # Gig Alert / Saved Search persistence (`savedSearches`)
    │   ├── appealService.js        # 15-day appeal window helpers and appeal proof submission
    │   ├── applicationService.js   # Apply, withdraw, accept, work-done, and UPI payment state
    │   ├── attachmentService.js    # Client-side image compression (<canvas>) & Storage uploads
    │   ├── authService.js          # Signup, login, verification reload, reset & account deletion
    │   ├── chatService.js          # 1-to-1 chat messages, images, read receipts & block enforcement
    │   ├── demoStore.js            # Local browser persistence (`niva_demo_db_v2`) + seed migration
    │   ├── disputeService.js       # Two-way dispute creation and lookups
    │   ├── feedbackService.js      # App feedback & rating submission and admin lookups
    │   ├── notificationService.js  # Real-time notifications (`onSnapshot`, prefs & mark read)
    │   ├── reviewService.js        # Reviews, free-text tags, and rating averages
    │   ├── safetyService.js        # Gig/user reports (`reports`, `userReports`), blocks & strike restrictions
    │   ├── taskService.js          # Create, edit, filter, close/reopen, complete & exactAddress reads
    │   └── userService.js          # Profiles, availability, privacy/notification prefs, UPI IDs, data export, saved gigs/workers & portfolio
    ├── components/
    │   ├── layout/                 # BottomNav, FeedbackModal, InstallPrompt, NotificationBell, OfflineBanner, PageShell, StickyCta, TopNav
    │   ├── people/                 # ApplicantCard, Avatar, PhotoUpload, RatingStars, ReviewModal, SettingsModal
    │   ├── safety/                 # AppealModal, GuardianConsentBox, ReportBlockMenu, RestrictedAppealBanner, VerifiedBadge
    │   ├── task/                   # DirectUpiPaymentBox (with UPI QR modal), DisputeModal, FilterBar, FilterDrawer, GigChatDrawer, GigProgressTracker, TaskCard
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
