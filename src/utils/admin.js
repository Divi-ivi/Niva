export function getAdminUid() {
  return String(import.meta.env.VITE_ADMIN_UID || '').trim();
}

export function isAdminUser(userOrUid) {
  const adminUid = getAdminUid();
  if (!adminUid) return false;
  const uid =
    typeof userOrUid === 'string' ? userOrUid : userOrUid?.uid || '';
  return Boolean(uid && uid === adminUid);
}
