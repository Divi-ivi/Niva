import {
  arrayRemove,
  arrayUnion,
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
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, shouldUseFirestore, storage } from '../firebase';
import {
  AGE_TIERS,
  MAX_BIO_LENGTH,
  MAX_PORTFOLIO_ITEMS,
  MAX_SKILLS,
  ROLES,
} from '../utils/constants';
import { validateUpiId } from '../utils/validators';
import { uploadCompressedImage } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';

export const DEFAULT_PROFILE_PRIVACY = {
  showCity: true,
  showBio: true,
  showSkills: true,
  showMode: true,
};

export const DEFAULT_NOTIFICATION_PREFS = {
  newMessages: true,
  applicationUpdates: true,
  gigAlerts: true,
  paymentsAndReviews: true,
};

export const DEFAULT_AVAILABILITY = 'available';

export function getBlockedUidList(profile) {
  if (!profile || typeof profile !== 'object') return [];
  const legacy = Array.isArray(profile.blockedUids) ? profile.blockedUids : [];
  const modern = Array.isArray(profile.blockedUsers) ? profile.blockedUsers : [];
  return [...new Set([...legacy, ...modern].filter(Boolean))];
}

export function getNotificationPrefs(profile) {
  const raw =
    profile?.notificationPrefs && typeof profile.notificationPrefs === 'object'
      ? profile.notificationPrefs
      : {};
  return {
    newMessages: raw.newMessages !== false,
    applicationUpdates: raw.applicationUpdates !== false,
    gigAlerts: raw.gigAlerts !== false,
    paymentsAndReviews: raw.paymentsAndReviews !== false,
  };
}

export function normalizeAvailabilityValue(value) {
  if (value === 'available' || value === 'open') return 'available';
  if (value === 'unavailable' || value === 'busy') return 'unavailable';
  if (value === 'hidden') return 'hidden';
  return '';
}

export function getProfileAvailability(profile) {
  return normalizeAvailabilityValue(profile?.availability) || DEFAULT_AVAILABILITY;
}

export function getProfilePrivacy(profile) {
  const raw =
    profile?.privacy && typeof profile.privacy === 'object'
      ? profile.privacy
      : {};
  return {
    showCity: raw.showCity !== false,
    showBio: raw.showBio !== false,
    showSkills: raw.showSkills !== false,
    showMode: raw.showMode !== false,
  };
}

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
    availability: DEFAULT_AVAILABILITY,
    dob: '2000-01-01',
    ageTier: AGE_TIERS.ADULT,
    isMinor: false,
    parentalConsent: null,
    phone: '',
    phoneVerified: Boolean(authUser.emailVerified),
    emailVerified: Boolean(authUser.emailVerified),
    ratingAvg: 0,
    ratingCount: 0,
    paidGigsCount: 0,
    completedGigsCount: 0,
    savedWorkers: [],
    portfolioItems: [],
    topTags: [],
    tagCounts: {},
    blockedUids: [],
    blockedUsers: [],
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
    restricted: false,
    restrictedAt: null,
    appealStatus: '',
    strikeCount: 0,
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
    payload.skills = updates.skills
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, MAX_SKILLS);
  }
  if (['online', 'offline', 'both'].includes(updates.workMode)) {
    payload.workMode = updates.workMode;
  }
  const normalizedAvailability = normalizeAvailabilityValue(updates.availability);
  if (normalizedAvailability) {
    payload.availability = normalizedAvailability;
  }
  if (typeof updates.photoURL === 'string') {
    payload.photoURL = updates.photoURL;
  }
  if (updates.privacy && typeof updates.privacy === 'object') {
    payload.privacy = getProfilePrivacy({ privacy: updates.privacy });
  }
  if (
    updates.notificationPrefs &&
    typeof updates.notificationPrefs === 'object'
  ) {
    payload.notificationPrefs = getNotificationPrefs({
      notificationPrefs: updates.notificationPrefs,
    });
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

export async function getPrivateUpiId(uid) {
  if (!uid) return '';

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return store.userPrivatePayouts?.[uid]?.upiId || '';
  }

  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'payout'));
    if (!snap.exists()) return '';
    return snap.data()?.upiId || '';
  } catch {
    return '';
  }
}

