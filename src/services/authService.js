import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';
import { AGE_TIERS, ROLES } from '../utils/constants';
import {
  getAgeTierFromDob,
  validateDob,
  validateEmail,
  validateGuardianConsent,
  validatePassword,
} from '../utils/validators';
import {
  getDemoCurrentUid,
  loadDemoDb,
  saveDemoDb,
  setDemoCurrentUid,
  subscribeDemoAuth,
} from './demoStore';
import { ensureFirestoreUserProfile, markAccountVerified } from './userService';

function toAuthSnapshot(fbUser) {
  if (!fbUser) return null;
  return {
    uid: fbUser.uid,
    email: fbUser.email || '',
    displayName: fbUser.displayName || '',
    photoURL: fbUser.photoURL || '',
    emailVerified: Boolean(fbUser.emailVerified),
  };
}

export function subscribeAuth(callback) {
  if (!isFirebaseConfigured) {
    return subscribeDemoAuth((demoUser) => {
      callback(demoUser ? { ...demoUser, isDemo: true } : null);
    });
  }

  return onAuthStateChanged(auth, (fbUser) => {
    callback(toAuthSnapshot(fbUser));
  });
}

export async function signupUser({
  role = ROLES.MEMBER,
  name,
  email,
  password,
  dob,
  parentalConsent,
}) {
  const normalizedRole = ['member', 'poster', 'worker'].includes(role)
    ? role
    : ROLES.MEMBER;

  if (!name || name.trim().length < 2) {
    throw new Error('Enter your full name (at least 2 characters).');
  }
  const emailErr = validateEmail(email);
  if (emailErr) {
    throw new Error(emailErr);
  }
  const passErr = validatePassword(password);
  if (passErr) {
    throw new Error(passErr);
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
      const dupErr = new Error(
        'An account with this email already exists. Please log in instead.'
      );
      dupErr.accountExists = true;
      throw dupErr;
    }
    const uid = `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    store.users[uid] = {
      uid,
      role: normalizedRole,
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
      emailVerified: false,
      ratingAvg: 0,
      ratingCount: 0,
      blockedUids: [],
      createdAt: new Date().toISOString(),
    };
    store.credentials[cleanEmail] = { uid, password };
    saveDemoDb(store);
    setDemoCurrentUid(uid);
    return { uid, email: cleanEmail, emailVerified: false, isDemo: true };
  }

  let cred;
  try {
    cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  } catch (err) {
    if (err?.code === 'auth/email-already-in-use') {
      const dupErr = new Error(
        'An account with this email already exists. Please log in instead.'
      );
      dupErr.accountExists = true;
      throw dupErr;
    }
    throw err;
  }

  const { user } = cred;
  await updateProfile(user, { displayName: cleanName }).catch(() => {});

  await setDoc(doc(db, 'users', user.uid), {
    role: normalizedRole,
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
    emailVerified: false,
    ratingAvg: 0,
    ratingCount: 0,
    blockedUids: [],
    createdAt: serverTimestamp(),
  });

  await sendEmailVerification(user);
  return toAuthSnapshot(user);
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
    const u = store.users[record.uid];
    return {
      uid: record.uid,
      email: cleanEmail,
      displayName: u?.name || '',
      emailVerified: u?.emailVerified !== false,
      isDemo: true,
    };
  }

  let cred;
  try {
    cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  } catch (err) {
    if (err?.code === 'auth/user-not-found') {
      throw new Error('No account found with this email. Create an account first.');
    }
    if (
      err?.code === 'auth/wrong-password' ||
      err?.code === 'auth/invalid-credential'
    ) {
      throw new Error('Invalid email or password.');
    }
    if (err?.code === 'auth/too-many-requests') {
      throw new Error('Too many failed attempts. Please wait a moment and try again.');
    }
    throw err;
  }

  await ensureFirestoreUserProfile(cred.user);
  return toAuthSnapshot(cred.user);
}

export async function reloadCurrentUserVerification() {
  if (!isFirebaseConfigured) {
    const uid = getDemoCurrentUid();
    if (!uid) throw new Error('Please log in first.');
    const store = loadDemoDb();
    const u = store.users[uid];
    if (!u) throw new Error('User profile not found.');
    const verified = u.emailVerified !== false && Boolean(u.emailVerified);
    if (verified && !u.phoneVerified) {
      await markAccountVerified(uid, u.email);
    }
    return {
      verified,
      user: {
        uid,
        email: u.email,
        displayName: u.name,
        emailVerified: verified,
        isDemo: true,
      },
    };
  }

  if (!auth?.currentUser) {
    throw new Error('Please log in first.');
  }

  await auth.currentUser.reload();
  const isVerified = Boolean(auth.currentUser.emailVerified);
  if (!isVerified) {
    return {
      verified: false,
      user: toAuthSnapshot(auth.currentUser),
    };
  }

  // Force-refresh Firebase Auth ID token so request.auth.token.email_verified == true
  await auth.currentUser.getIdToken(true);

  // Only after the token is refreshed, read/write the Firestore profile document
  await markAccountVerified(
    auth.currentUser.uid,
    auth.currentUser.email,
    auth.currentUser
  );

  return {
    verified: true,
    user: toAuthSnapshot(auth.currentUser),
  };
}

export async function resendCurrentUserVerificationEmail() {
  if (!isFirebaseConfigured) {
    const uid = getDemoCurrentUid();
    if (!uid) throw new Error('Please log in first.');
    return { sent: true };
  }

  if (!auth?.currentUser) {
    throw new Error('Please log in first.');
  }

  try {
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      return { alreadyVerified: true };
    }
    await sendEmailVerification(auth.currentUser);
    return { sent: true };
  } catch (err) {
    if (err?.code === 'auth/too-many-requests') {
      throw new Error(
        'Too many verification emails requested. Please wait a minute before trying again.'
      );
    }
    throw err;
  }
}

export async function confirmDemoEmailVerification(uidOverride) {
  if (isFirebaseConfigured) {
    throw new Error(
      'Demo verification helper is disabled when live Firebase Auth is configured.'
    );
  }
  const uid = uidOverride || getDemoCurrentUid();
  if (!uid) throw new Error('Please log in first.');
  const store = loadDemoDb();
  if (!store.users[uid]) throw new Error('User not found.');
  store.users[uid] = {
    ...store.users[uid],
    emailVerified: true,
    phoneVerified: true,
  };
  saveDemoDb(store);
  return store.users[uid];
}

export async function sendPasswordReset(email) {
  const emailErr = validateEmail(email);
  if (emailErr) {
    throw new Error(emailErr);
  }
  const cleanEmail = email.trim().toLowerCase();

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    if (!store.credentials[cleanEmail]) {
      throw new Error('No account found with this email address.');
    }
    return { sent: true, email: cleanEmail, isDemo: true };
  }

  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { sent: true, email: cleanEmail };
  } catch (err) {
    if (err?.code === 'auth/user-not-found') {
      throw new Error('No account found with this email address.');
    }
    if (err?.code === 'auth/too-many-requests') {
      throw new Error(
        'Too many password reset requests. Please wait a minute and try again.'
      );
    }
    if (err?.code === 'auth/invalid-email') {
      throw new Error('Please enter a valid email address.');
    }
    throw err;
  }
}

export async function logoutUser() {
  setDemoCurrentUid(null);
  if (isFirebaseConfigured && auth?.currentUser) {
    await signOut(auth);
  }
}

export async function deleteAccountAndData(uid) {
  if (!uid) throw new Error('Log in to delete your account.');

  if (!isFirebaseConfigured) {
    const store = loadDemoDb();
    const user = store.users?.[uid];
    if (user?.email && store.credentials?.[user.email.toLowerCase()]) {
      delete store.credentials[user.email.toLowerCase()];
    }
    Object.entries(store.credentials || {}).forEach(([emailKey, cred]) => {
      if (cred?.uid === uid) {
        delete store.credentials[emailKey];
      }
    });
    if (store.users?.[uid]) {
      delete store.users[uid];
    }
    if (store.userPrivatePayouts?.[uid]) {
      delete store.userPrivatePayouts[uid];
    }
    Object.entries(store.savedSearches || {}).forEach(([alertId, alert]) => {
      if (alert?.userId === uid) {
        delete store.savedSearches[alertId];
      }
    });
    saveDemoDb(store);
    setDemoCurrentUid(null);
    return { deleted: true, isDemo: true };
  }

  const fbUser = auth?.currentUser;
  if (!fbUser || fbUser.uid !== uid) {
    throw new Error('Please log in again before deleting your account.');
  }

  const lastSignInMs = fbUser.metadata?.lastSignInTime
    ? Date.parse(fbUser.metadata.lastSignInTime)
    : 0;
  if (lastSignInMs && Date.now() - lastSignInMs > 4.5 * 60 * 1000) {
    throw new Error(
      'For your security, please log out, log back in, and then try deleting your account.'
    );
  }

  const userRef = doc(db, 'users', uid);
  const payoutRef = doc(db, 'users', uid, 'private', 'payout');
  const [userSnap, payoutSnap, alertsSnap] = await Promise.all([
    getDoc(userRef).catch(() => null),
    getDoc(payoutRef).catch(() => null),
    getDocs(query(collection(db, 'savedSearches'), where('userId', '==', uid))).catch(
      () => ({ docs: [] })
    ),
  ]);

  await Promise.all([
    ...alertsSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})),
    deleteDoc(payoutRef).catch(() => {}),
    deleteDoc(userRef).catch(() => {}),
  ]);

  try {
    await deleteUser(fbUser);
  } catch (err) {
    if (err?.code === 'auth/requires-recent-login') {
      if (userSnap?.exists()) {
        await setDoc(userRef, {
          ...userSnap.data(),
          ratingAvg: 0,
          ratingCount: 0,
          restricted: false,
          strikeCount: 0,
        }).catch(() => {});
      }
      if (payoutSnap?.exists()) {
        await setDoc(payoutRef, payoutSnap.data()).catch(() => {});
      }
      throw new Error(
        'For your security, please log out, log back in, and then try deleting your account.'
      );
    }
    throw err;
  }

  setDemoCurrentUid(null);
  return { deleted: true };
}
