import {
  SEED_APPLICATIONS,
  SEED_REVIEWS,
  SEED_TASKS,
  SEED_USERS,
} from '../utils/seedData';

const STORAGE_KEY = 'niva_demo_db_v1';
const AUTH_KEY = 'niva_demo_current_uid_v1';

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
    users,
    tasks,
    applications,
    reviews,
    reports: {},
    credentials,
  };
}

export function loadDemoDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = buildInitialDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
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
  localStorage.removeItem(AUTH_KEY);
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
  const user = uid && db.users[uid] ? { uid, email: db.users[uid].email } : null;
  cb(user);
  return () => listeners.delete(cb);
}

function notifyDemoAuth(uid) {
  const db = loadDemoDb();
  const user = uid && db.users[uid] ? { uid, email: db.users[uid].email } : null;
  listeners.forEach((cb) => cb(clone(user)));
}
