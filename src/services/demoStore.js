import {
  SEED_APPLICATIONS,
  SEED_REVIEWS,
  SEED_TASKS,
  SEED_USERS,
} from '../utils/seedData';

const STORAGE_KEY = 'niva_demo_db_v2';
const LEGACY_STORAGE_KEY = 'niva_demo_db_v1';
const AUTH_KEY = 'niva_demo_current_uid_v1';
const SEED_VERSION = 2;

const listeners = new Set();

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function buildInitialDb() {
  const users = {};
  SEED_USERS.forEach((u) => {
    users[u.uid] = { ...u };
  });

  const tasks = {};
  SEED_TASKS.forEach((t) => {
    tasks[t.id] = { ...t };
  });

  const applications = {};
  SEED_APPLICATIONS.forEach((a) => {
    applications[a.id] = { ...a };
  });

  const reviews = {};
  SEED_REVIEWS.forEach((r) => {
    reviews[r.id] = { ...r };
  });

  const credentials = {};
  SEED_USERS.forEach((u) => {
    credentials[u.email.toLowerCase()] = { uid: u.uid, password: 'demo123' };
  });

  return {
    seedVersion: SEED_VERSION,
    users,
    tasks,
    applications,
    reviews,
    reports: {},
    credentials,
  };
}

function mergeSeedIntoDb(existingDb) {
  const db = {
    seedVersion: SEED_VERSION,
    users: { ...(existingDb.users || {}) },
    tasks: { ...(existingDb.tasks || {}) },
    applications: { ...(existingDb.applications || {}) },
    reviews: { ...(existingDb.reviews || {}) },
    reports: { ...(existingDb.reports || {}) },
    credentials: { ...(existingDb.credentials || {}) },
  };

  SEED_USERS.forEach((u) => {
    db.users[u.uid] = {
      ...u,
      ...(db.users[u.uid] || {}),
      // Ensure updated seed fields (ageTier, phoneVerified mix) take effect on seed users
      ageTier: u.ageTier,
      phoneVerified:
        db.users[u.uid]?.phoneVerified !== undefined
          ? db.users[u.uid].phoneVerified
          : u.phoneVerified,
    };
    db.credentials[u.email.toLowerCase()] = { uid: u.uid, password: 'demo123' };
  });

  // Backfill any seed tasks not yet present, and ensure existing seed tasks carry riskLevel
  SEED_TASKS.forEach((t) => {
    if (!db.tasks[t.id]) {
      db.tasks[t.id] = { ...t };
    } else if (!db.tasks[t.id].riskLevel) {
      db.tasks[t.id] = {
        ...db.tasks[t.id],
        riskLevel: t.riskLevel,
        minorFriendly: t.minorFriendly,
        attachments: db.tasks[t.id].attachments || t.attachments || [],
      };
    }
  });

  SEED_APPLICATIONS.forEach((a) => {
    if (!db.applications[a.id]) {
      db.applications[a.id] = { ...a };
    }
  });

  SEED_REVIEWS.forEach((r) => {
    if (!db.reviews[r.id]) {
      db.reviews[r.id] = { ...r };
    }
  });

  return db;
}

export function loadDemoDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const migrated = mergeSeedIntoDb(JSON.parse(legacyRaw));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
      const initial = buildInitialDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    if (parsed.seedVersion !== SEED_VERSION) {
      const upgraded = mergeSeedIntoDb(parsed);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(upgraded));
      return upgraded;
    }
    return parsed;
  } catch {
    return buildInitialDb();
  }
}

export function saveDemoDb(db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function resetDemoDb() {
  const fresh = buildInitialDb();
  saveDemoDb(fresh);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
  localStorage.removeItem(AUTH_KEY);
  try {
    sessionStorage.removeItem('niva_browse_filters_v1');
  } catch {
    // ignore storage errors in non-browser envs
  }
  notifyDemoAuth(null);
  return fresh;
}

export function getDemoCurrentUid() {
  try {
    return localStorage.getItem(AUTH_KEY) || null;
  } catch {
    return null;
  }
}

export function setDemoCurrentUid(uid) {
  try {
    if (uid) {
      localStorage.setItem(AUTH_KEY, uid);
    } else {
      localStorage.removeItem(AUTH_KEY);
    }
  } catch {
    // ignore
  }
  notifyDemoAuth(uid);
}

export function subscribeDemoAuth(cb) {
  listeners.add(cb);
  const uid = getDemoCurrentUid();
  const db = loadDemoDb();
  const u = uid ? db.users[uid] : null;
  const user = u
    ? {
        uid,
        email: u.email,
        displayName: u.name,
        emailVerified: u.emailVerified !== false,
      }
    : null;
  cb(user);
  return () => listeners.delete(cb);
}

function notifyDemoAuth(uid) {
  const db = loadDemoDb();
  const u = uid ? db.users[uid] : null;
  const user = u
    ? {
        uid,
        email: u.email,
        displayName: u.name,
        emailVerified: u.emailVerified !== false,
      }
    : null;
  listeners.forEach((cb) => cb(clone(user)));
}
