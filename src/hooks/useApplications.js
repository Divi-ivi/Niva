import { useCallback, useEffect, useState } from 'react';
import {
  getApplicationsForTask,
  getApplicationsForWorker,
} from '../services/applicationService';

export function useApplications({ mode = 'worker', profile = null, taskId = null } = {}) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchApplications = useCallback(async () => {
    if (!profile) {
      setApplications([]);
      setLoading(false);
      return;
    }

    if (mode === 'task' && !taskId) {
      setApplications([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data =
        mode === 'task'
          ? await getApplicationsForTask(taskId, profile)
          : await getApplicationsForWorker(profile);
      setApplications(data);
    } catch (err) {
      setError(err.message || 'Could not load applications.');
    } finally {
      setLoading(false);
    }
  }, [mode, profile, taskId]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  return { applications, loading, error, refresh: fetchApplications };
}
