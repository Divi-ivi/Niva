import { useCallback, useEffect, useState } from 'react';
import { getOpenTasks, getPosterTasks } from '../services/taskService';

export function useTasks({ mode = 'browse', profile = null, filters = {} } = {}) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const {
    search = '',
    category = 'All',
    workMode = 'all',
    city = 'All',
    minPay = '',
    minorFriendlyOnly = false,
  } = filters;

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
              mode: workMode,
              city,
              minPay,
              minorFriendlyOnly,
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
    city,
    minPay,
    minorFriendlyOnly,
  ]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  return { tasks, loading, error, refresh: fetchTasks };
}
