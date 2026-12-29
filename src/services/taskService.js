import {
  addDoc,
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
import { ALL_CITIES, getCitiesForState } from '../data/locations';
import { auth, db, isFirebaseConfigured, shouldUseFirestore } from '../firebase';
import {
  AGE_TIERS,
  HANDOFF_TYPES,
  LEGACY_PAYMENT_MODES,
  PAYMENT_MODES,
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
  isTaskExpired,
  isTaskFlexibleOrDelayed,
  isTaskNoExperienceNeeded,
  isTaskUrgent,
  isTaskUrgentOrToday,
  isWeekendDate,
  normalizeDateToYmd,
  taskMatchesWorkMode,
  taskNeedsLocation,
  validateTaskForm,
} from '../utils/validators';
import { prepareAttachments } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { buildDisputesByApplicationMap, getDisputesForUser } from './disputeService';
import { createNotification, NOTIFICATION_TYPES } from './notificationService';
import { isBlockedBetween } from './safetyService';
import {
  getUserProfile,
  getUsersMap,
  incrementUserReliabilityStat,
} from './userService';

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
  const hasPhysicalHandoff = Boolean(task.hasPhysicalHandoff);
  const handoffType = hasPhysicalHandoff
    ? task.handoffType || 'either'
    : '';
  const city = (task.city || '').trim();
  const state = (task.state || '').trim() || inferStateFromCity(city);
  const workLocation = (task.workLocation || '').trim();
  const legacyMode = workMode === 'online' ? 'online' : 'offline';

  const normalizedBase = {
    ...task,
    workMode,
    mode: legacyMode,
    hasPhysicalHandoff,
    handoffType,
    state,
    city,
    workLocation,
    exactAddress: '',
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
    posterPaidGigs: Number(
      poster.paidGigsCount ?? poster.completedGigsCount ?? poster.ratingCount ?? 0
    ),
    posterCompletedGigs: Number(
      poster.completedGigsCount ?? poster.ratingCount ?? 0
    ),
    _posterBlockedUids: [
      ...new Set([
        ...(poster.blockedUids || []),
        ...(poster.blockedUsers || []),
      ]),
    ],
  };
}

