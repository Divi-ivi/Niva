import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { TASK_STATUSES } from '../utils/constants';
import { toJsDate } from '../utils/format';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { createNotification, NOTIFICATION_TYPES } from './notificationService';
import { getUsersMap } from './userService';

export function normalizeQuickTags(input) {
  const list = Array.isArray(input)
    ? input
    : typeof input === 'string'
    ? input.split(',')
    : [];
  const seen = new Set();
  const result = [];

  for (const raw of list) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 6) break;
  }

  return result;
}

export function computeTopTagsFromReviews(reviews = [], limit = 5) {
  const counts = {};
  const labels = {};
  for (const rev of reviews) {
    const tags = Array.isArray(rev?.tags) ? rev.tags : [];
    for (const tag of tags) {
      const clean = String(tag || '').trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      counts[key] = (counts[key] || 0) + 1;
      if (!labels[key]) labels[key] = clean;
    }
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || labels[a[0]].localeCompare(labels[b[0]]))
    .slice(0, limit)
    .map(([key]) => labels[key]);
}

function mergeTagCounts(existingTagCounts = {}, addedTags = []) {
  const next = { ...(existingTagCounts || {}) };
  for (const tag of addedTags) {
    const clean = String(tag || '').trim();
    if (!clean) continue;
    next[clean] = (Number(next[clean]) || 0) + 1;
  }
  const topTags = Object.entries(next)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([label]) => label);
  return { tagCounts: next, topTags };
}

