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
  writeBatch,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, shouldUseFirestore } from '../firebase';
import {
  AGE_TIERS,
  APPLICATION_STATUSES,
  PAYMENT_STATUSES,
  TASK_STATUSES,
} from '../utils/constants';
import { toJsDate } from '../utils/format';
import {
  canAgeTierAccessTask,
  getTaskRiskLevel,
  getTaskWorkMode,
  getUserAgeTier,
  isTaskExpired,
  needsTaskGuidance,
  taskNeedsLocation,
} from '../utils/validators';
import { prepareAttachments } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { buildDisputesByApplicationMap, getDisputesForUser } from './disputeService';
import { createNotification, NOTIFICATION_TYPES } from './notificationService';
import { getReviewByTaskAndReviewer } from './reviewService';
import { isBlockedBetween } from './safetyService';
import { getTaskPrivateAddress } from './taskService';
import {
  getPrivateUpiId,
  getProfileAvailability,
  getProfilePrivacy,
  getUserProfile,
  getUsersMap,
  incrementUserReliabilityStat,
} from './userService';

function sortNewest(list) {
  return [...list].sort((a, b) => {
    const da = toJsDate(a.createdAt)?.getTime() || 0;
    const dbTime = toJsDate(b.createdAt)?.getTime() || 0;
    return dbTime - da;
  });
}

function sanitizeReferenceGig(referenceGig) {
  if (!referenceGig || !referenceGig.taskId || !referenceGig.title) return null;
  return {
    taskId: String(referenceGig.taskId),
    title: String(referenceGig.title).slice(0, 120),
    category: String(referenceGig.category || ''),
    posterRating: Number(referenceGig.posterRating || 0),
    posterTags: Array.isArray(referenceGig.posterTags)
      ? referenceGig.posterTags.map((t) => String(t)).slice(0, 6)
      : [],
  };
}