async function prepareValidatedTaskData(posterProfile, taskInput) {
  if (!posterProfile?.uid) {
    throw new Error('Please log in to post or edit a gig.');
  }
  const latestPoster = await getUserProfile(posterProfile.uid).catch(() => null);
  if (posterProfile.restricted || latestPoster?.restricted) {
    throw new Error(
      'Your account is temporarily paused. Submit an appeal from your banner to restore posting.'
    );
  }
  if (isFirebaseConfigured && !auth?.currentUser?.emailVerified) {
    throw new Error('Please verify your email address before managing gigs.');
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
  const expZeroFromInput =
    taskInput.experienceRequired === false ||
    (typeof taskInput.experience === 'number' && taskInput.experience <= 0) ||
    (typeof taskInput.experience === 'string' &&
      [
        '',
        '0',
        'none',
        'optional',
        'no',
        'no experience',
        'not required',
        'beginner',
      ].includes(taskInput.experience.trim().toLowerCase()));

  const hasExplicitNoExp =
    typeof taskInput.noExperienceNeeded === 'boolean' ||
    typeof taskInput.noExperienceRequired === 'boolean' ||
    typeof taskInput.experienceRequired === 'boolean' ||
    taskInput.experience !== undefined;

  const noExperienceNeeded = hasExplicitNoExp
    ? Boolean(
        taskInput.noExperienceNeeded ??
          taskInput.noExperienceRequired ??
          expZeroFromInput
      ) || noExpTextDetected
    : noExpTextDetected;

  const flexible = Boolean(
    taskInput.flexible || taskInput.delayedStart || !urgent
  );
  const weekendOnly = Boolean(
    taskInput.weekendOnly || isWeekendDate(taskInput.date)
  );

  const newFiles = Array.isArray(taskInput.attachmentFiles)
    ? taskInput.attachmentFiles
    : [];
  const uploadedAttachments = await prepareAttachments(
    posterProfile.uid,
    'tasks',
    newFiles
  );
  const existingAttachments = Array.isArray(taskInput.attachments)
    ? taskInput.attachments
    : [];
  const attachments =
    newFiles.length > 0 || existingAttachments.length > 0
      ? [...existingAttachments, ...uploadedAttachments].slice(0, 3)
      : [];

  const workMode = getTaskWorkMode({
    workMode: taskInput.workMode,
    mode: taskInput.mode,
  });
  const hasPhysicalHandoff = Boolean(taskInput.hasPhysicalHandoff);
  const handoffType = hasPhysicalHandoff
    ? HANDOFF_TYPES.some((h) => h.value === taskInput.handoffType)
      ? taskInput.handoffType
      : HANDOFF_TYPES[0].value
    : '';
  const needsLocation = taskNeedsLocation(workMode, hasPhysicalHandoff);
  const cleanState = needsLocation ? String(taskInput.state || '').trim() : '';
  const cleanCity = needsLocation ? String(taskInput.city || '').trim() : '';
  const cleanLocation = needsLocation
    ? String(taskInput.workLocation || '').trim()
    : '';
  const cleanExactAddress = needsLocation
    ? String(taskInput.exactAddress || '').trim().slice(0, 200)
    : '';
  const dueDate = taskInput.dueDate ? normalizeDateToYmd(taskInput.dueDate) : '';

  const allowedModes = new Set([
    ...PAYMENT_MODES.map((m) => m.value),
    ...LEGACY_PAYMENT_MODES,
  ]);
  const resolvedPaymentMode = allowedModes.has(taskInput.paymentMode)
    ? taskInput.paymentMode
    : 'upi';
  const rawAdv = Number(taskInput.advancePercent);
  const isLegacyAdv = ['advance_50', '50_advance'].includes(resolvedPaymentMode);
  const resolvedAdvancePercent =
    resolvedPaymentMode === 'cash'
      ? null
      : isLegacyAdv
      ? !Number.isNaN(rawAdv) && rawAdv >= 1 && rawAdv <= 100
        ? Math.round(rawAdv)
        : 50
      : taskInput.offerAdvance &&
        !Number.isNaN(rawAdv) &&
        rawAdv >= 1 &&
        rawAdv <= 100
      ? Math.round(rawAdv)
      : null;

  return {
    cleanExactAddress,
    fields: {
      title: taskInput.title.trim(),
      description: taskInput.description.trim(),
      category: taskInput.category,
      date: taskInput.date,
      dueDate,
      workMode,
      // Keep legacy `mode` in ['online', 'offline'] so existing firestore.rules remain valid
      mode: workMode === 'online' ? 'online' : 'offline',
      hasPhysicalHandoff,
      handoffType,
      state: cleanState,
      city: cleanCity,
      workLocation: cleanLocation,
      hasExactAddress: Boolean(cleanExactAddress),
      pay: Number(taskInput.pay),
      payType: taskInput.payType || 'fixed',
      paymentMode: resolvedPaymentMode,
      advancePercent: resolvedAdvancePercent,
      riskLevel,
      minorFriendly: riskLevel !== RISK_LEVELS.HARMFUL,
      urgent,
      dueToday,
      flexible,
      weekendOnly,
      noExperienceNeeded,
      attachments,
    },
  };
}

export async function createTask(posterProfile, taskInput) {
  const { cleanExactAddress, fields } = await prepareValidatedTaskData(
    posterProfile,
    taskInput
  );

  const payload = {
    posterId: posterProfile.uid,
    posterName: posterProfile.name || 'Poster',
    posterPhotoURL: posterProfile.photoURL || '',
    ...fields,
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
    if (cleanExactAddress) {
      store.taskPrivateLocations = store.taskPrivateLocations || {};
      store.taskPrivateLocations[id] = {
        exactAddress: cleanExactAddress,
        posterId: posterProfile.uid,
      };
    }
    saveDemoDb(store);
    if (
      taskInput.invitedWorkerId &&
      taskInput.invitedWorkerId !== posterProfile.uid
    ) {
      try {
        await createNotification({
          userId: taskInput.invitedWorkerId,
          fromUserId: posterProfile.uid,
          type: NOTIFICATION_TYPES.DIRECT_INVITE,
          title: `Direct invite: ${fields.title}`,
          message: `${posterProfile.name || 'Poster'} invited you to apply for ${fields.title}`,
          gigId: id,
        });
      } catch {
        // ignore non-fatal notification failure
      }
    }
    return { ...record, exactAddress: cleanExactAddress };
  }

  const ref = await addDoc(collection(db, 'tasks'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  if (cleanExactAddress) {
    await setDoc(doc(db, 'tasks', ref.id, 'private', 'location'), {
      exactAddress: cleanExactAddress,
      posterId: posterProfile.uid,
      updatedAt: serverTimestamp(),
    });
  }
  if (
    taskInput.invitedWorkerId &&
    taskInput.invitedWorkerId !== posterProfile.uid
  ) {
    try {
      await createNotification({
        userId: taskInput.invitedWorkerId,
        fromUserId: posterProfile.uid,
        type: NOTIFICATION_TYPES.DIRECT_INVITE,
        title: `Direct invite: ${fields.title}`,
        message: `${posterProfile.name || 'Poster'} invited you to apply for ${fields.title}`,
        gigId: ref.id,
      });
    } catch {
      // ignore non-fatal notification failure
    }
  }
  return {
    id: ref.id,
    ...payload,
    exactAddress: cleanExactAddress,
    createdAt: new Date().toISOString(),
  };
}

export async function updateTask(posterProfile, taskId, taskInput) {
  if (!taskId) throw new Error('Gig ID is required.');
  const { cleanExactAddress, fields } = await prepareValidatedTaskData(
    posterProfile,
    taskInput
  );

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const existing = store.tasks[taskId];
    if (!existing) throw new Error('Gig not found.');
    if (existing.posterId !== posterProfile.uid) {
      throw new Error('Only the gig poster can edit this gig.');
    }

    const updated = {
      ...existing,
      ...fields,
      updatedAt: new Date().toISOString(),
    };
    store.tasks[taskId] = updated;
    store.taskPrivateLocations = store.taskPrivateLocations || {};
    if (cleanExactAddress) {
      store.taskPrivateLocations[taskId] = {
        exactAddress: cleanExactAddress,
        posterId: posterProfile.uid,
      };
    } else {
      delete store.taskPrivateLocations[taskId];
    }
    saveDemoDb(store);
    return { ...updated, exactAddress: cleanExactAddress };
  }

  const ref = doc(db, 'tasks', taskId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Gig not found.');
  const existing = snap.data();
  if (existing.posterId !== posterProfile.uid) {
    throw new Error('Only the gig poster can edit this gig.');
  }

  await updateDoc(ref, {
    ...fields,
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'tasks', taskId, 'private', 'location'), {
    exactAddress: cleanExactAddress,
    posterId: posterProfile.uid,
    updatedAt: serverTimestamp(),
  });

  return {
    id: taskId,
    ...existing,
    ...fields,
    exactAddress: cleanExactAddress,
  };
}

export async function toggleTaskPauseStatus(taskId, posterUid, nextStatus = null) {
  if (!taskId || !posterUid) throw new Error('Invalid gig reference.');

  function resolveNextStatus(currentStatus) {
    if (
      ![TASK_STATUSES.OPEN, TASK_STATUSES.PAUSED, TASK_STATUSES.CLOSED].includes(
        currentStatus
      )
    ) {
      throw new Error('Assigned or completed gigs cannot be paused or reopened.');
    }
    if (nextStatus) return nextStatus;
    return currentStatus === TASK_STATUSES.OPEN
      ? TASK_STATUSES.PAUSED
      : TASK_STATUSES.OPEN;
  }

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const task = store.tasks[taskId];
    if (!task) throw new Error('Gig not found.');
    if (task.posterId !== posterUid) {
      throw new Error('Only the poster can update this gig status.');
    }
    const resolved = resolveNextStatus(task.status);
    store.tasks[taskId] = {
      ...task,
      status: resolved,
      updatedAt: new Date().toISOString(),
    };
    saveDemoDb(store);
    return store.tasks[taskId];
  }

  const ref = doc(db, 'tasks', taskId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Gig not found.');
  const task = snap.data();
  if (task.posterId !== posterUid) {
    throw new Error('Only the poster can update this gig status.');
  }
  const resolved = resolveNextStatus(task.status);
  await updateDoc(ref, {
    status: resolved,
    updatedAt: serverTimestamp(),
  });
  return { id: snap.id, ...task, status: resolved };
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
    selectedCategories = [],
    selectedDates = [],
    weekendOnly = false,
    workMode: rawWorkMode = filters.mode || 'all',
    onlineOnly = false,
    savedOnly = false,
    savedGigIds = [],
    urgentToday = false,
    priceBand = PRICE_BANDS.ALL,
    noExperienceOnly = false,
    urgency = '',
    experienceFilter = '',
    pickupDeliveryOnly = false,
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

  if (Array.isArray(selectedCategories) && selectedCategories.length > 0) {
    const catSet = new Set(selectedCategories);
    tasks = tasks.filter((t) => catSet.has(t.category));
  } else if (category && category !== 'All') {
    tasks = tasks.filter((t) => t.category === category);
  }

  if (Array.isArray(selectedDates) && selectedDates.length > 0) {
    const dateSet = new Set(selectedDates);
    tasks = tasks.filter((t) =>
      dateSet.has(normalizeDateToYmd(t.date || t.deadline))
    );
  }

  if (weekendOnly) {
    tasks = tasks.filter((t) => isWeekendDate(t));
  }

  if (savedOnly) {
    const savedSet = new Set(Array.isArray(savedGigIds) ? savedGigIds : []);
    tasks = tasks.filter((t) => savedSet.has(t.id));
  }

  if (urgency === 'urgent') {
    tasks = tasks.filter((t) => isTaskUrgent(t));
  } else if (urgency === 'flexible') {
    tasks = tasks.filter((t) => isTaskFlexibleOrDelayed(t));
  } else if (urgentToday) {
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

  if (experienceFilter === 'none' || noExperienceOnly) {
    tasks = tasks.filter((t) => isTaskNoExperienceNeeded(t));
  } else if (experienceFilter === 'required') {
    tasks = tasks.filter((t) => !isTaskNoExperienceNeeded(t));
  }

  if (workMode && workMode !== 'all') {
    tasks = tasks.filter((t) => taskMatchesWorkMode(t, workMode));
  }

  if (pickupDeliveryOnly) {
    tasks = tasks.filter((t) => Boolean(t.hasPhysicalHandoff));
  }

  if (workMode !== 'online' && state && state !== 'All') {
    tasks = tasks.filter(
      (t) =>
        taskNeedsLocation(t) &&
        (t.state || '').toLowerCase() === state.toLowerCase()
    );
  }

  if (workMode !== 'online' && city && city !== 'All') {
    if (city === 'Other') {
      const preset =
        state && state !== 'All' ? getCitiesForState(state) : ALL_CITIES;
      const presetSet = new Set(preset.map((c) => c.toLowerCase()));
      tasks = tasks.filter(
        (t) =>
          taskNeedsLocation(t) &&
          Boolean((t.city || '').trim()) &&
          !presetSet.has((t.city || '').trim().toLowerCase())
      );
    } else {
      tasks = tasks.filter(
        (t) =>
          taskNeedsLocation(t) &&
          (t.city || '').toLowerCase() === city.toLowerCase()
      );
    }
  }

  if (minPay !== '' && minPay !== null && Number(minPay) > 0) {
    tasks = tasks.filter(
      (t) => Number.isFinite(Number(t.pay)) && Number(t.pay) >= Number(minPay)
    );
  }

  if (minorFriendlyOnly) {
    tasks = tasks.filter((t) => getTaskRiskLevel(t) !== RISK_LEVELS.HARMFUL);
  }

  const compareNewest = (a, b) =>
    (toJsDate(b.createdAt)?.getTime() || 0) -
    (toJsDate(a.createdAt)?.getTime() || 0);

  let innerCompare = compareNewest;
  if (sortBy === 'highest_pay') {
    innerCompare = (a, b) => {
      const diff = Number(b.pay || 0) - Number(a.pay || 0);
      return diff !== 0 ? diff : compareNewest(a, b);
    };
  } else if (sortBy === 'closest') {
    innerCompare = (a, b) => {
      const scoreDiff =
        getTaskProximityScore(b, filters, currentProfile) -
        getTaskProximityScore(a, filters, currentProfile);
      return scoreDiff !== 0 ? scoreDiff : compareNewest(a, b);
    };
  }

  return [...tasks].sort((a, b) => {
    const aExp = isTaskExpired(a) ? 1 : 0;
    const bExp = isTaskExpired(b) ? 1 : 0;
    if (aExp !== bExp) return aExp - bExp;
    return innerCompare(a, b);
  });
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

  const hydrated = hydrateTask(task, poster);
  const canViewExactAddress = Boolean(
    currentProfile?.uid &&
      (task.posterId === currentProfile.uid ||
        (task.acceptedWorkerId === currentProfile.uid &&
          [TASK_STATUSES.ASSIGNED, TASK_STATUSES.COMPLETED].includes(
            task.status
          )))
  );

  if (canViewExactAddress && taskNeedsLocation(hydrated)) {
    hydrated.exactAddress = await getTaskPrivateAddress(task.id);
  }

  return hydrated;
}

export async function getTaskPrivateAddress(taskId) {
  if (!taskId) return '';

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return store.taskPrivateLocations?.[taskId]?.exactAddress || '';
  }

  try {
    const snap = await getDoc(doc(db, 'tasks', taskId, 'private', 'location'));
    if (!snap.exists()) return '';
    return snap.data()?.exactAddress || '';
  } catch {
    return '';
  }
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
  let pendingCounts = {};
  let acceptedAppsMap = {};

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    tasks = Object.values(store.tasks).filter((t) => t.posterId === posterId);
    Object.values(store.applications).forEach((app) => {
      if (app.posterId === posterId && app.status !== 'withdrawn') {
        appCounts[app.taskId] = (appCounts[app.taskId] || 0) + 1;
        if (app.status === 'pending') {
          pendingCounts[app.taskId] = (pendingCounts[app.taskId] || 0) + 1;
        }
        if (app.status === 'accepted') {
          const workerDoc = store.users?.[app.workerId];
          acceptedAppsMap[app.taskId] = {
            id: app.id,
            taskId: app.taskId,
            posterId: app.posterId,
            workerId: app.workerId,
            workerName: workerDoc?.name || app.workerName,
            status: app.status,
            workerMarkedDone: Boolean(app.workerMarkedDone),
            paymentStatus: app.paymentStatus || PAYMENT_STATUSES.UNPAID,
            workerUpiId:
              store.applicationPrivatePayouts?.[app.id]?.upiId || '',
          };
        }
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
          const nonWithdrawn = appsSnap.docs.filter(
            (d) => d.data().status !== 'withdrawn'
          );
          appCounts[t.id] = nonWithdrawn.length;
          pendingCounts[t.id] = nonWithdrawn.filter(
            (d) => d.data().status === 'pending'
          ).length;

          const acceptedDoc = nonWithdrawn.find(
            (d) => d.data().status === 'accepted'
          );
          if (acceptedDoc) {
            const appData = acceptedDoc.data();
            let workerUpiId = '';
            try {
              const payoutSnap = await getDoc(
                doc(db, 'applications', acceptedDoc.id, 'private', 'payout')
              );
              workerUpiId = payoutSnap.exists()
                ? payoutSnap.data()?.upiId || ''
                : '';
            } catch {
              workerUpiId = '';
            }
            acceptedAppsMap[t.id] = {
              id: acceptedDoc.id,
              ...appData,
              workerMarkedDone: Boolean(appData.workerMarkedDone),
              paymentStatus: appData.paymentStatus || PAYMENT_STATUSES.UNPAID,
              workerUpiId,
            };
          }
        } catch {
          appCounts[t.id] = 0;
          pendingCounts[t.id] = 0;
        }
      })
    );
  }

  const disputesList = await getDisputesForUser(posterId).catch(() => []);
  const disputesByApp = buildDisputesByApplicationMap(disputesList);

  return sortByNewest(tasks).map((t) => {
    const rawAccepted = acceptedAppsMap[t.id] || null;
    const acceptedApplication = rawAccepted
      ? {
          ...rawAccepted,
          hasDispute: Boolean(disputesByApp[rawAccepted.id]),
          dispute: disputesByApp[rawAccepted.id] || null,
        }
      : null;

    return {
      ...t,
      workMode: getTaskWorkMode(t),
      paymentMode: t.paymentMode || PAYMENT_MODES[0].value,
      state: (t.state || '').trim() || inferStateFromCity(t.city),
      workLocation: (t.workLocation || '').trim(),
      riskLevel: getTaskRiskLevel(t),
      applicantCount: appCounts[t.id] || 0,
      pendingApplicantCount: pendingCounts[t.id] || 0,
      acceptedApplication,
    };
  });
}

export async function markTaskCompleted(taskId, posterUid) {
  if (!taskId || !posterUid) throw new Error('Invalid gig reference.');
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const task = store.tasks[taskId];
    if (!task) throw new Error('Gig not found.');
    if (task.posterId !== posterUid) throw new Error('Only the poster can complete this gig.');
    if (task.status !== TASK_STATUSES.ASSIGNED) {
      throw new Error('Only assigned gigs can be marked completed.');
    }
    store.tasks[taskId] = {
      ...task,
      status: TASK_STATUSES.COMPLETED,
      completedAt: nowIso,
    };
    if (task.acceptedWorkerId) {
      const appId = `${taskId}_${task.acceptedWorkerId}`;
      if (store.applications[appId]) {
        store.applications[appId] = {
          ...store.applications[appId],
          completedAt: nowIso,
        };
      }
    }
    saveDemoDb(store);
    await incrementUserReliabilityStat(posterUid, 'completedGigsCount');
    if (task.acceptedWorkerId) {
      await incrementUserReliabilityStat(
        task.acceptedWorkerId,
        'completedGigsCount'
      );
      try {
        await createNotification({
          userId: task.acceptedWorkerId,
          fromUserId: posterUid,
          type: NOTIFICATION_TYPES.GIG_COMPLETED,
          title: 'Gig marked completed',
          message: `${task.title} is marked complete. Leave a quick review!`,
          gigId: taskId,
        });
      } catch {
        // ignore non-fatal notification failure
      }
    }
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
  await updateDoc(ref, {
    status: TASK_STATUSES.COMPLETED,
    completedAt: serverTimestamp(),
  });
  await incrementUserReliabilityStat(posterUid, 'completedGigsCount');
  if (task.acceptedWorkerId) {
    await incrementUserReliabilityStat(
      task.acceptedWorkerId,
      'completedGigsCount'
    );
    try {
      await updateDoc(doc(db, 'applications', `${taskId}_${task.acceptedWorkerId}`), {
        completedAt: serverTimestamp(),
      });
    } catch {
      // ignore if accepted app doc does not exist
    }
    try {
      await createNotification({
        userId: task.acceptedWorkerId,
        fromUserId: posterUid,
        type: NOTIFICATION_TYPES.GIG_COMPLETED,
        title: 'Gig marked completed',
        message: `${task.title} is marked complete. Leave a quick review!`,
        gigId: taskId,
      });
    } catch {
      // ignore non-fatal notification failure
    }
  }
  return {
    id: snap.id,
    ...task,
    status: TASK_STATUSES.COMPLETED,
    completedAt: nowIso,
  };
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

export async function getCompletedGigsByWorker(workerUid) {
  if (!workerUid) return [];

  let items = [];
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    items = Object.values(store.tasks).filter(
      (t) =>
        t.acceptedWorkerId === workerUid &&
        t.status === TASK_STATUSES.COMPLETED
    );
  } else {
    const snap = await getDocs(
      query(
        collection(db, 'tasks'),
        where('acceptedWorkerId', '==', workerUid)
      )
    );
    items = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((t) => t.status === TASK_STATUSES.COMPLETED);
  }

  return items.sort(
    (a, b) =>
      (toJsDate(b.completedAt || b.createdAt)?.getTime() || 0) -
      (toJsDate(a.completedAt || a.createdAt)?.getTime() || 0)
  );
}
