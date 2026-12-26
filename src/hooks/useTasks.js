import { useCallback, useEffect, useState } from 'react';
import { getOpenTasks, getPosterTasks } from '../services/taskService';

export function useTasks({ mode = 'browse', profile = null, filters = {}, savedGigIds = [] } = {}) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const {
    search = '',
    category = 'All',
    workMode = 'all',
    onlineOnly = false,
    savedOnly = false,
    urgentToday = false,
    priceBand = 'all',
    noExperienceOnly = false,
    state = 'All',
    city = 'All',
    minPay = '',
    minorFriendlyOnly = false,
    sortBy = 'newest',
  } = filters;

  const savedKey = savedOnly ? savedGigIds.join(',') : '';

  const fetchTasks = useCallback(async () => {
    if (!profile) {
      setTasks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data =
        mode === 'poster'
          ? await getPosterTasks(profile.uid)
          : await getOpenTasks(profile, {
              search,
              category,
              workMode: onlineOnly ? 'online' : workMode,
              onlineOnly,
              savedOnly,
              savedGigIds,
              urgentToday,
              priceBand,
              noExperienceOnly,
              state,
              city,
              minPay,
              minorFriendlyOnly,
              sortBy,
            });
      setTasks(data);
    } catch (err) {
      setError(err.message || 'Could not load gigs.');
    } finally {
      setLoading(false);
    }
  }, [
    mode,
    profile,
    search,
    category,
    workMode,
    onlineOnly,
    savedOnly,
    savedKey,
    urgentToday,
    priceBand,
    noExperienceOnly,
    state,
    city,
    minPay,
    minorFriendlyOnly,
    sortBy,
  ]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  return { tasks, loading, error, refresh: fetchTasks };
}
