import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { TASK_STATUSES } from '../utils/constants';
import { loadDemoDb, saveDemoDb } from './demoStore';

function getBlockedSet(profile) {
  if (!profile || typeof profile !== 'object') return [];
  const legacy = Array.isArray(profile.blockedUids) ? profile.blockedUids : [];
  const modern = Array.isArray(profile.blockedUsers) ? profile.blockedUsers : [];
  return [...new Set([...legacy, ...modern])];
}

export function isBlockedBetween(myProfile, otherProfileOrUid) {
  if (!myProfile || !otherProfileOrUid) return false;
  const otherUid =
    typeof otherProfileOrUid === 'string'
      ? otherProfileOrUid
      : otherProfileOrUid.uid;
  if (!otherUid) return false;

  if (getBlockedSet(myProfile).includes(otherUid)) return true;

  if (typeof otherProfileOrUid === 'object') {
    if (getBlockedSet(otherProfileOrUid).includes(myProfile.uid)) return true;
  }

  return false;
}

export async function recordStrikeAndCheckAutoRestrict(targetUid) {
  if (!targetUid) return null;
  const nowIso = new Date().toISOString();

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const user = store.users?.[targetUid];
    if (!user) return null;

    const openDisputes = Object.values(store.disputes || {}).filter(
      (d) => d.reportedAgainstUid === targetUid && d.status === 'open'
    ).length;
    const fakeReports = Object.values(store.reports || {}).filter(
      (r) => r.reportedUserId === targetUid && r.reason === 'Spam / fake'
    ).length;
    const totalStrikes = Math.max(
      openDisputes + fakeReports,
      Number(user.strikeCount || 0)
    );

    const nextUser = {
      ...user,
      strikeCount: totalStrikes,
    };
    if (totalStrikes >= 2 && !user.restricted) {
      nextUser.restricted = true;
      nextUser.restrictedAt = user.restrictedAt || nowIso;
    }
    store.users[targetUid] = nextUser;
    saveDemoDb(store);
    return nextUser;
  }

  try {
    const userRef = doc(db, 'users', targetUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    const nextStrikes = Number(data.strikeCount || 0) + 1;
    const updates = { strikeCount: nextStrikes };
    if (nextStrikes >= 2 && !data.restricted) {
      updates.restricted = true;
      updates.restrictedAt = serverTimestamp();
    }
    await updateDoc(userRef, updates);
    return { uid: snap.id, ...data, ...updates };
  } catch {
    return null;
  }
}

export async function createReport({
  reporterId,
  reportedUserId,
  taskId = null,
  reason,
  details = '',
}) {
  if (!reporterId || !reportedUserId) {
    throw new Error('Missing user info for report.');
  }
  if (!reason || !reason.trim()) {
    throw new Error('Please choose a reason for reporting.');
  }

  const nowIso = new Date().toISOString();
  const payload = {
    reporterId,
    reportedUserId,
    taskId: taskId || null,
    reason: reason.trim(),
    details: details.trim().slice(0, 500),
    status: 'new',
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const id = `report_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    store.reports[id] = {
      id,
      ...payload,
      createdAt: nowIso,
    };

    if (taskId && store.tasks?.[taskId]) {
      const taskReports = Object.values(store.reports).filter(
        (r) => r.taskId === taskId
      ).length;
      const existingTask = store.tasks[taskId];
      const nextTask = {
        ...existingTask,
        reportCount: taskReports,
      };
      if (taskReports >= 3 && existingTask.status === TASK_STATUSES.OPEN) {
        nextTask.status = TASK_STATUSES.HIDDEN;
        nextTask.autoFlagged = true;
        nextTask.flaggedAt = existingTask.flaggedAt || nowIso;
      }
      store.tasks[taskId] = nextTask;
    }

    saveDemoDb(store);
    if (payload.reason === 'Spam / fake' && reportedUserId !== reporterId) {
      await recordStrikeAndCheckAutoRestrict(reportedUserId);
    }
    return store.reports[id];
  }

  const ref = await addDoc(collection(db, 'reports'), {
    ...payload,
    createdAt: serverTimestamp(),
  });

  if (taskId) {
    try {
      const taskRef = doc(db, 'tasks', taskId);
      const taskSnap = await getDoc(taskRef);
      if (taskSnap.exists()) {
        const taskData = taskSnap.data();
        if (
          taskData.status === TASK_STATUSES.OPEN &&
          taskData.posterId !== reporterId
        ) {
          const nextCount = Number(taskData.reportCount || 0) + 1;
          const taskUpdates = { reportCount: nextCount };
          if (nextCount >= 3) {
            taskUpdates.status = TASK_STATUSES.HIDDEN;
            taskUpdates.autoFlagged = true;
            taskUpdates.flaggedAt = serverTimestamp();
          }
          await updateDoc(taskRef, taskUpdates);
        }
      }
    } catch {
      // ignore non-fatal report counter failure
    }
  }

  if (payload.reason === 'Spam / fake' && reportedUserId !== reporterId) {
    await recordStrikeAndCheckAutoRestrict(reportedUserId);
  }

  return { id: ref.id, ...payload, createdAt: nowIso };
}

export async function createUserReport({
  reporterId,
  reportedUserId,
  chatId = '',
  reason,
  note = '',
}) {
  if (!reporterId || !reportedUserId || !reason) {
    throw new Error('Select a reason to submit this report.');
  }
  if (reporterId === reportedUserId) {
    throw new Error('You cannot report your own account.');
  }

  const nowIso = new Date().toISOString();
  const payload = {
    reporterId,
    reportedUserId,
    chatId: String(chatId || '').trim(),
    reason: String(reason).trim(),
    note: String(note || '').trim().slice(0, 600),
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    store.userReports = store.userReports || {};
    const id = `urep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    store.userReports[id] = {
      id,
      ...payload,
      createdAt: nowIso,
    };
    saveDemoDb(store);
    return store.userReports[id];
  }

  const ref = await addDoc(collection(db, 'userReports'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  return { id: ref.id, ...payload, createdAt: nowIso };
}

export async function blockUser(currentUid, targetUid) {
  if (!currentUid || !targetUid) throw new Error('Invalid user reference.');
  if (currentUid === targetUid) throw new Error('You cannot block yourself.');

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const user = store.users[currentUid];
    if (!user) throw new Error('User not found.');
    const nextBlocked = [...new Set([...getBlockedSet(user), targetUid])];
    store.users[currentUid] = {
      ...user,
      blockedUids: nextBlocked,
      blockedUsers: nextBlocked,
    };
    saveDemoDb(store);
    return store.users[currentUid];
  }

  await updateDoc(doc(db, 'users', currentUid), {
    blockedUids: arrayUnion(targetUid),
    blockedUsers: arrayUnion(targetUid),
  });
}

export async function unblockUser(currentUid, targetUid) {
  if (!currentUid || !targetUid) return;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const user = store.users[currentUid];
    if (!user) return;
    const nextBlocked = getBlockedSet(user).filter((id) => id !== targetUid);
    store.users[currentUid] = {
      ...user,
      blockedUids: nextBlocked,
      blockedUsers: nextBlocked,
    };
    saveDemoDb(store);
    return;
  }

  await updateDoc(doc(db, 'users', currentUid), {
    blockedUids: arrayRemove(targetUid),
    blockedUsers: arrayRemove(targetUid),
  });
}
