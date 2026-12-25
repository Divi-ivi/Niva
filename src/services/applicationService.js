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
import { AGE_TIERS, APPLICATION_STATUSES, TASK_STATUSES } from '../utils/constants';
import { toJsDate } from '../utils/format';
import {
  canAgeTierAccessTask,
  getTaskRiskLevel,
  getUserAgeTier,
  needsTaskGuidance,
} from '../utils/validators';
import { prepareAttachments } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { isBlockedBetween } from './safetyService';
import { getUserProfile, getUsersMap } from './userService';

function sortNewest(list) {
  return [...list].sort((a, b) => {
    const da = toJsDate(a.createdAt)?.getTime() || 0;
    const dbTime = toJsDate(b.createdAt)?.getTime() || 0;
    return dbTime - da;
  });
}

export async function applyToTask({
  task,
  workerProfile,
  message,
  attachmentFiles = [],
  guidanceAcknowledged = false,
}) {
  if (!workerProfile?.uid) {
    throw new Error('Please log in to apply to gigs.');
  }
  if (isFirebaseConfigured && !auth?.currentUser?.emailVerified) {
    throw new Error('Please verify your email address before applying to gigs.');
  }
  if (!task || task.status !== TASK_STATUSES.OPEN) {
    throw new Error('This gig is no longer accepting applications.');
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
      createdAt: new Date().toISOString(),
    };
    store.applications[appId] = created;
    saveDemoDb(store);
    return created;
  }

  const ref = doc(db, 'applications', appId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error('You have already applied to this gig.');
  }

  await setDoc(ref, {
    ...payload,
    createdAt: serverTimestamp(),
  });
  return { id: appId, ...payload, createdAt: new Date().toISOString() };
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

  const workersMap = await getUsersMap(apps.map((a) => a.workerId));

  const enriched = apps
    .filter((app) => !isBlockedBetween(posterProfile, workersMap[app.workerId]))
    .map((app) => {
      const worker = workersMap[app.workerId];
      return {
        ...app,
        workerName: worker?.name || app.workerName,
        workerPhotoURL: worker?.photoURL ?? app.workerPhotoURL ?? '',
        workerRating: Number(worker?.ratingAvg ?? app.workerRating ?? 0),
        workerRatingCount: Number(worker?.ratingCount || 0),
        workerVerified: Boolean(worker?.phoneVerified),
        workerSkills: worker?.skills?.length ? worker.skills : app.workerSkills || [],
      };
    });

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

  const postersMap = await getUsersMap(apps.map((a) => a.posterId));

  const enriched = apps
    .filter((app) => !isBlockedBetween(workerProfile, postersMap[app.posterId]))
    .map((app) => ({
      ...app,
      task: tasksMap[app.taskId] || null,
    }));

  return sortNewest(enriched);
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
    };

    Object.keys(store.applications).forEach((id) => {
      const item = store.applications[id];
      if (item.taskId === taskId) {
        if (id === applicationId) {
          store.applications[id] = { ...item, status: APPLICATION_STATUSES.ACCEPTED };
        } else if (item.status === APPLICATION_STATUSES.PENDING) {
          store.applications[id] = { ...item, status: APPLICATION_STATUSES.REJECTED };
        }
      }
    });

    saveDemoDb(store);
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
  });
  batch.update(chosenRef, { status: APPLICATION_STATUSES.ACCEPTED });

  allAppsSnap.docs.forEach((d) => {
    if (d.id !== applicationId && d.data().status === APPLICATION_STATUSES.PENDING) {
      batch.update(d.ref, { status: APPLICATION_STATUSES.REJECTED });
    }
  });

  await batch.commit();
  return {
    id: taskId,
    ...task,
    status: TASK_STATUSES.ASSIGNED,
    acceptedWorkerId: chosen.workerId,
  };
}
