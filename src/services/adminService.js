import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { APPEAL_WINDOW_DAYS, TASK_STATUSES } from '../utils/constants';
import { toJsDate } from '../utils/format';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { fetchFeedbackEntries } from './feedbackService';
import { createNotification, NOTIFICATION_TYPES } from './notificationService';
import { getUsersMap } from './userService';

function getDeadlineDate(restrictedAt) {
  const start = toJsDate(restrictedAt);
  if (!start) return null;
  return new Date(start.getTime() + APPEAL_WINDOW_DAYS * 24 * 60 * 60 * 1000);
}

function sortNewest(list = []) {
  return [...list].sort(
    (a, b) =>
      (toJsDate(b.createdAt)?.getTime() || 0) -
      (toJsDate(a.createdAt)?.getTime() || 0)
  );
}

export async function fetchAdminDashboardData() {
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const users = store.users || {};
    const allTasks = Object.values(store.tasks || {});
    const allAppeals = Object.values(store.appeals || {});
    const allDisputes = Object.values(store.disputes || {});

    const flaggedGigs = sortNewest(
      allTasks.filter(
        (t) => t.status === TASK_STATUSES.HIDDEN && t.autoFlagged === true
      )
    );
    const archivedGigs = sortNewest(
      allTasks.filter(
        (t) =>
          t.adminReviewed === true ||
          (t.status === TASK_STATUSES.HIDDEN && !t.autoFlagged)
      )
    );

    const restrictedUsers = Object.values(users)
      .filter((u) => Boolean(u.restricted))
      .map((u) => ({
        ...u,
        appealDeadline: getDeadlineDate(u.restrictedAt),
      }));

    const enrichedAppeals = sortNewest(allAppeals).map((a) => {
      const targetUser = users[a.userId];
      return {
        ...a,
        userName: a.userName || targetUser?.name || 'Niva Member',
        appealDeadline: getDeadlineDate(targetUser?.restrictedAt),
      };
    });

    const enrichedDisputes = sortNewest(allDisputes).map((d) => ({
      ...d,
      reportedByName: users[d.reportedByUid]?.name || d.reportedByUid,
      reportedAgainstName:
        users[d.reportedAgainstUid]?.name || d.reportedAgainstUid,
      gigTitle: store.tasks?.[d.gigId]?.title || 'Gig listing',
    }));

    const feedbackList = await fetchFeedbackEntries();

    return {
      flaggedGigs,
      archivedGigs,
      restrictedUsers,
      pendingAppeals: enrichedAppeals.filter((a) => a.status === 'pending'),
      resolvedAppeals: enrichedAppeals.filter((a) => a.status !== 'pending'),
      openDisputes: enrichedDisputes.filter((d) => d.status === 'open'),
      resolvedDisputes: enrichedDisputes.filter((d) => d.status !== 'open'),
      feedbackList,
    };
  }

  const [hiddenSnap, reviewedSnap, restrictedSnap, appealsSnap, disputesSnap, feedbackList] =
    await Promise.all([
      getDocs(
        query(collection(db, 'tasks'), where('status', '==', TASK_STATUSES.HIDDEN))
      ),
      getDocs(
        query(collection(db, 'tasks'), where('adminReviewed', '==', true))
      ),
      getDocs(query(collection(db, 'users'), where('restricted', '==', true))),
      getDocs(collection(db, 'appeals')),
      getDocs(collection(db, 'disputes')),
      fetchFeedbackEntries().catch(() => []),
    ]);

  const hiddenList = hiddenSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const flaggedGigs = sortNewest(hiddenList.filter((t) => t.autoFlagged === true));
  const archivedMap = new Map();
  hiddenList
    .filter((t) => !t.autoFlagged)
    .forEach((t) => archivedMap.set(t.id, t));
  reviewedSnap.docs.forEach((d) =>
    archivedMap.set(d.id, { id: d.id, ...d.data() })
  );
  const archivedGigs = sortNewest([...archivedMap.values()]);

  const rawAppeals = sortNewest(
    appealsSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
  );
  const rawDisputes = sortNewest(
    disputesSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
  );

  const uidSet = new Set();
  restrictedSnap.docs.forEach((d) => uidSet.add(d.id));
  rawAppeals.forEach((a) => uidSet.add(a.userId));
  rawDisputes.forEach((d) => {
    uidSet.add(d.reportedByUid);
    uidSet.add(d.reportedAgainstUid);
  });

  const usersMap = await getUsersMap([...uidSet]);
  const restrictedUsers = restrictedSnap.docs.map((d) => {
    const data = d.data();
    return {
      uid: d.id,
      ...data,
      appealDeadline: getDeadlineDate(data.restrictedAt),
    };
  });

  const enrichedAppeals = rawAppeals.map((a) => ({
    ...a,
    userName: a.userName || usersMap[a.userId]?.name || 'Niva Member',
    appealDeadline: getDeadlineDate(usersMap[a.userId]?.restrictedAt),
  }));

  const enrichedDisputes = rawDisputes.map((d) => ({
    ...d,
    reportedByName: usersMap[d.reportedByUid]?.name || d.reportedByUid,
    reportedAgainstName:
      usersMap[d.reportedAgainstUid]?.name || d.reportedAgainstUid,
    gigTitle: d.gigId,
  }));

  return {
    flaggedGigs,
    archivedGigs,
    restrictedUsers,
    pendingAppeals: enrichedAppeals.filter((a) => a.status === 'pending'),
    resolvedAppeals: enrichedAppeals.filter((a) => a.status !== 'pending'),
    openDisputes: enrichedDisputes.filter((d) => d.status === 'open'),
    resolvedDisputes: enrichedDisputes.filter((d) => d.status !== 'open'),
    feedbackList,
  };
}

