import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { toJsDate } from '../utils/format';
import { loadDemoDb, saveDemoDb, subscribeDemoDb } from './demoStore';
import { getNotificationPrefs } from './userService';

export const NOTIFICATION_TYPES = {
  NEW_APPLICANT: 'new_applicant',
  APPLICATION_ACCEPTED: 'application_accepted',
  GIG_COMPLETED: 'gig_completed',
  NEW_REVIEW: 'new_review',
  NEW_MESSAGE: 'new_message',
  DIRECT_INVITE: 'direct_invite',
  ACCOUNT_RESTORED: 'account_restored',
};

const ALLOWED_TYPES = new Set(Object.values(NOTIFICATION_TYPES));

export function isNotificationTypeEnabled(type, notificationPrefs) {
  const prefs = getNotificationPrefs({ notificationPrefs });
  if (type === NOTIFICATION_TYPES.NEW_MESSAGE) {
    return prefs.newMessages;
  }
  if (
    [
      NOTIFICATION_TYPES.NEW_APPLICANT,
      NOTIFICATION_TYPES.APPLICATION_ACCEPTED,
      NOTIFICATION_TYPES.GIG_COMPLETED,
    ].includes(type)
  ) {
    return prefs.applicationUpdates;
  }
  if (type === NOTIFICATION_TYPES.DIRECT_INVITE) {
    return prefs.gigAlerts;
  }
  if (type === NOTIFICATION_TYPES.NEW_REVIEW) {
    return prefs.paymentsAndReviews;
  }
  return true;
}

function sortNotificationsNewest(items = []) {
  return [...items].reverse().sort((a, b) => {
    const da = toJsDate(a.createdAt)?.getTime() || 0;
    const dbTime = toJsDate(b.createdAt)?.getTime() || 0;
    return dbTime - da;
  });
}

export async function createNotification({
  userId,
  fromUserId = '',
  type,
  title,
  message,
  gigId = '',
  applicationId = '',
}) {
  if (!userId || !ALLOWED_TYPES.has(type) || !title || !message) {
    return null;
  }
  if (fromUserId && fromUserId === userId) {
    return null;
  }

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const recipient = store.users?.[userId];
    if (
      recipient &&
      !isNotificationTypeEnabled(type, recipient.notificationPrefs)
    ) {
      return null;
    }
  } else {
    try {
      const recipientSnap = await getDoc(doc(db, 'users', userId));
      if (recipientSnap.exists()) {
        const recipientData = recipientSnap.data();
        if (!isNotificationTypeEnabled(type, recipientData?.notificationPrefs)) {
          return null;
        }
      }
    } catch {
      // Allow notification creation if recipient doc isn't readable in this context
    }
  }

  const payload = {
    userId,
    ...(fromUserId ? { fromUserId } : {}),
    type,
    title: String(title).trim().slice(0, 120),
    message: String(message).trim().slice(0, 240),
    gigId: gigId ? String(gigId) : '',
    ...(applicationId ? { applicationId: String(applicationId) } : {}),
    read: false,
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    store.notifications = store.notifications || {};
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    store.notifications[id] = record;
    saveDemoDb(store);
    return record;
  }

  const ref = await addDoc(collection(db, 'notifications'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  return {
    id: ref.id,
    ...payload,
    createdAt: new Date().toISOString(),
  };
}

export function subscribeNotifications(userId, onData, onError) {
  if (!userId) {
    onData?.([]);
    return () => {};
  }

  if (!shouldUseFirestore()) {
    const emit = () => {
      const store = loadDemoDb();
      const all = Object.values(store.notifications || {}).filter(
        (n) => n.userId === userId
      );
      onData?.(sortNotificationsNewest(all));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
      onData?.(sortNotificationsNewest(list));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function markNotificationRead(notificationId, userId) {
  if (!notificationId || !userId) return;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const item = store.notifications?.[notificationId];
    if (!item || item.userId !== userId || item.read) return;
    store.notifications[notificationId] = { ...item, read: true };
    saveDemoDb(store);
    return;
  }

  await updateDoc(doc(db, 'notifications', notificationId), {
    read: true,
  });
}

export async function markAllNotificationsRead(userId, notifications = []) {
  if (!userId) return;
  const unreadIds = (notifications || [])
    .filter((n) => n && n.userId === userId && !n.read && n.id)
    .map((n) => n.id);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    let changed = false;
    Object.keys(store.notifications || {}).forEach((id) => {
      const item = store.notifications[id];
      if (item && item.userId === userId && !item.read) {
        store.notifications[id] = { ...item, read: true };
        changed = true;
      }
    });
    if (changed) saveDemoDb(store);
    return;
  }

  if (unreadIds.length === 0) return;

  const batch = writeBatch(db);
  unreadIds.forEach((id) => {
    batch.update(doc(db, 'notifications', id), { read: true });
  });
  await batch.commit();
}

export async function markChatNotificationsRead(
  userId,
  applicationId,
  notificationsList = null
) {
  if (!userId || !applicationId) return;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    let changed = false;
    Object.keys(store.notifications || {}).forEach((id) => {
      const item = store.notifications[id];
      if (
        item &&
        item.userId === userId &&
        !item.read &&
        item.type === NOTIFICATION_TYPES.NEW_MESSAGE &&
        item.applicationId === applicationId
      ) {
        store.notifications[id] = { ...item, read: true };
        changed = true;
      }
    });
    if (changed) saveDemoDb(store);
    return;
  }

  let unreadIds = [];
  if (Array.isArray(notificationsList)) {
    unreadIds = notificationsList
      .filter(
        (n) =>
          n &&
          n.userId === userId &&
          !n.read &&
          n.type === NOTIFICATION_TYPES.NEW_MESSAGE &&
          n.applicationId === applicationId &&
          n.id
      )
      .map((n) => n.id);
  } else {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', userId))
    );
    unreadIds = snap.docs
      .filter((d) => {
        const data = d.data();
        return (
          !data.read &&
          data.type === NOTIFICATION_TYPES.NEW_MESSAGE &&
          data.applicationId === applicationId
        );
      })
      .map((d) => d.id);
  }

  if (unreadIds.length === 0) return;

  const batch = writeBatch(db);
  unreadIds.forEach((id) => {
    batch.update(doc(db, 'notifications', id), { read: true });
  });
  await batch.commit();
}
