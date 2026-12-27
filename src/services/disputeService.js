import {
  addDoc,
  collection,
  getDocs,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, shouldUseFirestore } from '../firebase';
import { toJsDate } from '../utils/format';
import { uploadCompressedImage } from './attachmentService';
import { loadDemoDb, saveDemoDb } from './demoStore';
import { recordStrikeAndCheckAutoRestrict } from './safetyService';

export async function createDispute({
  applicationId,
  gigId,
  reportedByUid,
  reportedAgainstUid,
  role, // 'worker' | 'poster'
  reason,
  note = '',
  screenshotFile = null,
  compressedScreenshotDataUrl = '',
}) {
  if (!applicationId || !gigId || !reportedByUid || !reportedAgainstUid) {
    throw new Error('Missing gig or participant details for dispute.');
  }
  if (!['worker', 'poster'].includes(role)) {
    throw new Error('Invalid reporter role.');
  }
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    throw new Error('Please choose a reason for reporting this issue.');
  }
  const cleanNote = String(note || '').trim().slice(0, 600);

  let screenshotUrl = '';
  if (screenshotFile || compressedScreenshotDataUrl) {
    screenshotUrl = await uploadCompressedImage({
      folder: 'dispute-screenshots',
      scopeId: applicationId,
      uid: reportedByUid,
      file: screenshotFile,
      compressedDataUrl: compressedScreenshotDataUrl,
    });
  }

  const payload = {
    applicationId,
    gigId,
    reportedByUid,
    reportedAgainstUid,
    role,
    reason: cleanReason,
    note: cleanNote,
    ...(screenshotUrl ? { screenshotUrl } : {}),
    status: 'open',
  };

  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    const app = store.applications?.[applicationId];
    if (!app || !['accepted', 'completed'].includes(app.status)) {
      throw new Error('Issues can only be reported on accepted or completed gigs.');
    }
    store.disputes = store.disputes || {};
    const id = `dispute_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record = {
      id,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    store.disputes[id] = record;
    saveDemoDb(store);
    await recordStrikeAndCheckAutoRestrict(reportedAgainstUid);
    return record;
  }

  const ref = await addDoc(collection(db, 'disputes'), {
    ...payload,
    createdAt: serverTimestamp(),
  });
  await recordStrikeAndCheckAutoRestrict(reportedAgainstUid);
  return {
    id: ref.id,
    ...payload,
    createdAt: new Date().toISOString(),
  };
}

export async function getDisputesForUser(uid) {
  if (!uid) return [];

  let items = [];
  if (!shouldUseFirestore()) {
    const store = loadDemoDb();
    items = Object.values(store.disputes || {}).filter(
      (d) => d.reportedByUid === uid || d.reportedAgainstUid === uid
    );
  } else {
    const byMap = new Map();
    const [reportedSnap, againstSnap] = await Promise.all([
      getDocs(query(collection(db, 'disputes'), where('reportedByUid', '==', uid))),
      getDocs(
        query(collection(db, 'disputes'), where('reportedAgainstUid', '==', uid))
      ),
    ]);
    reportedSnap.docs.forEach((d) => byMap.set(d.id, { id: d.id, ...d.data() }));
    againstSnap.docs.forEach((d) => byMap.set(d.id, { id: d.id, ...d.data() }));
    items = [...byMap.values()];
  }

  return items.sort(
    (a, b) =>
      (toJsDate(b.createdAt)?.getTime() || 0) -
      (toJsDate(a.createdAt)?.getTime() || 0)
  );
}

export function buildDisputesByApplicationMap(disputes = []) {
  const map = {};
  for (const d of disputes) {
    if (!d?.applicationId) continue;
    if (!map[d.applicationId]) {
      map[d.applicationId] = d;
    }
  }
  return map;
}