export async function adminRestoreGig(taskId) {
  if (!taskId) return;
  const nowIso = new Date().toISOString();
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (!store.tasks?.[taskId]) return;
    store.tasks[taskId] = {
      ...store.tasks[taskId],
      status: TASK_STATUSES.OPEN,
      autoFlagged: false,
      reportCount: 0,
      adminReviewed: true,
      resolvedAt: nowIso,
    };
    saveDemoDb(store);
    return;
  }

  await updateDoc(doc(db, 'tasks', taskId), {
    status: TASK_STATUSES.OPEN,
    autoFlagged: false,
    reportCount: 0,
    adminReviewed: true,
    resolvedAt: serverTimestamp(),
  });
}

export async function adminKeepGigHidden(taskId) {
  if (!taskId) return;
  const nowIso = new Date().toISOString();
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (!store.tasks?.[taskId]) return;
    store.tasks[taskId] = {
      ...store.tasks[taskId],
      status: TASK_STATUSES.HIDDEN,
      autoFlagged: false,
      adminReviewed: true,
      resolvedAt: nowIso,
    };
    saveDemoDb(store);
    return;
  }

  await updateDoc(doc(db, 'tasks', taskId), {
    status: TASK_STATUSES.HIDDEN,
    autoFlagged: false,
    adminReviewed: true,
    resolvedAt: serverTimestamp(),
  });
}

