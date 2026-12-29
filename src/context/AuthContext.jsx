import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isFirebaseConfigured } from '../firebase';
import {
  logoutUser,
  reloadCurrentUserVerification,
  subscribeAuth,
} from '../services/authService';
import {
  isNotificationTypeEnabled,
  NOTIFICATION_TYPES,
  subscribeNotifications,
} from '../services/notificationService';
import {
  ensureFirestoreUserProfile,
  getCachedSavedGigIds,
  getCachedSavedWorkers,
  getNotificationPrefs,
  getUserProfile,
  setCachedSavedGigIds,
  setCachedSavedWorkers,
  toggleSavedGig,
  toggleSavedWorker,
} from '../services/userService';
import { ROLES } from '../utils/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [savedGigIds, setSavedGigIds] = useState([]);
  const [savedWorkers, setSavedWorkers] = useState([]);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!user?.uid) {
      setSavedGigIds([]);
      setSavedWorkers([]);
      return;
    }
    const merged = getCachedSavedGigIds(user.uid, profile?.savedGigs);
    setSavedGigIds(merged);
    setCachedSavedGigIds(user.uid, merged);

    const workers = getCachedSavedWorkers(user.uid, profile?.savedWorkers);
    setSavedWorkers(workers);
    setCachedSavedWorkers(user.uid, workers);
  }, [user?.uid, profile?.savedGigs, profile?.savedWorkers]);

  useEffect(() => {
    if (!user?.uid || !user?.emailVerified) {
      setNotifications([]);
      return () => {};
    }
    const unsub = subscribeNotifications(
      user.uid,
      (list) => setNotifications(list),
      () => {}
    );
    return () => unsub();
  }, [user?.uid, user?.emailVerified]);

  const loadProfile = useCallback(async (uid) => {
    if (!uid) {
      setProfile(null);
      return null;
    }
    setProfileLoading(true);
    try {
      const docData = await getUserProfile(uid);
      setProfile(docData);
      return docData;
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuth(async (authUser) => {
      if (!active) return;
      setUser(authUser);
      if (authUser?.uid) {
        setProfileLoading(true);
        try {
          const docData = authUser.isDemo
            ? await getUserProfile(authUser.uid)
            : authUser.emailVerified
            ? (await ensureFirestoreUserProfile(authUser)) ||
              (await getUserProfile(authUser.uid))
            : await getUserProfile(authUser.uid).catch(() => null);
          if (active) setProfile(docData);
        } catch {
          if (active) setProfile(null);
        } finally {
          if (active) setProfileLoading(false);
        }
      } else {
        setProfile(null);
        setProfileLoading(false);
      }
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const refreshProfile = useCallback(
    async (uidOverride) => {
      const targetUid = uidOverride || user?.uid;
      if (!targetUid) return null;
      return loadProfile(targetUid);
    },
    [user, loadProfile]
  );

  const reloadVerification = useCallback(async () => {
    const result = await reloadCurrentUserVerification();
    if (result?.user) {
      setUser(result.user);
      await loadProfile(result.user.uid);
    }
    return result;
  }, [loadProfile]);

  const toggleSaveGig = useCallback(
    async (taskId) => {
      if (!user?.uid || !taskId) return null;
      const previous = savedGigIds;
      const alreadySaved = previous.includes(taskId);
      const optimistic = alreadySaved
        ? previous.filter((id) => id !== taskId)
        : [...previous, taskId];
      setSavedGigIds(optimistic);
      try {
        const res = await toggleSavedGig(user.uid, taskId, previous);
        setSavedGigIds(res.savedIds);
        return res;
      } catch (err) {
        setSavedGigIds(previous);
        setCachedSavedGigIds(user.uid, previous);
        throw err;
      }
    },
    [user?.uid, savedGigIds]
  );

  const toggleSaveWorker = useCallback(
    async (workerInfo) => {
      if (!user?.uid || !workerInfo?.uid) return null;
      const previous = savedWorkers;
      const exists = previous.some((w) => w.uid === workerInfo.uid);
      const optimistic = exists
        ? previous.filter((w) => w.uid !== workerInfo.uid)
        : [
            {
              uid: workerInfo.uid,
              name: workerInfo.name || 'Helper',
              photoURL: workerInfo.photoURL || '',
              savedAt: new Date().toISOString(),
            },
            ...previous,
          ];
      setSavedWorkers(optimistic);
      try {
        const res = await toggleSavedWorker(user.uid, workerInfo, previous);
        setSavedWorkers(res.savedWorkers);
        return res;
      } catch (err) {
        setSavedWorkers(previous);
        setCachedSavedWorkers(user.uid, previous);
        throw err;
      }
    },
    [user?.uid, savedWorkers]
  );

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setProfile(null);
    setSavedGigIds([]);
    setSavedWorkers([]);
    setNotifications([]);
  }, []);

  const activeNotificationPrefs = getNotificationPrefs(profile);
  const visibleNotifications = notifications.filter((n) =>
    isNotificationTypeEnabled(n.type, activeNotificationPrefs)
  );

  const unreadMessageNotifs = visibleNotifications.filter(
    (n) =>
      !n.read &&
      n.type === NOTIFICATION_TYPES.NEW_MESSAGE &&
      n.applicationId &&
      n.fromUserId !== user?.uid
  );

  const unreadChatCountByApp = unreadMessageNotifs.reduce((acc, n) => {
    acc[n.applicationId] = (acc[n.applicationId] || 0) + 1;
    return acc;
  }, {});

  const unreadChatAppIds = Object.keys(unreadChatCountByApp);
  const unreadWorkerChatCount = unreadMessageNotifs.filter((n) =>
    Boolean(user?.uid && n.applicationId.endsWith(`_${user.uid}`))
  ).length;
  const unreadPosterChatCount = unreadMessageNotifs.length - unreadWorkerChatCount;

  const value = {
    user,
    profile,
    role: profile?.role || (user ? ROLES.MEMBER : null),
    savedGigIds,
    savedWorkers,
    notifications: visibleNotifications,
    unreadChatAppIds,
    unreadChatCountByApp,
    unreadWorkerChatCount,
    unreadPosterChatCount,
    totalUnreadChatCount: unreadMessageNotifs.length,
    loading,
    profileLoading,
    isDemoMode: !isFirebaseConfigured,
    refreshProfile,
    reloadVerification,
    toggleSaveGig,
    toggleSaveWorker,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
