import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, shouldUseFirestore } from '../firebase';
import {
  AGE_TIERS,
  PAYMENT_STATUSES,
  PRICE_BANDS,
  RISK_LEVELS,
  TASK_STATUSES,
} from '../utils/constants';
import { toJsDate } from '../utils/format';
import {
  canAgeTierAccessTask,
  deriveTaskRisk,
  getTaskProximityScore,
  getTaskRiskLevel,
  getTaskWorkMode,
  getUserAgeTier,
  inferStateFromCity,
  isDateDueToday,
  isTaskNoExperienceNeeded,
  isTaskUrgentOrToday,
  requiresLocationForWorkMode,
  taskMatchesWorkMode,
  validateTaskForm,
} from '../utils/validators';
import { prepareAttachments } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { isBlockedBetween } from './safetyService';
import { getUserProfile, getUsersMap } from './userService';

function sortByNewest(items) {
  return [...items].sort((a, b) => {
    const da = toJsDate(a.createdAt)?.getTime() || 0;
    const dbTime = toJsDate(b.createdAt)?.getTime() || 0;
    return dbTime - da;
  });
}

function hydrateTask(task, poster) {
  const riskLevel = getTaskRiskLevel(task);
  const workMode = getTaskWorkMode(task);
  const city = (task.city || '').trim();
  const state = (task.state || '').trim() || inferStateFromCity(city);
  const workLocation = (task.workLocation || '').trim();
  const legacyMode = workMode === 'online' ? 'online' : 'offline';

  const normalizedBase = {
    ...task,
    workMode,
    mode: legacyMode,
    state,
    city,
    workLocation,
    riskLevel,
  };

  if (!poster) return normalizedBase;
  return {
    ...normalizedBase,
    attachments: Array.isArray(task.attachments) ? task.attachments : [],
    posterName: poster.name || task.posterName,
    posterPhotoURL: poster.photoURL ?? task.posterPhotoURL ?? '',
    posterVerified: Boolean(poster.phoneVerified),
    posterRating: Number(poster.ratingAvg || 0),
    posterRatingCount: Number(poster.ratingCount || 0),
    _posterBlockedUids: poster.blockedUids || [],
  };
}

