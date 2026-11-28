import { useCallback, useEffect, useState } from 'react';
import { getReviewsForUser } from '../services/reviewService';
import { getUserProfile } from '../services/userService';

export function useProfile(userId) {
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
      const [userDoc, reviewDocs] = await Promise.all([
        getUserProfile(userId),
        getReviewsForUser(userId),
      ]);
      setProfile(userDoc);
      setReviews(reviewDocs);
    } catch (err) {
      setError(err.message || 'Could not load profile.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return { profile, reviews, loading, error, refresh: fetchProfile };
}
