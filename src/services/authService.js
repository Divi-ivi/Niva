import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { AGE_TIERS } from '../utils/constants';
import {
  getAgeTierFromDob,
  validateDob,
  validateGuardianConsent,
} from '../utils/validators';
import {
  loadDemoDb,
  saveDemoDb,
  setDemoCurrentUid,
  subscribeDemoAuth,
} from './demoStore';

export function subscribeAuth(callback) {
  if (!isFirebaseConfigured) {
    return subscribeDemoAuth(callback);
  }
  return onAuthStateChanged(auth, callback);
}

export async function signupUser({
  role,
  name,
  email,
  password,
  dob,
  parentalConsent,
}) {
  if (!['poster', 'worker'].includes(role)) {
    throw new Error('Please choose whether you want to hire or work.');
  }

  const dobError = validateDob(dob);
  if (dobError) {
    throw new Error(dobError);
  }

  const ageTier = getAgeTierFromDob(dob);
  const isMinor = ageTier !== AGE_TIERS.ADULT;
  if (isMinor) {
    const check = validateGuardianConsent(parentalConsent || {});
    if (!check.valid) {
      throw new Error('Under-18 signups require full guardian consent and contact info.');
    }
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const consentPayload = isMinor
    ? {
        given: true,
        guardianName: parentalConsent.guardianName.trim(),
        guardianPhone: parentalConsent.guardianPhone.trim(),
        at: isFirebaseConfigured ? serverTimestamp() : new Date().toISOString(),
      }
    : null;

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    if (store.credentials[cleanEmail]) {
      throw new Error('An account with this email already exists.');
    }
    const uid = `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newProfile = {
      uid,
      role,
      name: cleanName,
      email: cleanEmail,
      photoURL: '',
      city: '',
      bio: '',
      skills: [],
      workMode: 'both',
      dob,
      ageTier,
      isMinor,
      parentalConsent: consentPayload,
      phone: '',
      phoneVerified: false,
      ratingAvg: 0,
      ratingCount: 0,
      blockedUids: [],
      createdAt: new Date().toISOString(),
    };
    store.users[uid] = newProfile;
    store.credentials[cleanEmail] = { uid, password };
    saveDemoDb(store);
    setDemoCurrentUid(uid);
    return { uid, email: cleanEmail };
  }

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const { user } = cred;

  await setDoc(doc(db, 'users', user.uid), {
    role,
    name: cleanName,
    email: cleanEmail,
    photoURL: '',
    city: '',
    bio: '',
    skills: [],
    workMode: 'both',
    dob,
    ageTier,
    isMinor,
    parentalConsent: consentPayload,
    phone: '',
    phoneVerified: false,
    ratingAvg: 0,
    ratingCount: 0,
    blockedUids: [],
    createdAt: serverTimestamp(),
  });

  return user;
}

export async function loginUser({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    const record = store.credentials[cleanEmail];
    if (!record || record.password !== password) {
      throw new Error('Invalid email or password.');
    }
    setDemoCurrentUid(record.uid);
    return { uid: record.uid, email: cleanEmail };
  }

  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return cred.user;
}

export async function logoutUser() {
  if (!isFirebaseConfigured) {
    setDemoCurrentUid(null);
    return;
  }
  await signOut(auth);
}
