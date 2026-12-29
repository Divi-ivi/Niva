import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, shouldUseFirestore } from '../firebase';
import { APPLICATION_STATUSES } from '../utils/constants';
import { toJsDate } from '../utils/format';
import { uploadChatImage } from './attachmentService';
import { loadDemoDb, saveDemoDb, subscribeDemoDb } from './demoStore';
import { createNotification, NOTIFICATION_TYPES } from './notificationService';
import { isBlockedBetween } from './safetyService';
import { getUserProfile } from './userService';

const MAX_MESSAGE_LENGTH = 1000;
const CHAT_ALLOWED_STATUSES = new Set([
  APPLICATION_STATUSES.ACCEPTED,
  'completed',
]);

export function canAccessApplicationChat(application) {
  return Boolean(application && CHAT_ALLOWED_STATUSES.has(application.status));
}

function getMessageSortMs(createdAt) {
  if (!createdAt) return Number.MAX_SAFE_INTEGER;
  return toJsDate(createdAt)?.getTime() || 0;
}

function sortMessagesAsc(items = []) {
  return [...items].sort(
    (a, b) => getMessageSortMs(a.createdAt) - getMessageSortMs(b.createdAt)
  );
}

export function subscribeApplicationMessages(applicationId, onData, onError) {
  if (!applicationId) {
    onData?.([]);
    return () => {};
  }

  if (!shouldUseFirestore()) {
    const emit = () => {
      const store = loadDemoDb();
      const app = store.applications?.[applicationId];
      if (!app || !canAccessApplicationChat(app)) {
        onData?.([]);
        return;
      }
      const all = Object.values(store.applicationMessages || {}).filter(
        (m) => m.applicationId === applicationId
      );
      onData?.(sortMessagesAsc(all));
    };
    emit();
    return subscribeDemoDb(emit);
  }

  const q = query(
    collection(db, 'applications', applicationId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));
      onData?.(sortMessagesAsc(list));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function sendApplicationMessage({
  applicationId,
  senderUid,
  text = '',
  imageFile = null,
  imageUrl = '',
  compressedImageDataUrl = '',
  recipientUid = '',
  taskTitle = '',
  gigId = '',
}) {
  if (!applicationId || !senderUid) {
    throw new Error('Unable to send message without application details.');
  }

  const cleanText = String(text || '').trim();
  if (cleanText.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`);
  }

  const hasImageAttachment = Boolean(
    imageFile || compressedImageDataUrl || (imageUrl && String(imageUrl).trim())
  );
  if (!cleanText && !hasImageAttachment) {
    throw new Error('Type a message or attach an image before sending.');
  }

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const app = store.applications?.[applicationId];
    if (!app) {
      throw new Error('Application not found.');
    }
    if (!canAccessApplicationChat(app)) {
      throw new Error('Chat unlocks once an application is accepted.');
    }
    if (app.posterId !== senderUid && app.workerId !== senderUid) {
      throw new Error('Only the gig poster and accepted worker can chat.');
    }

    const otherUidCheck = app.posterId === senderUid ? app.workerId : app.posterId;
    if (
      isBlockedBetween(store.users?.[senderUid], store.users?.[otherUidCheck])
    ) {
      throw new Error(
        'Messaging is disabled because this conversation is blocked.'
      );
    }

    let finalImageUrl = String(imageUrl || '').trim();
    if (!finalImageUrl && (imageFile || compressedImageDataUrl)) {
      finalImageUrl = await uploadChatImage({
        uid: senderUid,
        applicationId,
        file: imageFile,
        compressedDataUrl: compressedImageDataUrl,
      });
    }

    const latestStore = loadDemoDb();
    latestStore.applicationMessages = latestStore.applicationMessages || {};
    const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      applicationId,
      senderId: senderUid,
      text: cleanText,
      readBy: [senderUid],
      ...(finalImageUrl ? { imageUrl: finalImageUrl } : {}),
      createdAt: new Date().toISOString(),
    };
    latestStore.applicationMessages[id] = record;
    saveDemoDb(latestStore);

    const otherUid =
      recipientUid || (app.posterId === senderUid ? app.workerId : app.posterId);
    const resolvedTask = latestStore.tasks?.[app.taskId];
    const resolvedTitle = taskTitle || resolvedTask?.title || 'Gig';
    try {
      await createNotification({
        userId: otherUid,
        fromUserId: senderUid,
        type: NOTIFICATION_TYPES.NEW_MESSAGE,
        title: `New message on ${resolvedTitle}`,
        message: cleanText ? cleanText.slice(0, 140) : 'Sent an image',
        gigId: gigId || app.taskId || '',
        applicationId,
      });
    } catch {
      // ignore non-fatal notification error
    }

    return record;
  }

  if (isFirebaseConfigured && !auth?.currentUser?.emailVerified) {
    throw new Error('Please verify your email address before sending messages.');
  }

  let resolvedRecipient = recipientUid;
  let resolvedGigId = gigId;
  let resolvedTitle = taskTitle;
  try {
    const appSnap = await getDoc(doc(db, 'applications', applicationId));
    if (appSnap.exists()) {
      const appData = appSnap.data();
      if (!resolvedRecipient) {
        resolvedRecipient =
          appData.posterId === senderUid ? appData.workerId : appData.posterId;
      }
      if (!resolvedGigId) {
        resolvedGigId = appData.taskId || '';
      }
    }
  } catch {
    // ignore metadata lookup failure if offline/unavailable
  }

  if (resolvedRecipient) {
    const [senderProfile, recipientProfile] = await Promise.all([
      getUserProfile(senderUid).catch(() => null),
      getUserProfile(resolvedRecipient).catch(() => null),
    ]);
    if (isBlockedBetween(senderProfile, recipientProfile || resolvedRecipient)) {
      throw new Error(
        'Messaging is disabled because this conversation is blocked.'
      );
    }
  }

  let finalImageUrl = String(imageUrl || '').trim();
  if (!finalImageUrl && (imageFile || compressedImageDataUrl)) {
    finalImageUrl = await uploadChatImage({
      uid: senderUid,
      applicationId,
      file: imageFile,
      compressedDataUrl: compressedImageDataUrl,
    });
  }

  const messageDoc = {
    senderId: senderUid,
    text: cleanText,
    readBy: [senderUid],
    ...(finalImageUrl ? { imageUrl: finalImageUrl } : {}),
    createdAt: serverTimestamp(),
  };

  const ref = await addDoc(
    collection(db, 'applications', applicationId, 'messages'),
    messageDoc
  );

  // Determine gig title for notification if not explicitly passed by caller
  if (!resolvedTitle && resolvedGigId) {
    try {
      const taskSnap = await getDoc(doc(db, 'tasks', resolvedGigId));
      if (taskSnap.exists()) {
        resolvedTitle = taskSnap.data()?.title || '';
      }
    } catch {
      // ignore metadata lookup failure
    }
  }

  if (resolvedRecipient && resolvedRecipient !== senderUid) {
    try {
      await createNotification({
        userId: resolvedRecipient,
        fromUserId: senderUid,
        type: NOTIFICATION_TYPES.NEW_MESSAGE,
        title: `New message on ${resolvedTitle || 'Gig'}`,
        message: cleanText ? cleanText.slice(0, 140) : 'Sent an image',
        gigId: resolvedGigId || '',
        applicationId,
      });
    } catch {
      // ignore non-fatal notification error
    }
  }

  return {
    id: ref.id,
    applicationId,
    senderId: senderUid,
    text: cleanText,
    readBy: [senderUid],
    ...(finalImageUrl ? { imageUrl: finalImageUrl } : {}),
    createdAt: new Date().toISOString(),
  };
}

export async function markApplicationMessagesSeen(applicationId, viewerUid) {
  if (!applicationId || !viewerUid) return 0;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    let changed = 0;
    const nowIso = new Date().toISOString();
    Object.keys(store.applicationMessages || {}).forEach((id) => {
      const m = store.applicationMessages[id];
      if (
        m.applicationId === applicationId &&
        m.senderId !== viewerUid &&
        (!Array.isArray(m.readBy) || !m.readBy.includes(viewerUid))
      ) {
        const prevReadBy = Array.isArray(m.readBy) ? m.readBy : [m.senderId];
        store.applicationMessages[id] = {
          ...m,
          readBy: [...new Set([...prevReadBy, viewerUid])],
          seenAt: m.seenAt || nowIso,
        };
        changed += 1;
      }
    });
    if (changed > 0) saveDemoDb(store);
    return changed;
  }

  try {
    const snap = await getDocs(
      collection(db, 'applications', applicationId, 'messages')
    );
    const updates = snap.docs.filter((d) => {
      const data = d.data();
      return (
        data.senderId !== viewerUid &&
        (!Array.isArray(data.readBy) || !data.readBy.includes(viewerUid))
      );
    });
    if (updates.length === 0) return 0;
    await Promise.all(
      updates.map((d) =>
        updateDoc(doc(db, 'applications', applicationId, 'messages', d.id), {
          readBy: arrayUnion(viewerUid),
          seenAt: serverTimestamp(),
        })
      )
    );
    return updates.length;
  } catch {
    return 0;
  }
}