export async function incrementUserReliabilityStat(uid, fieldName) {
  if (!uid || !['paidGigsCount', 'completedGigsCount'].includes(fieldName)) {
    return;
  }

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (!store.users[uid]) return;
    const current = Number(store.users[uid][fieldName] || 0);
    store.users[uid] = {
      ...store.users[uid],
      [fieldName]: current + 1,
    };
    saveDemoDb(store);
    return;
  }

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const current = Number(snap.data()?.[fieldName] || 0);
    await updateDoc(ref, {
      [fieldName]: current + 1,
    });
  } catch {
    // Non-fatal stats increment failure
  }
}

export async function savePrivateUpiId(uid, rawUpiId) {
  if (!uid) throw new Error('User ID is required.');
  const cleanUpi = String(rawUpiId || '').trim();
  const upiErr = validateUpiId(cleanUpi);
  if (upiErr) throw new Error(upiErr);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    store.userPrivatePayouts = store.userPrivatePayouts || {};
    store.applicationPrivatePayouts = store.applicationPrivatePayouts || {};

    if (cleanUpi) {
      store.userPrivatePayouts[uid] = { upiId: cleanUpi, uid };
    } else {
      delete store.userPrivatePayouts[uid];
    }

    // Keep any pending/accepted applications from this worker synced
    Object.values(store.applications || {}).forEach((app) => {
      if (
        app.workerId === uid &&
        ['pending', 'accepted'].includes(app.status)
      ) {
        if (cleanUpi) {
          store.applicationPrivatePayouts[app.id] = {
            upiId: cleanUpi,
            workerId: uid,
          };
        } else {
          delete store.applicationPrivatePayouts[app.id];
        }
      }
    });

    saveDemoDb(store);
    return cleanUpi;
  }

  await setDoc(doc(db, 'users', uid, 'private', 'payout'), {
    upiId: cleanUpi,
    uid,
    updatedAt: serverTimestamp(),
  });

  // Sync to active worker applications so accepted posters see updated UPI ID immediately
  try {
    const appsSnap = await getDocs(
      query(collection(db, 'applications'), where('workerId', '==', uid))
    );
    await Promise.all(
      appsSnap.docs
        .filter((d) => ['pending', 'accepted'].includes(d.data()?.status))
        .map((d) =>
          setDoc(doc(db, 'applications', d.id, 'private', 'payout'), {
            upiId: cleanUpi,
            workerId: uid,
            updatedAt: serverTimestamp(),
          })
        )
    );
  } catch {
    // Ignore sync errors on closed/unrelated applications
  }

  return cleanUpi;
}

function getSavedWorkersStorageKey(uid) {
  return `niva_saved_workers_v1_${uid}`;
}

export function getCachedSavedWorkers(uid, profileSaved = []) {
  const fromProfile = Array.isArray(profileSaved) ? profileSaved : [];
  if (!uid) return fromProfile;
  if (fromProfile.length > 0) return fromProfile;
  try {
    const raw = localStorage.getItem(getSavedWorkersStorageKey(uid));
    if (!raw) return fromProfile;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fromProfile;
  } catch {
    return fromProfile;
  }
}

export function setCachedSavedWorkers(uid, workers = []) {
  if (!uid) return;
  try {
    localStorage.setItem(getSavedWorkersStorageKey(uid), JSON.stringify(workers));
  } catch {
    // ignore storage errors
  }
}

export async function toggleSavedWorker(
  posterUid,
  workerInfo,
  currentSavedWorkers = []
) {
  if (!posterUid || !workerInfo?.uid) {
    throw new Error('Log in to save workers.');
  }
  if (posterUid === workerInfo.uid) {
    throw new Error('You cannot save yourself as a worker.');
  }

  const current = Array.isArray(currentSavedWorkers) ? currentSavedWorkers : [];
  const exists = current.some((w) => w.uid === workerInfo.uid);
  const nextWorkers = exists
    ? current.filter((w) => w.uid !== workerInfo.uid)
    : [
        {
          uid: workerInfo.uid,
          name: workerInfo.name || 'Helper',
          photoURL: workerInfo.photoURL || '',
          savedAt: new Date().toISOString(),
        },
        ...current.filter((w) => w.uid !== workerInfo.uid),
      ].slice(0, 50);

  setCachedSavedWorkers(posterUid, nextWorkers);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.users[posterUid]) {
      store.users[posterUid] = {
        ...store.users[posterUid],
        savedWorkers: nextWorkers,
      };
      saveDemoDb(store);
    }
    return { savedWorkers: nextWorkers, isSaved: !exists };
  }

  await updateDoc(doc(db, 'users', posterUid), {
    savedWorkers: nextWorkers,
  });

  return { savedWorkers: nextWorkers, isSaved: !exists };
}

