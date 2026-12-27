import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { APPEAL_WINDOW_DAYS } from '../utils/constants';
import { toJsDate } from '../utils/format';
import { uploadCompressedImage } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getAppealWindowInfo(profile, referenceDate = new Date()) {
  if (!profile?.restricted) return null;

  const restrictedDate = toJsDate(profile.restrictedAt) || referenceDate;
  const deadlineMs =
    restrictedDate.getTime() + APPEAL_WINDOW_DAYS * MS_PER_DAY;
  const remainingMs = deadlineMs - referenceDate.getTime();
  const daysLeft = Math.max(0, Math.ceil(remainingMs / MS_PER_DAY));
  const appealStatus = profile.appealStatus || '';
  const isExpired =
    appealStatus === 'expired' ||
    (remainingMs <= 0 && !['submitted', 'approved'].includes(appealStatus));

  return {
    appealStatus,
    daysLeft,
    deadlineDate: new Date(deadlineMs),
    remainingMs,
    isExpired,
  };
}

export async function syncExpiredAppealStatus(profile, referenceDate = new Date()) {
  if (!profile?.uid || !profile?.restricted) return profile;
  const status = profile.appealStatus || '';
  if (['submitted', 'approved', 'rejected', 'expired'].includes(status)) {
    return profile;
  }

  const info = getAppealWindowInfo(profile, referenceDate);
  if (!info || info.remainingMs > 0) return profile;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.users?.[profile.uid]) {
      store.users[profile.uid] = {
        ...store.users[profile.uid],
        appealStatus: 'expired',
      };
      saveDemoDb(store);
      return { ...store.users[profile.uid], uid: profile.uid };
    }
    return { ...profile, appealStatus: 'expired' };
  }

  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      appealStatus: 'expired',
    });
    return { ...profile, appealStatus: 'expired' };
  } catch {
    return profile;
  }
}

export async function submitAppeal({
  userProfile,
  appealNote,
  proofFile = null,
  compressedProofDataUrl = '',
}) {
  if (!userProfile?.uid) {
    throw new Error('Please log in to submit an appeal.');
  }
  if (!userProfile.restricted) {
    throw new Error('Your account is active and does not need an appeal.');
  }
  if (userProfile.appealStatus === 'submitted') {
    throw new Error('Proof has already been submitted and is under admin review.');
  }

  const info = getAppealWindowInfo(userProfile);
  if (info?.isExpired) {
    throw new Error('The 15-day appeal window has expired.');
  }

  const cleanNote = String(appealNote || '').trim().slice(0, 800);
  if (cleanNote.length < 5) {
    throw new Error('Add a short explanation (at least 5 characters).');
  }

  let appealProofUrl = '';
  if (proofFile || compressedProofDataUrl) {
    appealProofUrl = await uploadCompressedImage({
      folder: 'appeals',
      scopeId: userProfile.uid,
      uid: userProfile.uid,
      file: proofFile,
      compressedDataUrl: compressedProofDataUrl,
      inlineLimitBytes: 850000,
    });
  }

  const payload = {
    userId: userProfile.uid,
    userName: userProfile.name || 'Niva Member',
    appealNote: cleanNote,
    ...(appealProofUrl ? { appealProofUrl } : {}),
    status: 'pending',
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    store.appeals = store.appeals || {};
    const id = `appeal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    store.appeals[id] = record;
    if (store.users?.[userProfile.uid]) {
      store.users[userProfile.uid] = {
        ...store.users[userProfile.uid],
        appealStatus: 'submitted',
      };
    }
    saveDemoDb(store);
    return {
      appeal: record,
      updatedProfile: store.users?.[userProfile.uid] || {
        ...userProfile,
        appealStatus: 'submitted',
      },
    };
  }

  const ref = await addDoc(collection(db, 'appeals'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, 'users', userProfile.uid), {
    appealStatus: 'submitted',
  });

  return {
    appeal: {
      id: ref.id,
      ...payload,
      createdAt: new Date().toISOString(),
    },
    updatedProfile: {
      ...userProfile,
      appealStatus: 'submitted',
    },
  };
}

export async function getAppealsForUser(uid) {
  if (!uid) return [];

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return Object.values(store.appeals || {})
      .filter((a) => a.userId === uid)
      .sort(
        (a, b) =>
          (toJsDate(b.createdAt)?.getTime() || 0) -
          (toJsDate(a.createdAt)?.getTime() || 0)
      );
  }

  const snap = await getDocs(
    query(collection(db, 'appeals'), where('userId', '==', uid))
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort(
      (a, b) =>
        (toJsDate(b.createdAt)?.getTime() || 0) -
        (toJsDate(a.createdAt)?.getTime() || 0)
    );
}