export async function adminApproveAppeal({ appealId = '', targetUserId, adminUid = '' }) {
  if (!targetUserId) return;
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.users?.[targetUserId]) {
      store.users[targetUserId] = {
        ...store.users[targetUserId],
        restricted: false,
        restrictedAt: null,
        appealStatus: 'approved',
        strikeCount: 0,
      };
    }
    Object.keys(store.appeals || {}).forEach((id) => {
      const a = store.appeals[id];
      if (id === appealId || (a.userId === targetUserId && a.status === 'pending')) {
        store.appeals[id] = {
          ...a,
          status: 'approved',
          reviewedAt: nowIso,
        };
      }
    });
    saveDemoDb(store);
  } else {
    await updateDoc(doc(db, 'users', targetUserId), {
      restricted: false,
      restrictedAt: null,
      appealStatus: 'approved',
      strikeCount: 0,
    });

    if (appealId) {
      await updateDoc(doc(db, 'appeals', appealId), {
        status: 'approved',
        reviewedAt: serverTimestamp(),
      });
    } else {
      const pendingSnap = await getDocs(
        query(collection(db, 'appeals'), where('userId', '==', targetUserId))
      );
      await Promise.all(
        pendingSnap.docs
          .filter((d) => d.data()?.status === 'pending')
          .map((d) =>
            updateDoc(doc(db, 'appeals', d.id), {
              status: 'approved',
              reviewedAt: serverTimestamp(),
            })
          )
      );
    }
  }

  try {
    await createNotification({
      userId: targetUserId,
      fromUserId: adminUid || undefined,
      type: NOTIFICATION_TYPES.ACCOUNT_RESTORED,
      title: 'Account restored',
      message: 'Your account has been restored',
      gigId: '',
    });
  } catch {
    // ignore non-fatal notification error
  }
}

export async function adminRejectAppeal({
  appealId = '',
  targetUserId,
  adminNote = '',
}) {
  if (!targetUserId) return;
  const nowIso = new Date().toISOString();
  const cleanNote = String(adminNote || '').trim().slice(0, 400);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.users?.[targetUserId]) {
      store.users[targetUserId] = {
        ...store.users[targetUserId],
        restricted: true,
        appealStatus: 'rejected',
      };
    }
    Object.keys(store.appeals || {}).forEach((id) => {
      const a = store.appeals[id];
      if (id === appealId || (a.userId === targetUserId && a.status === 'pending')) {
        store.appeals[id] = {
          ...a,
          status: 'rejected',
          adminNote: cleanNote,
          reviewedAt: nowIso,
        };
      }
    });
    saveDemoDb(store);
    return;
  }

  await updateDoc(doc(db, 'users', targetUserId), {
    restricted: true,
    appealStatus: 'rejected',
  });

  if (appealId) {
    await updateDoc(doc(db, 'appeals', appealId), {
      status: 'rejected',
      adminNote: cleanNote,
      reviewedAt: serverTimestamp(),
    });
  }
}

export async function adminResolveDispute({ disputeId, adminNote = '' }) {
  if (!disputeId) return;
  const nowIso = new Date().toISOString();
  const cleanNote = String(adminNote || '').trim().slice(0, 400);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const dispute = store.disputes?.[disputeId];
    if (!dispute) return;
    store.disputes[disputeId] = {
      ...dispute,
      status: 'resolved',
      adminNote: cleanNote,
      resolvedAt: nowIso,
    };
    const targetUid = dispute.reportedAgainstUid;
    if (targetUid && store.users?.[targetUid]) {
      const nextStrikes = Math.max(
        0,
        Number(store.users[targetUid].strikeCount || 1) - 1
      );
      store.users[targetUid] = {
        ...store.users[targetUid],
        strikeCount: nextStrikes,
      };
    }
    saveDemoDb(store);
    return;
  }

  const dRef = doc(db, 'disputes', disputeId);
  const dSnap = await getDoc(dRef);
  if (!dSnap.exists()) return;
  const targetUid = dSnap.data()?.reportedAgainstUid;

  await updateDoc(dRef, {
    status: 'resolved',
    adminNote: cleanNote,
    resolvedAt: serverTimestamp(),
  });

  if (targetUid) {
    try {
      const uRef = doc(db, 'users', targetUid);
      const uSnap = await getDoc(uRef);
      if (uSnap.exists()) {
        const nextStrikes = Math.max(
          0,
          Number(uSnap.data()?.strikeCount || 1) - 1
        );
        await updateDoc(uRef, { strikeCount: nextStrikes });
      }
    } catch {
      // ignore non-fatal strike decrement failure
    }
  }
}