export async function addPortfolioSample(
  uid,
  { title, caption = '', imageFile = null, compressedImageDataUrl = '' },
  currentItems = []
) {
  if (!uid) throw new Error('Please log in to add portfolio samples.');
  const existing = Array.isArray(currentItems) ? currentItems : [];
  if (existing.length >= MAX_PORTFOLIO_ITEMS) {
    throw new Error(`You can save up to ${MAX_PORTFOLIO_ITEMS} sample work items.`);
  }
  const cleanTitle = String(title || '').trim().slice(0, 80);
  if (cleanTitle.length < 2) {
    throw new Error('Give your sample a short title (at least 2 characters).');
  }
  const cleanCaption = String(caption || '').trim().slice(0, 240);

  let imageUrl = '';
  if (imageFile || compressedImageDataUrl) {
    imageUrl = await uploadCompressedImage({
      folder: 'portfolio',
      scopeId: uid,
      uid,
      file: imageFile,
      compressedDataUrl: compressedImageDataUrl,
      inlineLimitBytes: 180000,
    });
  }

  const item = {
    id: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    caption: cleanCaption,
    ...(imageUrl ? { imageUrl } : {}),
    createdAt: new Date().toISOString(),
  };

  const nextItems = [item, ...existing].slice(0, MAX_PORTFOLIO_ITEMS);

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (!store.users[uid]) throw new Error('Profile not found.');
    store.users[uid] = {
      ...store.users[uid],
      portfolioItems: nextItems,
    };
    saveDemoDb(store);
    return nextItems;
  }

  await updateDoc(doc(db, 'users', uid), {
    portfolioItems: nextItems,
  });
  return nextItems;
}

export async function removePortfolioSample(uid, sampleId, currentItems = []) {
  if (!uid || !sampleId) return currentItems || [];
  const nextItems = (Array.isArray(currentItems) ? currentItems : []).filter(
    (item) => item.id !== sampleId
  );

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.users[uid]) {
      store.users[uid] = {
        ...store.users[uid],
        portfolioItems: nextItems,
      };
      saveDemoDb(store);
    }
    return nextItems;
  }

  await updateDoc(doc(db, 'users', uid), {
    portfolioItems: nextItems,
  });
  return nextItems;
}

export async function exportUserData(uid) {
  if (!uid) throw new Error('Log in to download your data.');

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const profile = store.users?.[uid] ? { ...store.users[uid], uid } : null;
    const upiId = store.userPrivatePayouts?.[uid]?.upiId || '';
    const postedGigs = Object.values(store.tasks || {}).filter(
      (t) => t.posterId === uid
    );
    const applications = Object.values(store.applications || {}).filter(
      (a) => a.workerId === uid
    );
    const savedSearches = Object.values(store.savedSearches || {}).filter(
      (s) => s.userId === uid
    );

    return {
      exportedAt: new Date().toISOString(),
      uid,
      profile: profile ? { ...profile, privateUpiId: upiId || undefined } : null,
      postedGigs,
      applications,
      savedSearches,
    };
  }

  const [profile, upiId, tasksSnap, appsSnap, alertsSnap] = await Promise.all([
    getUserProfile(uid),
    getPrivateUpiId(uid).catch(() => ''),
    getDocs(query(collection(db, 'tasks'), where('posterId', '==', uid))).catch(
      () => ({ docs: [] })
    ),
    getDocs(
      query(collection(db, 'applications'), where('workerId', '==', uid))
    ).catch(() => ({ docs: [] })),
    getDocs(
      query(collection(db, 'savedSearches'), where('userId', '==', uid))
    ).catch(() => ({ docs: [] })),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    uid,
    profile: profile ? { ...profile, privateUpiId: upiId || undefined } : null,
    postedGigs: tasksSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    applications: appsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    savedSearches: alertsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  };
}
