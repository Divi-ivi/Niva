import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db, isFirebaseConfigured, shouldUseFirestore } from '../firebase';
import { toJsDate } from '../utils/format';
import { loadDemoDb, saveDemoDb } from './demoStore';

export const FEEDBACK_TYPES = [
  { value: 'bug', label: 'Bug' },
  { value: 'idea', label: 'Idea' },
  { value: 'comment', label: 'Comment' },
];

export async function submitFeedback({
  message = '',
  type = 'bug',
  rating = null,
  userId = null,
  pageUrl = '',
}) {
  const cleanMessage = String(message || '').trim().slice(0, 1000);
  const validType = FEEDBACK_TYPES.some((t) => t.value === type) ? type : 'bug';

  let cleanRating = null;
  if (rating !== null && rating !== undefined && rating !== '' && rating !== 0) {
    const num = Number(rating);
    if (!Number.isFinite(num) || num < 1 || num > 5) {
      throw new Error('Rating must be between 1 and 5 stars.');
    }
    cleanRating = Math.round(num);
  }

  if (!cleanMessage && cleanRating === null) {
    throw new Error('Please add a rating or write a message.');
  }

  const resolvedPageUrl =
    String(pageUrl || '').trim() ||
    (typeof window !== 'undefined' ? window.location.href : '');

  const payload = {
    message: cleanMessage,
    type: validType,
    rating: cleanRating,
    userId: userId || null,
    pageUrl: resolvedPageUrl,
  };

  if (!isFirebaseConfigured || !db) {
    const store = loadDemoDb();
    store.feedback = store.feedback || {};
    const id = `feedback_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    store.feedback[id] = record;
    saveDemoDb(store);
    return record;
  }

  const ref = await addDoc(collection(db, 'feedback'), {
    ...payload,
    createdAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    ...payload,
    createdAt: new Date().toISOString(),
  };
}

export async function fetchFeedbackEntries() {
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return Object.values(store.feedback || {}).sort(
      (a, b) =>
        (toJsDate(b.createdAt)?.getTime() || 0) -
        (toJsDate(a.createdAt)?.getTime() || 0)
    );
  }

  const snap = await getDocs(
    query(collection(db, 'feedback'), orderBy('createdAt', 'desc'))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function deleteFeedbackEntry(feedbackId) {
  if (!feedbackId) return;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.feedback?.[feedbackId]) {
      delete store.feedback[feedbackId];
      saveDemoDb(store);
    }
    return;
  }

  await deleteDoc(doc(db, 'feedback', feedbackId));
}
