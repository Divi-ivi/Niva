import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, isFirebaseConfigured, storage } from '../firebase';
import { MAX_BIO_LENGTH } from '../utils/constants';
import { validateOtp, validatePhone } from '../utils/validators';
import { loadDemoDb, saveDemoDb } from './demoStore';

export async function getUserProfile(uid) {
  if (!uid) return null;

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    const found = store.users[uid];
    return found ? { ...found, uid } : null;
  }

  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return { uid: snap.id, ...snap.data() };
}

export async function getUsersMap(uids = []) {
  const unique = [...new Set(uids.filter(Boolean))];
  const map = {};
  if (unique.length === 0) return map;

  if (!isFirebaseConfigured) {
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

  if (!isFirebaseConfigured) {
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

  if (!isFirebaseConfigured) {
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

export async function verifyPhoneDemo(uid, phone, otp) {
  const phoneErr = validatePhone(phone);
  if (phoneErr) throw new Error(phoneErr);

  const otpErr = validateOtp(otp);
  if (otpErr) throw new Error(otpErr);

  const cleanPhone = phone.trim();

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    if (!store.users[uid]) throw new Error('User not found.');
    store.users[uid] = {
      ...store.users[uid],
      phone: cleanPhone,
      phoneVerified: true,
    };
    saveDemoDb(store);
    return { ...store.users[uid], uid };
  }

  await updateDoc(doc(db, 'users', uid), {
    phone: cleanPhone,
    phoneVerified: true,
  });
  return getUserProfile(uid);
}
