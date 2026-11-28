/**
 * Optional Firestore seed helper for Phase 9 demo deployment.
 * Run with Firebase Admin SDK or adapt to your Firebase project credentials:
 *   GOOGLE_APPLICATION_CREDENTIALS=./serviceAccount.json node scripts/seedFirestore.mjs
 */
import { SEED_APPLICATIONS, SEED_REVIEWS, SEED_TASKS, SEED_USERS } from '../src/utils/seedData.js';

console.log(
  `Niva seed payload ready: ${SEED_USERS.length} users, ${SEED_TASKS.length} tasks, ` +
    `${SEED_APPLICATIONS.length} applications, ${SEED_REVIEWS.length} reviews.`
);
console.log(
  'To seed a live Firebase project, initialize firebase-admin with your service account and write SEED_USERS, SEED_TASKS, SEED_APPLICATIONS, and SEED_REVIEWS to Firestore.'
);