export async function applyToTask({
  task,
  workerProfile,
  message,
  attachmentFiles = [],
  guidanceAcknowledged = false,
  referenceGig = null,
}) {
  if (!workerProfile?.uid) {
    throw new Error('Please log in to apply to gigs.');
  }
  if (isFirebaseConfigured && !auth?.currentUser?.emailVerified) {
    throw new Error('Please verify your email address before applying to gigs.');
  }
  const latestWorker = await getUserProfile(workerProfile.uid).catch(() => null);
  if (workerProfile.restricted || latestWorker?.restricted) {
    throw new Error(
      'Your account is temporarily paused. Submit an appeal from your banner before applying to gigs.'
    );
  }
  if (!task || task.status !== TASK_STATUSES.OPEN) {
    throw new Error('This gig is no longer accepting applications.');
  }
  if (isTaskExpired(task)) {
    throw new Error('This gig has expired and is no longer accepting applications.');
  }
  if (task.posterId === workerProfile.uid) {
    throw new Error('You cannot apply to a gig you posted yourself.');
  }

  const ageTier = getUserAgeTier(workerProfile);
  const risk = getTaskRiskLevel(task);

  if (!canAgeTierAccessTask(ageTier, task)) {
    if (ageTier === AGE_TIERS.YOUNG_MINOR) {
      throw new Error(
        'Workers aged 12–14 can only apply to non-harm gigs (no cooking, baking, electrical, or possibly harmful work).'
      );
    }
    throw new Error(
      'This gig involves cooking, baking, electrical, or adult-only hazards (18+ only).'
    );
  }

  if (needsTaskGuidance(ageTier, task) && !guidanceAcknowledged) {
    throw new Error(
      ageTier === AGE_TIERS.YOUNG_MINOR
        ? 'Please confirm guardian guidance for 12–14 age-group work before applying.'
        : 'Please confirm safety guidance for possibly harmful work before applying.'
    );
  }

  const poster = await getUserProfile(task.posterId);
  if (isBlockedBetween(workerProfile, poster)) {
    throw new Error('You cannot apply to this gig.');
  }

  const appId = `${task.id}_${workerProfile.uid}`;
  const cleanMessage = (message || '').trim();
  if (cleanMessage.length < 5) {
    throw new Error('Add a short intro note (at least 5 characters).');
  }

  const attachments = await prepareAttachments(
    workerProfile.uid,
    'applications',
    attachmentFiles
  );

  const sanitizedRef = sanitizeReferenceGig(referenceGig);
  const nowIso = new Date().toISOString();
  const workerSavedUpi = await getPrivateUpiId(workerProfile.uid).catch(
    () => ''
  );

  const payload = {
    taskId: task.id,
    posterId: task.posterId,
    workerId: workerProfile.uid,
    workerName: workerProfile.name || 'Worker',
    workerPhotoURL: workerProfile.photoURL || '',
    workerRating: Number(workerProfile.ratingAvg || 0),
    workerSkills: Array.isArray(workerProfile.skills) ? workerProfile.skills : [],
    message: cleanMessage,
    attachments,
    guidanceAcknowledged: Boolean(guidanceAcknowledged),
    referenceGig: sanitizedRef,
    workerMarkedDone: false,
    paymentStatus: PAYMENT_STATUSES.UNPAID,
    status: APPLICATION_STATUSES.PENDING,
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.applications[appId]) {
      throw new Error('You have already applied to this gig.');
    }
    const created = {
      id: appId,
      ...payload,
      appliedAt: nowIso,
      createdAt: nowIso,
    };
    store.applications[appId] = created;
    if (workerSavedUpi) {
      store.applicationPrivatePayouts = store.applicationPrivatePayouts || {};
      store.applicationPrivatePayouts[appId] = {
        upiId: workerSavedUpi,
        workerId: workerProfile.uid,
      };
    }
    saveDemoDb(store);
    try {
      await createNotification({
        userId: task.posterId,
        fromUserId: workerProfile.uid,
        type: NOTIFICATION_TYPES.NEW_APPLICANT,
        title: 'New applicant on your gig',
        message: `Someone applied to ${task.title}`,
        gigId: task.id,
      });
    } catch {
      // ignore non-fatal notification failure
    }
    return created;
  }

  const ref = doc(db, 'applications', appId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error('You have already applied to this gig.');
  }

  await setDoc(ref, {
    ...payload,
    appliedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  if (workerSavedUpi) {
    try {
      await setDoc(doc(db, 'applications', appId, 'private', 'payout'), {
        upiId: workerSavedUpi,
        workerId: workerProfile.uid,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore non-fatal subdoc write error
    }
  }
  try {
    await createNotification({
      userId: task.posterId,
      fromUserId: workerProfile.uid,
      type: NOTIFICATION_TYPES.NEW_APPLICANT,
      title: 'New applicant on your gig',
      message: `Someone applied to ${task.title}`,
      gigId: task.id,
    });
  } catch {
    // ignore non-fatal notification failure
  }
  return { id: appId, ...payload, appliedAt: nowIso, createdAt: nowIso };
}

export async function getApplicationForTaskAndWorker(taskId, workerId) {
  if (!taskId || !workerId) return null;
  const appId = `${taskId}_${workerId}`;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return store.applications[appId] ? { ...store.applications[appId] } : null;
  }

  const snap = await getDoc(doc(db, 'applications', appId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getApplicationPrivateUpiId(appId) {
  if (!appId) return '';

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return store.applicationPrivatePayouts?.[appId]?.upiId || '';
  }

  try {
    const snap = await getDoc(doc(db, 'applications', appId, 'private', 'payout'));
    if (!snap.exists()) return '';
    return snap.data()?.upiId || '';
  } catch {
    return '';
  }
}

export async function getApplicationsForTask(taskId, posterProfile) {
  if (!taskId || !posterProfile?.uid) return [];

  let apps = [];
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    apps = Object.values(store.applications).filter(
      (a) =>
        a.taskId === taskId &&
        a.posterId === posterProfile.uid &&
        a.status !== APPLICATION_STATUSES.WITHDRAWN
    );
  } else {
    const snap = await getDocs(
      query(
        collection(db, 'applications'),
        where('taskId', '==', taskId),
        where('posterId', '==', posterProfile.uid)
      )
    );
    apps = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((a) => a.status !== APPLICATION_STATUSES.WITHDRAWN);
  }

  const [workersMap, disputesList] = await Promise.all([
    getUsersMap(apps.map((a) => a.workerId)),
    getDisputesForUser(posterProfile.uid).catch(() => []),
  ]);
  const disputesByApp = buildDisputesByApplicationMap(disputesList);

  const enriched = apps
    .filter(
      (app) =>
        ['accepted', 'completed'].includes(app.status) ||
        !isBlockedBetween(posterProfile, workersMap[app.workerId])
    )
    .map((app) => {
      const worker = workersMap[app.workerId];
      const workerPrivacy = getProfilePrivacy(worker);
      const dispute = disputesByApp[app.id] || null;
      return {
        ...app,
        workerMarkedDone: Boolean(app.workerMarkedDone),
        paymentStatus: app.paymentStatus || PAYMENT_STATUSES.UNPAID,
        workerUpiId: '',
        hasDispute: Boolean(dispute),
        dispute,
        workerPrivacy,
        workerAvailability: getProfileAvailability(worker),
        workerName: worker?.name || app.workerName,
        workerPhotoURL: worker?.photoURL ?? app.workerPhotoURL ?? '',
        workerRating: Number(worker?.ratingAvg ?? app.workerRating ?? 0),
        workerRatingCount: Number(worker?.ratingCount || 0),
        workerCompletedGigs: Number(
          worker?.completedGigsCount ?? worker?.ratingCount ?? 0
        ),
        workerVerified: Boolean(worker?.phoneVerified),
        workerSkills: workerPrivacy.showSkills
          ? worker?.skills?.length
            ? worker.skills
            : app.workerSkills || []
          : [],
      };
    });

  // Reveal worker's private UPI ID ONLY if their application is accepted
  await Promise.all(
    enriched.map(async (app) => {
      if (app.status === APPLICATION_STATUSES.ACCEPTED) {
        app.workerUpiId = await getApplicationPrivateUpiId(app.id);
      }
    })
  );

  return sortNewest(enriched);
}

export async function getApplicationsForWorker(workerProfile) {
  if (!workerProfile?.uid) return [];

  let apps = [];
  let tasksMap = {};

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    apps = Object.values(store.applications).filter(
      (a) => a.workerId === workerProfile.uid
    );
    tasksMap = store.tasks;
  } else {
    const snap = await getDocs(
      query(collection(db, 'applications'), where('workerId', '==', workerProfile.uid))
    );
    apps = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const uniqueTaskIds = [...new Set(apps.map((a) => a.taskId))];
    await Promise.all(
      uniqueTaskIds.map(async (tid) => {
        try {
          const tSnap = await getDoc(doc(db, 'tasks', tid));
          if (tSnap.exists()) {
            tasksMap[tid] = { id: tSnap.id, ...tSnap.data() };
          }
        } catch {
          // ignore
        }
      })
    );
  }

  const [postersMap, disputesList, ownUpiId] = await Promise.all([
    getUsersMap(apps.map((a) => a.posterId)),
    getDisputesForUser(workerProfile.uid).catch(() => []),
    getPrivateUpiId(workerProfile.uid).catch(() => ''),
  ]);
  const disputesByApp = buildDisputesByApplicationMap(disputesList);

  const enriched = apps
    .filter(
      (app) =>
        ['accepted', 'completed'].includes(app.status) ||
        !isBlockedBetween(workerProfile, postersMap[app.posterId])
    )
    .map((app) => {
      const dispute = disputesByApp[app.id] || null;
      return {
        ...app,
        workerMarkedDone: Boolean(app.workerMarkedDone),
        paymentStatus: app.paymentStatus || PAYMENT_STATUSES.UNPAID,
        hasDispute: Boolean(dispute),
        dispute,
        workerUpiId:
          app.status === APPLICATION_STATUSES.ACCEPTED ? ownUpiId : '',
        task: tasksMap[app.taskId]
          ? { ...tasksMap[app.taskId], exactAddress: '' }
          : null,
      };
    });

  await Promise.all(
    enriched.map(async (app) => {
      if (
        app.status === APPLICATION_STATUSES.ACCEPTED &&
        app.task &&
        app.task.acceptedWorkerId === workerProfile.uid &&
        [TASK_STATUSES.ASSIGNED, TASK_STATUSES.COMPLETED].includes(
          app.task.status
        ) &&
        taskNeedsLocation(app.task)
      ) {
        app.task.exactAddress = await getTaskPrivateAddress(app.taskId);
      }
    })
  );

  return sortNewest(enriched);
}

export async function getCompletedSimilarGigsForWorker(
  workerProfile,
  targetTask
) {
  if (!workerProfile?.uid || !targetTask) return [];

  const workerApps = await getApplicationsForWorker(workerProfile);
  const completedAccepted = workerApps.filter(
    (app) =>
      app.status === APPLICATION_STATUSES.ACCEPTED &&
      app.task &&
      app.task.id !== targetTask.id &&
      app.task.status === TASK_STATUSES.COMPLETED
  );

  if (completedAccepted.length === 0) return [];

  const skillTokens = (
    Array.isArray(workerProfile.skills) ? workerProfile.skills : []
  ).map((s) => s.trim().toLowerCase());
  const targetText = `${targetTask.category || ''} ${
    targetTask.title || ''
  }`.toLowerCase();

  const similar = completedAccepted.filter((app) => {
    const t = app.task;
    if (targetTask.category && t.category === targetTask.category) return true;
    const pastText = `${t.category || ''} ${t.title || ''}`.toLowerCase();
    return skillTokens.some(
      (sk) => sk && pastText.includes(sk) && targetText.includes(sk)
    );
  });

  const withRatings = await Promise.all(
    similar.map(async (app) => {
      const posterRev = await getReviewByTaskAndReviewer(
        app.task.id,
        app.task.posterId
      ).catch(() => null);
      return {
        taskId: app.task.id,
        title: app.task.title,
        category: app.task.category,
        posterRating: Number(posterRev?.rating || 0),
        posterTags: Array.isArray(posterRev?.tags) ? posterRev.tags : [],
        completedAt: app.task.completedAt || app.completedAt || app.task.date || '',
      };
    })
  );

  return withRatings;
}

export async function withdrawApplication(applicationId, workerUid) {
  if (!applicationId || !workerUid) throw new Error('Invalid application.');

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const app = store.applications[applicationId];
    if (!app) throw new Error('Application not found.');
    if (app.workerId !== workerUid) throw new Error('Not authorized.');
    if (app.status !== APPLICATION_STATUSES.PENDING) {
      throw new Error('Only pending applications can be withdrawn.');
    }
    store.applications[applicationId] = {
      ...app,
      status: APPLICATION_STATUSES.WITHDRAWN,
    };
    saveDemoDb(store);
    return store.applications[applicationId];
  }

  const ref = doc(db, 'applications', applicationId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Application not found.');
  const app = snap.data();
  if (app.workerId !== workerUid) throw new Error('Not authorized.');
  if (app.status !== APPLICATION_STATUSES.PENDING) {
    throw new Error('Only pending applications can be withdrawn.');
  }
  await updateDoc(ref, { status: APPLICATION_STATUSES.WITHDRAWN });
  return { id: snap.id, ...app, status: APPLICATION_STATUSES.WITHDRAWN };
}

export async function acceptApplicant({ taskId, applicationId, posterUid }) {
  if (!taskId || !applicationId || !posterUid) {
    throw new Error('Missing application or gig information.');
  }
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const task = store.tasks[taskId];
    const chosen = store.applications[applicationId];
    if (!task || !chosen) throw new Error('Gig or applicant not found.');
    if (task.posterId !== posterUid) {
      throw new Error('Only the gig poster can accept an applicant.');
    }
    if (task.status !== TASK_STATUSES.OPEN) {
      throw new Error('An applicant has already been accepted for this gig.');
    }
    if (chosen.status !== APPLICATION_STATUSES.PENDING) {
      throw new Error('Only pending applicants can be accepted.');
    }

    store.tasks[taskId] = {
      ...task,
      status: TASK_STATUSES.ASSIGNED,
      acceptedWorkerId: chosen.workerId,
      acceptedAt: nowIso,
    };

    Object.keys(store.applications).forEach((id) => {
      const item = store.applications[id];
      if (item.taskId === taskId) {
        if (id === applicationId) {
          store.applications[id] = {
            ...item,
            status: APPLICATION_STATUSES.ACCEPTED,
            acceptedAt: nowIso,
          };
        } else if (item.status === APPLICATION_STATUSES.PENDING) {
          store.applications[id] = { ...item, status: APPLICATION_STATUSES.REJECTED };
        }
      }
    });

    saveDemoDb(store);
    try {
      await createNotification({
        userId: chosen.workerId,
        fromUserId: posterUid,
        type: NOTIFICATION_TYPES.APPLICATION_ACCEPTED,
        title: 'Application accepted',
        message: `You were accepted for ${task.title}! Tap to view exact address.`,
        gigId: taskId,
      });
    } catch {
      // ignore non-fatal notification failure
    }
    return store.tasks[taskId];
  }

  const taskRef = doc(db, 'tasks', taskId);
  const taskSnap = await getDoc(taskRef);
  if (!taskSnap.exists()) throw new Error('Gig not found.');
  const task = taskSnap.data();
  if (task.posterId !== posterUid) {
    throw new Error('Only the gig poster can accept an applicant.');
  }
  if (task.status !== TASK_STATUSES.OPEN) {
    throw new Error('An applicant has already been accepted for this gig.');
  }

  const chosenRef = doc(db, 'applications', applicationId);
  const chosenSnap = await getDoc(chosenRef);
  if (!chosenSnap.exists()) throw new Error('Applicant not found.');
  const chosen = chosenSnap.data();
  if (chosen.status !== APPLICATION_STATUSES.PENDING) {
    throw new Error('Only pending applicants can be accepted.');
  }

  const allAppsSnap = await getDocs(
    query(
      collection(db, 'applications'),
      where('taskId', '==', taskId),
      where('posterId', '==', posterUid)
    )
  );

  const batch = writeBatch(db);
  batch.update(taskRef, {
    status: TASK_STATUSES.ASSIGNED,
    acceptedWorkerId: chosen.workerId,
    acceptedAt: serverTimestamp(),
  });
  batch.update(chosenRef, {
    status: APPLICATION_STATUSES.ACCEPTED,
    acceptedAt: serverTimestamp(),
  });

  allAppsSnap.docs.forEach((d) => {
    if (d.id !== applicationId && d.data().status === APPLICATION_STATUSES.PENDING) {
      batch.update(d.ref, { status: APPLICATION_STATUSES.REJECTED });
    }
  });

  await batch.commit();
  try {
    await createNotification({
      userId: chosen.workerId,
      fromUserId: posterUid,
      type: NOTIFICATION_TYPES.APPLICATION_ACCEPTED,
      title: 'Application accepted',
      message: `You were accepted for ${task.title}! Tap to view exact address.`,
      gigId: taskId,
    });
  } catch {
    // ignore non-fatal notification failure
  }
  return {
    id: taskId,
    ...task,
    status: TASK_STATUSES.ASSIGNED,
    acceptedWorkerId: chosen.workerId,
    acceptedAt: nowIso,
  };
}

export async function markWorkDoneByWorker({ applicationId, workerProfile }) {
  if (!applicationId || !workerProfile?.uid) {
    throw new Error('Missing application or worker profile.');
  }
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const app = store.applications[applicationId];
    if (!app) throw new Error('Application not found.');
    if (app.workerId !== workerProfile.uid) {
      throw new Error('Not authorized to update this application.');
    }
    if (app.status !== APPLICATION_STATUSES.ACCEPTED) {
      throw new Error('Only accepted gigs can be marked done.');
    }
    const updated = {
      ...app,
      workerMarkedDone: true,
      workerMarkedDoneAt: nowIso,
    };
    store.applications[applicationId] = updated;
    saveDemoDb(store);
    const taskTitle = store.tasks?.[app.taskId]?.title || 'your gig';
    try {
      await createNotification({
        userId: app.posterId,
        fromUserId: workerProfile.uid,
        type: NOTIFICATION_TYPES.GIG_COMPLETED,
        title: 'Worker marked work done',
        message: `${workerProfile.name || app.workerName || 'Helper'} completed ${taskTitle}. Ready to pay and complete!`,
        gigId: app.taskId,
      });
    } catch {
      // ignore non-fatal notification failure
    }
    return updated;
  }

  const ref = doc(db, 'applications', applicationId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Application not found.');
  const app = snap.data();
  if (app.workerId !== workerProfile.uid) {
    throw new Error('Not authorized to update this application.');
  }
  if (app.status !== APPLICATION_STATUSES.ACCEPTED) {
    throw new Error('Only accepted gigs can be marked done.');
  }

  await updateDoc(ref, {
    workerMarkedDone: true,
    workerMarkedDoneAt: serverTimestamp(),
  });

  let taskTitle = 'your gig';
  try {
    const tSnap = await getDoc(doc(db, 'tasks', app.taskId));
    if (tSnap.exists()) taskTitle = tSnap.data()?.title || taskTitle;
  } catch {
    // fallback title
  }
  try {
    await createNotification({
      userId: app.posterId,
      fromUserId: workerProfile.uid,
      type: NOTIFICATION_TYPES.GIG_COMPLETED,
      title: 'Worker marked work done',
      message: `${workerProfile.name || app.workerName || 'Helper'} completed ${taskTitle}. Ready to pay and complete!`,
      gigId: app.taskId,
    });
  } catch {
    // ignore non-fatal notification failure
  }

  return {
    id: snap.id,
    ...app,
    workerMarkedDone: true,
    workerMarkedDoneAt: nowIso,
  };
}

export async function markApplicationPaidByPoster({
  applicationId,
  posterUid,
}) {
  if (!applicationId || !posterUid) {
    throw new Error('Missing application or poster reference.');
  }
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const app = store.applications[applicationId];
    if (!app) throw new Error('Application not found.');
    if (app.posterId !== posterUid) {
      throw new Error('Only the gig poster can mark this payment as paid.');
    }
    if (app.status !== APPLICATION_STATUSES.ACCEPTED) {
      throw new Error('Only accepted applications can be marked paid.');
    }
    store.applications[applicationId] = {
      ...app,
      paymentStatus: PAYMENT_STATUSES.PAID_BY_POSTER,
      paidAt: nowIso,
    };
    if (store.tasks[app.taskId]) {
      store.tasks[app.taskId] = {
        ...store.tasks[app.taskId],
        paymentStatus: PAYMENT_STATUSES.PAID_BY_POSTER,
      };
    }
    saveDemoDb(store);
    return store.applications[applicationId];
  }

  const ref = doc(db, 'applications', applicationId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Application not found.');
  const app = snap.data();
  if (app.posterId !== posterUid) {
    throw new Error('Only the gig poster can mark this payment as paid.');
  }
  if (app.status !== APPLICATION_STATUSES.ACCEPTED) {
    throw new Error('Only accepted applications can be marked paid.');
  }

  await updateDoc(ref, {
    paymentStatus: PAYMENT_STATUSES.PAID_BY_POSTER,
    paidAt: serverTimestamp(),
  });
  try {
    await updateDoc(doc(db, 'tasks', app.taskId), {
      paymentStatus: PAYMENT_STATUSES.PAID_BY_POSTER,
    });
  } catch {
    // non-fatal sync on parent task
  }

  return {
    id: snap.id,
    ...app,
    paymentStatus: PAYMENT_STATUSES.PAID_BY_POSTER,
    paidAt: nowIso,
  };
}

export async function confirmPaymentReceivedByWorker({
  applicationId,
  workerUid,
}) {
  if (!applicationId || !workerUid) {
    throw new Error('Missing application or worker reference.');
  }
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const app = store.applications[applicationId];
    if (!app) throw new Error('Application not found.');
    if (app.workerId !== workerUid) {
      throw new Error('Only the accepted worker can confirm payment.');
    }
    if (app.status !== APPLICATION_STATUSES.ACCEPTED) {
      throw new Error('Application is not accepted.');
    }
    if (app.paymentStatus !== PAYMENT_STATUSES.PAID_BY_POSTER) {
      throw new Error('Poster has not marked this gig as paid yet.');
    }
    store.applications[applicationId] = {
      ...app,
      paymentStatus: PAYMENT_STATUSES.CONFIRMED_RECEIVED,
      paymentConfirmedAt: nowIso,
    };
    if (store.tasks[app.taskId]) {
      store.tasks[app.taskId] = {
        ...store.tasks[app.taskId],
        paymentStatus: PAYMENT_STATUSES.CONFIRMED_RECEIVED,
      };
    }
    saveDemoDb(store);
    await incrementUserReliabilityStat(app.posterId, 'paidGigsCount');
    return store.applications[applicationId];
  }

  const ref = doc(db, 'applications', applicationId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Application not found.');
  const app = snap.data();
  if (app.workerId !== workerUid) {
    throw new Error('Only the accepted worker can confirm payment.');
  }
  if (app.status !== APPLICATION_STATUSES.ACCEPTED) {
    throw new Error('Application is not accepted.');
  }
  if (app.paymentStatus !== PAYMENT_STATUSES.PAID_BY_POSTER) {
    throw new Error('Poster has not marked this gig as paid yet.');
  }

  await updateDoc(ref, {
    paymentStatus: PAYMENT_STATUSES.CONFIRMED_RECEIVED,
    paymentConfirmedAt: serverTimestamp(),
  });
  await incrementUserReliabilityStat(app.posterId, 'paidGigsCount');

  return {
    id: snap.id,
    ...app,
    paymentStatus: PAYMENT_STATUSES.CONFIRMED_RECEIVED,
    paymentConfirmedAt: nowIso,
  };
}
