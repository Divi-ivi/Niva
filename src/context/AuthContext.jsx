import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isFirebaseConfigured } from '../firebase';
import {
  logoutUser,
  reloadCurrentUserVerification,
  subscribeAuth,
} from '../services/authService';
import {
  ensureFirestoreUserProfile,
  getUserProfile,
} from '../services/userService';
import { ROLES } from '../utils/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);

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

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setProfile(null);
  }, []);

  const value = {
    user,
    profile,
    role: profile?.role || (user ? ROLES.MEMBER : null),
    loading,
    profileLoading,
    isDemoMode: !isFirebaseConfigured,
    refreshProfile,
    reloadVerification,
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
