import { CheckCircle2, Plus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../hooks/useTasks';
import { getReviewByTaskAndReviewer } from '../services/reviewService';
import {
  markTaskCompleted,
  markTaskPaidSimulated,
} from '../services/taskService';
import { TASK_STATUSES } from '../utils/constants';
import {
  formatDate,
  formatLocationLabel,
  formatModeLabel,
  formatPay,
  formatStatusLabel,
} from '../utils/format';
import { getTaskWorkMode, requiresLocationForWorkMode } from '../utils/validators';

const TABS = [
  { key: TASK_STATUSES.OPEN, label: 'Open' },
  { key: TASK_STATUSES.ASSIGNED, label: 'Assigned' },
  { key: TASK_STATUSES.COMPLETED, label: 'Completed' },
];

export function MyTasks() {
  const { user, profile } = useAuth();
  const { tasks, loading, error, refresh } = useTasks({
    mode: 'poster',
    profile,
  });

  const [activeTab, setActiveTab] = useState(TASK_STATUSES.OPEN);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [reviewedMap, setReviewedMap] = useState({});

  useEffect(() => {
    let active = true;
    async function checkReviews() {
      if (!user?.uid) return;
      const completed = tasks.filter((t) => t.status === TASK_STATUSES.COMPLETED);
      const next = {};
      await Promise.all(
        completed.map(async (t) => {
          const rev = await getReviewByTaskAndReviewer(t.id, user.uid);
          next[t.id] = Boolean(rev);
        })
      );
      if (active) setReviewedMap(next);
    }
    checkReviews();
    return () => {
      active = false;
    };
  }, [tasks, user]);

  async function handleComplete(taskId) {
    setBusyId(taskId);
    setActionError('');
    try {
      await markTaskCompleted(taskId, user.uid);
      await refresh();
      setActiveTab(TASK_STATUSES.COMPLETED);
    } catch (err) {
      setActionError(err.message || 'Could not mark completed.');
    } finally {
      setBusyId('');
    }
  }

  async function handleSimulatedPay(taskId) {
    setBusyId(taskId);
    setActionError('');
    try {
      await markTaskPaidSimulated(taskId, user.uid);
      await refresh();
    } catch (err) {
      setActionError(err.message || 'Could not update payment status.');
    } finally {
      setBusyId('');
    }
  }

  const counts = {
    open: tasks.filter((t) => t.status === TASK_STATUSES.OPEN).length,
    assigned: tasks.filter((t) => t.status === TASK_STATUSES.ASSIGNED).length,
    completed: tasks.filter((t) => t.status === TASK_STATUSES.COMPLETED).length,
  };

  const filtered = tasks.filter((t) => t.status === activeTab);

  return (
    <PageShell>
      <div className="stack-lg">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div className="stack-sm" style={{ gap: '4px' }}>
            <h1>My Posted Gigs</h1>
            <p className="text-muted">
              Track applicants, mark gigs completed, and leave reviews.
            </p>
          </div>
          <Link to="/tasks/new" className="niva-btn niva-btn--primary niva-btn--sm">
            <Plus size={20} strokeWidth={2} />
            <span>Post gig</span>
          </Link>
        </div>

        <div className="notice notice--info text-small">
          Payments are simulated in this MVP. Marking a gig paid updates the demo
          record only—no real money moves.
        </div>

        <div className="tabs" role="tablist" aria-label="Task status tabs">
          {TABS.map((tab) => (
            <Chip
              key={tab.key}
              role="tab"
              aria-selected={activeTab === tab.key}
              active={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label} ({counts[tab.key] || 0})
            </Chip>
          ))}
        </div>

        {error && <div className="notice notice--error">{error}</div>}
        {actionError && <div className="notice notice--error">{actionError}</div>}

        {loading ? (
          <p className="text-muted">Loading your tasks…</p>
        ) : filtered.length === 0 ? (
          <EmptyState
            title={`No ${activeTab} tasks`}
            message={
              activeTab === TASK_STATUSES.OPEN
                ? 'Post a short-term gig whenever you need a hand.'
                : `You have no ${activeTab} gigs right now.`
            }
            action={
              activeTab === TASK_STATUSES.OPEN ? (
                <Link to="/tasks/new" className="niva-btn niva-btn--primary">
                  Post a gig
                </Link>
              ) : null
            }
          />
        ) : (
          <div className="grid-cards">
            {filtered.map((task) => (
              <Card key={task.id} className="stack-md">
                <div className="row-between" style={{ alignItems: 'flex-start' }}>
                  <div className="row-wrap" style={{ gap: '6px' }}>
                    <Badge variant={task.status}>
                      {formatStatusLabel(task.status)}
                    </Badge>
                    <Badge
                      variant={
                        getTaskWorkMode(task) === 'online'
                          ? 'online'
                          : getTaskWorkMode(task) === 'either'
                          ? 'either'
                          : 'city'
                      }
                    >
                      {formatModeLabel(getTaskWorkMode(task))}
                    </Badge>
                    {task.status === TASK_STATUSES.COMPLETED && (
                      <Badge
                        variant={
                          task.paymentStatus === 'simulated_paid'
                            ? 'completed'
                            : 'pending'
                        }
                      >
                        {formatStatusLabel(task.paymentStatus)}
                      </Badge>
                    )}
                  </div>
                  <span className="task-card__pay">
                    {formatPay(task.pay, task.payType)}
                  </span>
                </div>

                <div className="stack-sm" style={{ gap: '4px' }}>
                  <Link to={`/tasks/${task.id}`} style={{ color: 'inherit' }}>
                    <h3 className="task-card__title">{task.title}</h3>
                  </Link>
                  {requiresLocationForWorkMode(getTaskWorkMode(task)) &&
                    formatLocationLabel(task.city, task.state) && (
                      <span className="text-small">
                        {formatLocationLabel(task.city, task.state)}
                      </span>
                    )}
                  <span className="text-muted">
                    {task.category} · {formatDate(task.date)}
                  </span>
                </div>

                <div className="row-wrap" style={{ marginTop: 'auto' }}>
                  <Link
                    to={`/my-tasks/${task.id}/applicants`}
                    className="niva-btn niva-btn--outline niva-btn--sm"
                  >
                    <Users size={18} strokeWidth={2} />
                    <span>
                      View applicants ({task.applicantCount || 0})
                    </span>
                  </Link>

                  {task.status === TASK_STATUSES.ASSIGNED && (
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busyId === task.id}
                      onClick={() => handleComplete(task.id)}
                    >
                      <CheckCircle2 size={18} strokeWidth={2} />
                      <span>Mark completed</span>
                    </Button>
                  )}

                  {task.status === TASK_STATUSES.COMPLETED &&
                    task.paymentStatus === 'unpaid' && (
                      <Button
                        variant="soft"
                        size="sm"
                        loading={busyId === task.id}
                        onClick={() => handleSimulatedPay(task.id)}
                      >
                        Mark paid (simulated)
                      </Button>
                    )}

                  {task.status === TASK_STATUSES.COMPLETED &&
                    task.acceptedWorkerId &&
                    (reviewedMap[task.id] ? (
                      <Badge variant="completed">Reviewed</Badge>
                    ) : (
                      <Link
                        to={`/review/${task.id}`}
                        className="niva-btn niva-btn--primary niva-btn--sm"
                      >
                        Leave review
                      </Link>
                    ))}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}
