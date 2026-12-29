import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { loadDemoDb, saveDemoDb } from './demoStore';

export function hasActiveAlertFilters(filters = {}) {
  if (!filters || typeof filters !== 'object') return false;
  return Boolean(
    (Array.isArray(filters.selectedCategories) &&
      filters.selectedCategories.length > 0) ||
      filters.onlineOnly ||
      (filters.workMode && filters.workMode !== 'all') ||
      (filters.state && filters.state !== 'All') ||
      (filters.city && filters.city !== 'All') ||
      Number(filters.minPay) > 0 ||
      (Array.isArray(filters.selectedDates) && filters.selectedDates.length > 0) ||
      filters.weekendOnly ||
      filters.urgency ||
      filters.experienceFilter ||
      filters.pickupDeliveryOnly
  );
}

function normalizeAlertFilters(filters = {}) {
  return {
    selectedCategories: Array.isArray(filters.selectedCategories)
      ? filters.selectedCategories
      : [],
    selectedDates: Array.isArray(filters.selectedDates)
      ? filters.selectedDates
      : [],
    weekendOnly: Boolean(filters.weekendOnly),
    workMode: filters.onlineOnly ? 'online' : filters.workMode || 'all',
    onlineOnly: Boolean(filters.onlineOnly || filters.workMode === 'online'),
    state: filters.state || 'All',
    city: filters.city || 'All',
    minPay: Number(filters.minPay) > 0 ? Number(filters.minPay) : null,
    urgency: filters.urgency || '',
    experienceFilter: filters.experienceFilter || '',
    pickupDeliveryOnly: Boolean(filters.pickupDeliveryOnly),
  };
}

export async function saveGigAlert({ userId, filters }) {
  if (!userId) {
    throw new Error('Please log in to save gig alerts.');
  }

  const normalizedFilters = normalizeAlertFilters(filters);
  if (!hasActiveAlertFilters(normalizedFilters)) {
    throw new Error('Select at least one filter before saving an alert.');
  }

  const payload = {
    userId,
    filters: normalizedFilters,
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    store.savedSearches = store.savedSearches || {};
    const id = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    store.savedSearches[id] = record;
    saveDemoDb(store);
    return record;
  }

  const ref = await addDoc(collection(db, 'savedSearches'), {
    ...payload,
    createdAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    ...payload,
    createdAt: new Date().toISOString(),
  };
}

export async function getUserGigAlerts(userId) {
  if (!userId) return [];

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    return Object.values(store.savedSearches || {}).filter(
      (a) => a.userId === userId
    );
  }

  const snap = await getDocs(
    query(collection(db, 'savedSearches'), where('userId', '==', userId))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function deleteGigAlert(alertId) {
  if (!alertId) return;

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    if (store.savedSearches?.[alertId]) {
      delete store.savedSearches[alertId];
      saveDemoDb(store);
    }
    return;
  }

  await deleteDoc(doc(db, 'savedSearches', alertId));
}
