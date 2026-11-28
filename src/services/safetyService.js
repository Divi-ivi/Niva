import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { loadDemoDb, saveDemoDb } from './demoStore';

export function isBlockedBetween(myProfile, otherProfileOrUid) {
  if (!myProfile || !otherProfileOrUid) return false;
  const otherUid =
    typeof otherProfileOrUid === 'string'
      ? otherProfileOrUid
      : otherProfileOrUid.uid;
  if (!otherUid) return false;

  const myBlocked = Array.isArray(myProfile.blockedUids)
    ? myProfile.blockedUids
    : [];
  if (myBlocked.includes(otherUid)) return true;

  if (typeof otherProfileOrUid === 'object') {
    const theirBlocked = Array.isArray(otherProfileOrUid.blockedUids)
      ? otherProfileOrUid.blockedUids
      : [];
    if (theirBlocked.includes(myProfile.uid)) return true;
  }

  return false;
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

  const payload = {
    reporterId,
    reportedUserId,
    taskId: taskId || null,
    reason: reason.trim(),
    details: details.trim().slice(0, 500),
    status: 'new',
  };

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    const id = `report_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    store.reports[id] = {
      id,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    saveDemoDb(store);
    return store.reports[id];
  }

  const ref = await addDoc(collection(db, 'reports'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  return { id: ref.id, ...payload, createdAt: new Date().toISOString() };
}

export async function blockUser(currentUid, targetUid) {
  if (!currentUid || !targetUid) throw new Error('Invalid user reference.');
  if (currentUid === targetUid) throw new Error('You cannot block yourself.');

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    const user = store.users[currentUid];
    if (!user) throw new Error('User not found.');
    const existing = Array.isArray(user.blockedUids) ? user.blockedUids : [];
    if (!existing.includes(targetUid)) {
      store.users[currentUid] = {
        ...user,
        blockedUids: [...existing, targetUid],
      };
      saveDemoDb(store);
    }
    return store.users[currentUid];
  }

  await updateDoc(doc(db, 'users', currentUid), {
    blockedUids: arrayUnion(targetUid),
  });
}

export async function unblockUser(currentUid, targetUid) {
  if (!currentUid || !targetUid) return;

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    const user = store.users[currentUid];
    if (!user) return;
    store.users[currentUid] = {
      ...user,
      blockedUids: (user.blockedUids || []).filter((id) => id !== targetUid),
    };
    saveDemoDb(store);
    return;
  }

  await updateDoc(doc(db, 'users', currentUid), {
    blockedUids: arrayRemove(targetUid),
  });
}
