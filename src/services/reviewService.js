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
import { db, isFirebaseConfigured } from '../firebase';
import { TASK_STATUSES } from '../utils/constants';
import { toJsDate } from '../utils/format';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { getUsersMap } from './userService';

export async function getReviewByTaskAndReviewer(taskId, reviewerId) {
  if (!taskId || !reviewerId) return null;
  const reviewId = `${taskId}_${reviewerId}`;

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    return store.reviews[reviewId] ? { ...store.reviews[reviewId] } : null;
  }

  const snap = await getDoc(doc(db, 'reviews', reviewId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function submitReview({ taskId, reviewerProfile, rating, comment }) {
  if (!taskId || !reviewerProfile?.uid) {
    throw new Error('Missing gig or reviewer info.');
  }
  const numRating = Number(rating);
  if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
    throw new Error('Please choose a star rating from 1 to 5.');
  }

  let task = null;
  if (!isFirebaseConfigured) {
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

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    if (store.reviews[reviewId]) {
      throw new Error('You have already reviewed this gig.');
    }
    const reviewDoc = {
      id: reviewId,
      taskId,
      reviewerId: reviewerProfile.uid,
      revieweeId,
      rating: numRating,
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
      store.users[revieweeId] = {
        ...reviewee,
        ratingCount: newCount,
        ratingAvg: newAvg,
      };
    }

    saveDemoDb(store);
    return reviewDoc;
  }

  const reviewRef = doc(db, 'reviews', reviewId);
  const existing = await getDoc(reviewRef);
  if (existing.exists()) {
    throw new Error('You have already reviewed this gig.');
  }

  await setDoc(reviewRef, {
    taskId,
    reviewerId: reviewerProfile.uid,
    revieweeId,
    rating: numRating,
    comment: cleanComment,
    createdAt: serverTimestamp(),
  });

  // Update reviewee ratingAvg and ratingCount
  const revieweeRef = doc(db, 'users', revieweeId);
  const revieweeSnap = await getDoc(revieweeRef);
  if (revieweeSnap.exists()) {
    const data = revieweeSnap.data();
    const oldCount = Number(data.ratingCount || 0);
    const oldAvg = Number(data.ratingAvg || 0);
    const newCount = oldCount + 1;
    const newAvg = Number(((oldAvg * oldCount + numRating) / newCount).toFixed(2));
    await updateDoc(revieweeRef, {
      ratingCount: newCount,
      ratingAvg: newAvg,
    });
  }

  return {
    id: reviewId,
    taskId,
    reviewerId: reviewerProfile.uid,
    revieweeId,
    rating: numRating,
    comment: cleanComment,
    createdAt: new Date().toISOString(),
  };
}

export async function getReviewsForUser(userId) {
  if (!userId) return [];

  let reviews = [];
  if (!isFirebaseConfigured) {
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
