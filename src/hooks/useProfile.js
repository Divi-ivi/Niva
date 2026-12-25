import { useCallback, useEffect, useRef, useState } from 'react';
import { getReviewsForUser } from '../services/reviewService';
import {
  ensureFirestoreUserProfile,
  getUserProfile,
} from '../services/userService';

export function useProfile(
  userId,
  { ensureForAuthUser = null, onProfileEnsured = null } = {}
) {
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const ensureAuthRef = useRef(ensureForAuthUser);
  const onEnsuredRef = useRef(onProfileEnsured);
  ensureAuthRef.current = ensureForAuthUser;
  onEnsuredRef.current = onProfileEnsured;

  const ensureUid = ensureForAuthUser?.uid || null;
  const ensureVerified = Boolean(ensureForAuthUser?.emailVerified);

  const fetchProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setReviews([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      let userDoc = await getUserProfile(userId);
      if (!userDoc && ensureUid === userId && ensureVerified && ensureAuthRef.current) {
        userDoc = await ensureFirestoreUserProfile(ensureAuthRef.current);
        if (userDoc && onEnsuredRef.current) {
          onEnsuredRef.current(userDoc);
        }
      }

      let reviewDocs = [];
      try {
        reviewDocs = await getReviewsForUser(userId);
      } catch (reviewErr) {
        console.error('[Profile] Failed to load reviews:', reviewErr);
      }

      setProfile(userDoc);
      setReviews(reviewDocs);
    } catch (err) {
      console.error('[Profile] Failed to load profile:', err);
      setError(err?.message || 'Could not load profile.');
    } finally {
      setLoading(false);
    }
  }, [userId, ensureUid, ensureVerified]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, reviews, loading, error, refresh: fetchProfile };
}