export async function getReviewByTaskAndReviewer(taskId, reviewerId) {
  if (!taskId || !reviewerId) return null;
  const reviewId = `${taskId}_${reviewerId}`;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return store.reviews[reviewId] ? { ...store.reviews[reviewId] } : null;
  }

  const snap = await getDoc(doc(db, 'reviews', reviewId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function submitReview({
  taskId,
  reviewerProfile,
  rating,
  tags = [],
  comment = '',
}) {
  if (!taskId || !reviewerProfile?.uid) {
    throw new Error('Missing gig or reviewer info.');
  }
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    throw new Error('Please choose a star rating from 1 to 5.');
  }

  let task = null;
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    task = store.tasks[taskId] ? { ...store.tasks[taskId] } : null;
  } else {
    const snap = await getDoc(doc(db, 'tasks', taskId));
    task = snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }

  if (!task) throw new Error('Gig not found.');
  if (task.status !== TASK_STATUSES.COMPLETED) {
    throw new Error('Reviews are allowed only after a gig is marked completed.');
  }

  const isPoster = reviewerProfile.uid === task.posterId;
  const isAcceptedWorker = reviewerProfile.uid === task.acceptedWorkerId;
  if (!isPoster && !isAcceptedWorker) {
    throw new Error('Only the poster and the accepted worker can review this gig.');
  }

  const revieweeId = isPoster ? task.acceptedWorkerId : task.posterId;
  if (!revieweeId) {
    throw new Error('Could not identify who to review for this gig.');
  }

  const reviewId = `${taskId}_${reviewerProfile.uid}`;
  const cleanComment = (comment || '').trim().slice(0, 500);
  const cleanTags = normalizeQuickTags(tags);
  const reviewerRole = isPoster ? 'poster' : 'worker';

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.reviews[reviewId]) {
      throw new Error('You have already reviewed this gig.');
    }
    const reviewDoc = {
      id: reviewId,
      gigId: taskId,
      taskId,
      fromUserId: reviewerProfile.uid,
      reviewerId: reviewerProfile.uid,
      toUserId: revieweeId,
      revieweeId,
      role: reviewerRole,
      rating: numRating,
      tags: cleanTags,
      comment: cleanComment,
      createdAt: new Date().toISOString(),
    };
    store.reviews[reviewId] = reviewDoc;

    const reviewee = store.users[revieweeId];
    if (reviewee) {
      const oldCount = Number(reviewee.ratingCount || 0);
      const oldAvg = Number(reviewee.ratingAvg || 0);
      const newCount = oldCount + 1;
      const newAvg = Number(((oldAvg * oldCount + numRating) / newCount).toFixed(2));
      const { tagCounts, topTags } = mergeTagCounts(
        reviewee.tagCounts,
        cleanTags
      );
      store.users[revieweeId] = {
        ...reviewee,
        ratingCount: newCount,
        ratingAvg: newAvg,
        tagCounts,
        topTags,
      };
    }

    saveDemoDb(store);
    try {
      await createNotification({
        userId: revieweeId,
        fromUserId: reviewerProfile.uid,
        type: NOTIFICATION_TYPES.NEW_REVIEW,
        title: 'New review received',
        message: `You received a ${numRating}-star review on ${task.title}`,
        gigId: taskId,
      });
    } catch {
      // ignore non-fatal notification failure
    }
    return reviewDoc;
  }

  const reviewRef = doc(db, 'reviews', reviewId);
  const existing = await getDoc(reviewRef);
  if (existing.exists()) {
    throw new Error('You have already reviewed this gig.');
  }

  await setDoc(reviewRef, {
    gigId: taskId,
    taskId,
    fromUserId: reviewerProfile.uid,
    reviewerId: reviewerProfile.uid,
    toUserId: revieweeId,
    revieweeId,
    role: reviewerRole,
    rating: numRating,
    tags: cleanTags,
    comment: cleanComment,
    createdAt: serverTimestamp(),
  });

  // Update reviewee ratingAvg, ratingCount, and quick tag summary
  const revieweeRef = doc(db, 'users', revieweeId);
  const revieweeSnap = await getDoc(revieweeRef);
  if (revieweeSnap.exists()) {
    const data = revieweeSnap.data();
    const oldCount = Number(data.ratingCount || 0);
    const oldAvg = Number(data.ratingAvg || 0);
    const newCount = oldCount + 1;
    const newAvg = Number(((oldAvg * oldCount + numRating) / newCount).toFixed(2));
    const { tagCounts, topTags } = mergeTagCounts(data.tagCounts, cleanTags);
    await updateDoc(revieweeRef, {
      ratingCount: newCount,
      ratingAvg: newAvg,
      tagCounts,
      topTags,
    });
  }

  try {
    await createNotification({
      userId: revieweeId,
      fromUserId: reviewerProfile.uid,
      type: NOTIFICATION_TYPES.NEW_REVIEW,
      title: 'New review received',
      message: `You received a ${numRating}-star review on ${task.title}`,
      gigId: taskId,
    });
  } catch {
    // ignore non-fatal notification failure
  }

  return {
    id: reviewId,
    gigId: taskId,
    taskId,
    fromUserId: reviewerProfile.uid,
    reviewerId: reviewerProfile.uid,
    toUserId: revieweeId,
    revieweeId,
    role: reviewerRole,
    rating: numRating,
    tags: cleanTags,
    comment: cleanComment,
    createdAt: new Date().toISOString(),
  };
}

export async function getReviewsForUser(userId) {
  if (!userId) return [];

  let reviews = [];
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    reviews = Object.values(store.reviews).filter((r) => r.revieweeId === userId);
  } else {
    const snap = await getDocs(
      query(collection(db, 'reviews'), where('revieweeId', '==', userId))
    );
    reviews = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const reviewersMap = await getUsersMap(reviews.map((r) => r.reviewerId));
  const enriched = reviews.map((r) => ({
    ...r,
    reviewerName: reviewersMap[r.reviewerId]?.name || 'Niva Member',
    reviewerPhotoURL: reviewersMap[r.reviewerId]?.photoURL || '',
  }));

  return enriched.sort((a, b) => {
    const da = toJsDate(a.createdAt)?.getTime() || 0;
    const dbTime = toJsDate(b.createdAt)?.getTime() || 0;
    return dbTime - da;
  });
}
