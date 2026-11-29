# niva — Work that fits your life.

Short-term flexible gigs for teens, students, homemakers, and small local businesses.

## Tech Stack

- **Frontend:** React 18 (Vite, JavaScript) + React Router
- **Backend / Auth / Storage:** Firebase (Auth, Firestore, Storage)
- **Styling:** Plain CSS with warm earth design tokens (`src/styles/tokens.css`, `base.css`, `components.css`)
- **Icons:** `lucide-react`

## Local Setup & Running

1. Install dependencies:
   ```bash
   npm install
   ```

2. Run in local demo preview mode (no Firebase setup needed yet):
   ```bash
   npm run dev
   ```
   When `.env` is empty or unconfigured, Niva runs with localStorage persistence pre-seeded with 6 demo users (`meera@niva.demo`, `rohan@niva.demo`, `vikram@niva.demo`, `ananya@niva.demo`, `aarav@niva.demo`, `diya@niva.demo` — password `demo123`) and 43 sample gigs across 14 categories.

3. Run tests and production build:
   ```bash
   npm test
   npm run build
   ```

## Connecting Real Firebase

1. Create a Firebase project and enable **Authentication (Email/Password)**, **Cloud Firestore**, and **Firebase Storage**.
2. Copy `.env.example` to `.env` (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Fill in your web app credentials (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`).
4. Deploy Firestore & Storage security rules and composite indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes,storage
   ```
5. Optionally seed the 4 sample users and 8 gigs into Firestore using `scripts/seedFirestore.mjs` with a Firebase service account or Firebase Emulator.

## Project Structure

- `src/styles/` — Design tokens, layout rules, and component CSS (zero `#FFFFFF` surfaces)
- `src/utils/` — Shared `constants.js`, `validators.js`, `format.js`, and `seedData.js`
- `src/services/` — All Firebase Auth, Firestore, Storage, and demo fallback calls
- `src/hooks/` — `useTasks`, `useApplications`, `useProfile`
- `src/components/` — `layout/`, `ui/`, `task/`, `people/`, `safety/`
- `src/pages/` — All 16 screens matching the Niva Master Plan
- `firestore.rules` & `storage.rules` — Server-side role, minor-friendly, duplicate-ID, and ownership enforcement

## MVP Guardrails

- Phone verification is a **demo placeholder** (any 6-digit code works); the Verified badge does not imply government ID checks.
- Payments are **simulated only** (`Mark paid (simulated)`); no real money moves.
- No live chat or admin dashboard in the MVP (see `/coming-soon`).
