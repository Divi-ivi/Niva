import {
  arrayRemove,
  arrayUnion,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, shouldUseFirestore, storage } from '../firebase';
import { AGE_TIERS, MAX_BIO_LENGTH, ROLES } from '../utils/constants';
import { loadDemoDb, saveDemoDb } from './demoStore';

export async function getUserProfile(uid) {
  if (!uid) return null;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const found = store.users[uid];
    return found ? { ...found, uid } : null;
  }

  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid: snap.id, ...snap.data() };
}

export async function ensureFirestoreUserProfile(authUser) {
  if (!authUser?.uid) return null;

  const existing = await getUserProfile(authUser.uid);
  if (existing) {
    if (
      shouldUseFirestore() &&
      authUser.emailVerified &&
      (!existing.emailVerified || !existing.phoneVerified)
    ) {
      await updateDoc(doc(db, 'users', authUser.uid), {
        emailVerified: true,
        phoneVerified: true,
      });
      return { ...existing, emailVerified: true, phoneVerified: true };
    }
    return existing;
  }

  if (!shouldUseFirestore()) return null;

  const cleanEmail = (authUser.email || '').trim().toLowerCase();
  const fallbackName =
    authUser.displayName?.trim() ||
    (cleanEmail ? cleanEmail.split('@')[0].slice(0, 40) : 'Niva Member');
  const displayName = fallbackName.length >= 2 ? fallbackName : 'Niva Member';

  const profileDoc = {
    uid: authUser.uid,
    role: ROLES.MEMBER,
    name: displayName,
    displayName,
    email: cleanEmail,
    photoURL: authUser.photoURL || '',
    city: '',
    bio: '',
    skills: [],
    workMode: 'both',
    dob: '2000-01-01',
    ageTier: AGE_TIERS.ADULT,
    isMinor: false,
    parentalConsent: null,
    phone: '',
    phoneVerified: Boolean(authUser.emailVerified),
    emailVerified: Boolean(authUser.emailVerified),
    ratingAvg: 0,
    ratingCount: 0,
    blockedUids: [],
    createdAt: serverTimestamp(),
  };

  await setDoc(doc(db, 'users', authUser.uid), profileDoc);
  return { ...profileDoc, createdAt: new Date().toISOString() };
}

export async function getUsersMap(uids = []) {
  const unique = [...new Set(uids.filter(Boolean))];
  const map = {};
  if (unique.length === 0) return map;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    unique.forEach((uid) => {
      if (store.users[uid]) {
        map[uid] = { ...store.users[uid], uid };
      }
    });
    return map;
  }

  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (snap.exists()) {
          map[uid] = { uid: snap.id, ...snap.data() };
        }
      } catch {
        // Ignore individual lookup errors
      }
    })
  );
  return map;
}

export async function updateUserProfile(uid, updates) {
  if (!uid) throw new Error('User ID is required.');

  const payload = {};
  if (typeof updates.name === 'string') payload.name = updates.name.trim();
  if (typeof updates.city === 'string') payload.city = updates.city.trim();
  if (typeof updates.bio === 'string') {
    payload.bio = updates.bio.slice(0, MAX_BIO_LENGTH);
  }
  if (Array.isArray(updates.skills)) {
    payload.skills = updates.skills.map((s) => s.trim()).filter(Boolean);
  }
  if (['online', 'offline', 'both'].includes(updates.workMode)) {
    payload.workMode = updates.workMode;
  }
  if (typeof updates.photoURL === 'string') {
    payload.photoURL = updates.photoURL;
  }

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (!store.users[uid]) throw new Error('Profile not found.');
    store.users[uid] = { ...store.users[uid], ...payload };
    saveDemoDb(store);
    return { ...store.users[uid], uid };
  }

  await updateDoc(doc(db, 'users', uid), payload);
  return getUserProfile(uid);
}

function resizeImageToDataUrl(file, maxSize = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadAvatar(uid, file) {
  if (!uid || !file) throw new Error('Select an image file first.');
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (JPG, PNG, WebP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be smaller than 5 MB.');
  }

  if (!shouldUseFirestore()) {
    const dataUrl = await resizeImageToDataUrl(file, 256);
    await updateUserProfile(uid, { photoURL: dataUrl });
    return dataUrl;
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `avatars/${uid}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  await updateUserProfile(uid, { photoURL: url });
  return url;
}

export async function markAccountVerified(uid, email, authUser = null) {
  if (!uid) throw new Error('User ID is required.');
  const updates = {
    phoneVerified: true,
    emailVerified: true,
  };
  if (email && typeof email === 'string') {
    updates.email = email.trim().toLowerCase();
  }

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (!store.users[uid]) throw new Error('User not found.');
    store.users[uid] = {
      ...store.users[uid],
      ...updates,
    };
    saveDemoDb(store);
    return { ...store.users[uid], uid };
  }

  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    return ensureFirestoreUserProfile(
      authUser || {
        uid,
        email: updates.email || '',
        emailVerified: true,
      }
    );
  }

  await updateDoc(userRef, updates);
  return { uid: snap.id, ...snap.data(), ...updates };
}

function getSavedStorageKey(uid) {
  return `niva_saved_gigs_v1_${uid}`;
}

export function getCachedSavedGigIds(uid, profileSaved = []) {
  const fromProfile = Array.isArray(profileSaved) ? profileSaved : [];
  if (!uid) return [...new Set(fromProfile)];
  try {
    const raw = localStorage.getItem(getSavedStorageKey(uid));
    if (!raw) return [...new Set(fromProfile)];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...new Set(fromProfile)];
    // Prefer profile array once populated, merged safely with any local cache
    return fromProfile.length > 0
      ? [...new Set([...fromProfile, ...parsed])]
      : [...new Set(parsed)];
  } catch {
    return [...new Set(fromProfile)];
  }
}

export function setCachedSavedGigIds(uid, savedIds = []) {
  if (!uid) return;
  try {
    localStorage.setItem(
      getSavedStorageKey(uid),
      JSON.stringify([...new Set(savedIds)])
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function toggleSavedGig(uid, taskId, currentSavedIds = []) {
  if (!uid || !taskId) {
    throw new Error('Log in to save gigs.');
  }

  const current = Array.isArray(currentSavedIds)
    ? [...new Set(currentSavedIds)]
    : [];
  const alreadySaved = current.includes(taskId);
  const nextSaved = alreadySaved
    ? current.filter((id) => id !== taskId)
    : [...current, taskId];

  setCachedSavedGigIds(uid, nextSaved);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.users[uid]) {
      store.users[uid] = {
        ...store.users[uid],
        savedGigs: nextSaved,
      };
      saveDemoDb(store);
    }
    return { savedIds: nextSaved, isSaved: !alreadySaved };
  }

  const userRef = doc(db, 'users', uid);
  await updateDoc(userRef, {
    savedGigs: alreadySaved ? arrayRemove(taskId) : arrayUnion(taskId),
  });

  return { savedIds: nextSaved, isSaved: !alreadySaved };
}