export async function createTask(posterProfile, taskInput) {
  if (!posterProfile?.uid) {
    throw new Error('Please log in to post a gig.');
  }
  if (isFirebaseConfigured && !auth?.currentUser?.emailVerified) {
    throw new Error('Please verify your email address before posting a gig.');
  }

  const { valid, errors } = validateTaskForm(taskInput);
  if (!valid) {
    const firstErr = Object.values(errors)[0];
    throw new Error(firstErr || 'Please check the gig details.');
  }

  const riskLevel =
    taskInput.riskLevel &&
    Object.values(RISK_LEVELS).includes(taskInput.riskLevel)
      ? taskInput.riskLevel
      : deriveTaskRisk({
          hasCookingBakingOrElectrical: Boolean(
            taskInput.hasCookingBakingOrElectrical
          ),
          hasPhysicalOrPossiblyHarmful: Boolean(
            taskInput.hasPhysicalOrPossiblyHarmful
          ),
        });

  const combinedCopy = `${taskInput.title || ''} ${taskInput.description || ''}`;
  const urgentTextDetected = /\b(urgent|asap|today|immediately)\b/i.test(
    combinedCopy
  );
  const urgent = Boolean(taskInput.urgent) || urgentTextDetected;
  const dueToday =
    Boolean(taskInput.dueToday) || isDateDueToday(taskInput.date);

  const noExpTextDetected =
    /\b(no\s+prior\s+experience|no\s+experience(\s+(?:needed|required))?|beginner[- ]friendly)\b/i.test(
      combinedCopy
    );
  const hasExplicitNoExp =
    typeof taskInput.noExperienceNeeded === 'boolean' ||
    typeof taskInput.noExperienceRequired === 'boolean';
  const noExperienceNeeded = hasExplicitNoExp
    ? Boolean(
        taskInput.noExperienceNeeded ?? taskInput.noExperienceRequired
      ) || noExpTextDetected
    : noExpTextDetected;

  const attachments = await prepareAttachments(
    posterProfile.uid,
    'tasks',
    taskInput.attachmentFiles || taskInput.attachments || []
  );

  const workMode = getTaskWorkMode({
    workMode: taskInput.workMode,
    mode: taskInput.mode,
  });
  const needsLocation = requiresLocationForWorkMode(workMode);
  const cleanState = needsLocation ? String(taskInput.state || '').trim() : '';
  const cleanCity = needsLocation ? String(taskInput.city || '').trim() : '';
  const cleanLocation = needsLocation
    ? String(taskInput.workLocation || '').trim()
    : '';

  const payload = {
    posterId: posterProfile.uid,
    posterName: posterProfile.name || 'Poster',
    posterPhotoURL: posterProfile.photoURL || '',
    title: taskInput.title.trim(),
    description: taskInput.description.trim(),
    category: taskInput.category,
    date: taskInput.date,
    workMode,
    // Keep legacy `mode` in ['online', 'offline'] so existing firestore.rules remain valid
    mode: workMode === 'online' ? 'online' : 'offline',
    state: cleanState,
    city: cleanCity,
    workLocation: cleanLocation,
    pay: Number(taskInput.pay),
    payType: taskInput.payType || 'fixed',
    riskLevel,
    minorFriendly: riskLevel !== RISK_LEVELS.HARMFUL,
    urgent,
    dueToday,
    noExperienceNeeded,
    attachments,
    status: TASK_STATUSES.OPEN,
    acceptedWorkerId: null,
    paymentStatus: PAYMENT_STATUSES.UNPAID,
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const id = `task_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      ...payload,
      posterVerified: Boolean(posterProfile.phoneVerified),
      posterRating: Number(posterProfile.ratingAvg || 0),
      createdAt: new Date().toISOString(),
    };
    store.tasks[id] = record;
    saveDemoDb(store);
    return record;
  }

  const ref = await addDoc(collection(db, 'tasks'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  return { id: ref.id, ...payload, createdAt: new Date().toISOString() };
}

export async function getOpenTasks(currentProfile, filters = {}) {
  let rawTasks = [];
  const ageTier = getUserAgeTier(currentProfile);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    rawTasks = Object.values(store.tasks).filter(
      (t) => t.status === TASK_STATUSES.OPEN
    );
  } else {
    const constraints = [where('status', '==', TASK_STATUSES.OPEN)];
    if (ageTier === AGE_TIERS.YOUNG_MINOR) {
      constraints.push(where('riskLevel', '==', RISK_LEVELS.NON_HARM));
    } else if (ageTier === AGE_TIERS.OLDER_MINOR) {
      constraints.push(
        where('riskLevel', 'in', [
          RISK_LEVELS.NON_HARM,
          RISK_LEVELS.POSSIBLY_HARMFUL,
        ])
      );
    }
    const snap = await getDocs(query(collection(db, 'tasks'), ...constraints));
    rawTasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }

  const postersMap = await getUsersMap(rawTasks.map((t) => t.posterId));
  let tasks = rawTasks
    .map((t) => hydrateTask(t, postersMap[t.posterId]))
    .filter((t) => {
      const poster = postersMap[t.posterId];
      if (isBlockedBetween(currentProfile, poster)) return false;
      if (
        currentProfile &&
        t.posterId !== currentProfile.uid &&
        !canAgeTierAccessTask(ageTier, t)
      ) {
        return false;
      }
      return true;
    });

  const {
    search,
    category,
    workMode: rawWorkMode = filters.mode || 'all',
    onlineOnly = false,
    savedOnly = false,
    savedGigIds = [],
    urgentToday = false,
    priceBand = PRICE_BANDS.ALL,
    noExperienceOnly = false,
    state = 'All',
    city = 'All',
    minPay,
    minorFriendlyOnly,
    sortBy = 'newest',
  } = filters;

  const workMode = onlineOnly ? 'online' : rawWorkMode;

  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    tasks = tasks.filter(
      (t) =>
        t.title?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q) ||
        t.city?.toLowerCase().includes(q) ||
        t.state?.toLowerCase().includes(q) ||
        t.workLocation?.toLowerCase().includes(q) ||
        t.posterName?.toLowerCase().includes(q)
    );
  }

  if (category && category !== 'All') {
    tasks = tasks.filter((t) => t.category === category);
  }

  if (savedOnly) {
    const savedSet = new Set(Array.isArray(savedGigIds) ? savedGigIds : []);
    tasks = tasks.filter((t) => savedSet.has(t.id));
  }

  if (urgentToday) {
    tasks = tasks.filter((t) => isTaskUrgentOrToday(t));
  }

  if (priceBand === PRICE_BANDS.UNDER_500) {
    tasks = tasks.filter(
      (t) => Number.isFinite(Number(t.pay)) && Number(t.pay) < 500
    );
  } else if (priceBand === PRICE_BANDS.PLUS_500) {
    tasks = tasks.filter(
      (t) => Number.isFinite(Number(t.pay)) && Number(t.pay) >= 500
    );
  }

  if (noExperienceOnly) {
    tasks = tasks.filter((t) => isTaskNoExperienceNeeded(t));
  }

  if (workMode && workMode !== 'all') {
    tasks = tasks.filter((t) => taskMatchesWorkMode(t, workMode));
  }

  if (workMode !== 'online' && state && state !== 'All') {
    tasks = tasks.filter(
      (t) =>
        requiresLocationForWorkMode(getTaskWorkMode(t)) &&
        (t.state || '').toLowerCase() === state.toLowerCase()
    );
  }

  if (workMode !== 'online' && city && city !== 'All') {
    tasks = tasks.filter(
      (t) =>
        requiresLocationForWorkMode(getTaskWorkMode(t)) &&
        (t.city || '').toLowerCase() === city.toLowerCase()
    );
  }

  if (minPay && Number(minPay) > 0) {
    tasks = tasks.filter((t) => Number(t.pay) >= Number(minPay));
  }

  if (minorFriendlyOnly) {
    tasks = tasks.filter((t) => getTaskRiskLevel(t) !== RISK_LEVELS.HARMFUL);
  }

  if (sortBy === 'highest_pay') {
    return [...tasks].sort((a, b) => {
      const diff = Number(b.pay || 0) - Number(a.pay || 0);
      if (diff !== 0) return diff;
      return (toJsDate(b.createdAt)?.getTime() || 0) - (toJsDate(a.createdAt)?.getTime() || 0);
    });
  }

  if (sortBy === 'closest') {
    return [...tasks].sort((a, b) => {
      const scoreDiff =
        getTaskProximityScore(b, filters, currentProfile) -
        getTaskProximityScore(a, filters, currentProfile);
      if (scoreDiff !== 0) return scoreDiff;
      return (toJsDate(b.createdAt)?.getTime() || 0) - (toJsDate(a.createdAt)?.getTime() || 0);
    });
  }

  return sortByNewest(tasks);
}

export async function getTaskById(taskId, currentProfile) {
  if (!taskId) return null;

  let task = null;
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    task = store.tasks[taskId] ? { ...store.tasks[taskId] } : null;
  } else {
    const snap = await getDoc(doc(db, 'tasks', taskId));
    task = snap.exists() ? { id: snap.id, ...snap.data() } : null;
  }

  if (!task) return null;

  const ageTier = getUserAgeTier(currentProfile);
  if (
    currentProfile &&
    task.posterId !== currentProfile.uid &&
    !canAgeTierAccessTask(ageTier, task)
  ) {
    return {
      restrictedMinor: true,
      riskLevel: getTaskRiskLevel(task),
      ageTier,
      id: task.id,
    };
  }

  const poster = await getUserProfile(task.posterId);
  if (isBlockedBetween(currentProfile, poster)) {
    return { blocked: true, id: task.id };
  }

  return hydrateTask(task, poster);
}

export async function getTasksByIds(taskIds = [], currentProfile = null) {
  const uniqueIds = [...new Set((Array.isArray(taskIds) ? taskIds : []).filter(Boolean))];
  if (!uniqueIds.length) return [];

  let rawTasks = [];
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    rawTasks = uniqueIds.map((id) => store.tasks?.[id]).filter(Boolean);
  } else {
    const snapshots = await Promise.all(
      uniqueIds.map(async (id) => {
        try {
          return await getDoc(doc(db, 'tasks', id));
        } catch {
          return null;
        }
      })
    );
    rawTasks = snapshots
      .filter((snap) => snap && snap.exists())
      .map((snap) => ({ id: snap.id, ...snap.data() }));
  }

  if (!rawTasks.length) return [];

  const postersMap = await getUsersMap(rawTasks.map((task) => task.posterId));
  const ageTier = getUserAgeTier(currentProfile);

  return rawTasks
    .map((task) => {
      const poster = postersMap[task.posterId] || null;
      if (isBlockedBetween(currentProfile, poster)) {
        return null;
      }
      if (ageTier && !canAgeTierAccessTask(ageTier, task)) {
        return {
          ...hydrateTask(task, poster),
          restrictedMinor: true,
          riskLevel: getTaskRiskLevel(task),
          ageTier,
        };
      }
      return hydrateTask(task, poster);
    })
    .filter(Boolean);
}

export async function getPosterTasks(posterId) {
  if (!posterId) return [];

  let tasks = [];
  let appCounts = {};

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    tasks = Object.values(store.tasks).filter((t) => t.posterId === posterId);
    Object.values(store.applications).forEach((app) => {
      if (app.posterId === posterId && app.status !== 'withdrawn') {
        appCounts[app.taskId] = (appCounts[app.taskId] || 0) + 1;
      }
    });
  } else {
    const taskSnap = await getDocs(
      query(collection(db, 'tasks'), where('posterId', '==', posterId))
    );
    tasks = taskSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    await Promise.all(
      tasks.map(async (t) => {
        try {
          const appsSnap = await getDocs(
            query(
              collection(db, 'applications'),
              where('taskId', '==', t.id),
              where('posterId', '==', posterId)
            )
          );
          appCounts[t.id] = appsSnap.docs.filter(
            (d) => d.data().status !== 'withdrawn'
          ).length;
        } catch {
          appCounts[t.id] = 0;
        }
      })
    );
  }

  return sortByNewest(tasks).map((t) => ({
    ...t,
    workMode: getTaskWorkMode(t),
    state: (t.state || '').trim() || inferStateFromCity(t.city),
    workLocation: (t.workLocation || '').trim(),
    riskLevel: getTaskRiskLevel(t),
    applicantCount: appCounts[t.id] || 0,
  }));
}

export async function markTaskCompleted(taskId, posterUid) {
  if (!taskId || !posterUid) throw new Error('Invalid gig reference.');

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const task = store.tasks[taskId];
    if (!task) throw new Error('Gig not found.');
    if (task.posterId !== posterUid) throw new Error('Only the poster can complete this gig.');
    if (task.status !== TASK_STATUSES.ASSIGNED) {
      throw new Error('Only assigned gigs can be marked completed.');
    }
    store.tasks[taskId] = { ...task, status: TASK_STATUSES.COMPLETED };
    saveDemoDb(store);
    return store.tasks[taskId];
  }

  const ref = doc(db, 'tasks', taskId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Gig not found.');
  const task = snap.data();
  if (task.posterId !== posterUid) throw new Error('Only the poster can complete this gig.');
  if (task.status !== TASK_STATUSES.ASSIGNED) {
    throw new Error('Only assigned gigs can be marked completed.');
  }
  await updateDoc(ref, { status: TASK_STATUSES.COMPLETED });
  return { id: snap.id, ...task, status: TASK_STATUSES.COMPLETED };
}

export async function markTaskPaidSimulated(taskId, posterUid) {
  if (!taskId || !posterUid) throw new Error('Invalid gig reference.');

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const task = store.tasks[taskId];
    if (!task) throw new Error('Gig not found.');
    if (task.posterId !== posterUid) throw new Error('Only the poster can mark payment.');
    if (task.status !== TASK_STATUSES.COMPLETED) {
      throw new Error('Complete the gig before marking simulated payment.');
    }
    store.tasks[taskId] = { ...task, paymentStatus: PAYMENT_STATUSES.SIMULATED_PAID };
    saveDemoDb(store);
    return store.tasks[taskId];
  }

  const ref = doc(db, 'tasks', taskId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Gig not found.');
  const task = snap.data();
  if (task.posterId !== posterUid) throw new Error('Only the poster can mark payment.');
  if (task.status !== TASK_STATUSES.COMPLETED) {
    throw new Error('Complete the gig before marking simulated payment.');
  }
  await updateDoc(ref, { paymentStatus: PAYMENT_STATUSES.SIMULATED_PAID });
  return { id: snap.id, ...task, paymentStatus: PAYMENT_STATUSES.SIMULATED_PAID };
}
