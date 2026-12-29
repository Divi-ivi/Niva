import {
  Bookmark,
  CheckCircle2,
  Copy,
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  Star,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { ReviewModal } from '../components/people/ReviewModal';
import { DirectUpiPaymentBox } from '../components/task/DirectUpiPaymentBox';
import { GigProgressTracker } from '../components/task/GigProgressTracker';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useTasks } from '../hooks/useTasks';
import { markApplicationPaidByPoster } from '../services/applicationService';
import { getReviewByTaskAndReviewer } from '../services/reviewService';
import {
  markTaskCompleted,
  toggleTaskPauseStatus,
} from '../services/taskService';
import { getUserProfile } from '../services/userService';
import { TASK_STATUSES } from '../utils/constants';
import {
  formatDate,
  formatLocationLabel,
  formatModeLabel,
  formatPay,
  formatStatusLabel,
} from '../utils/format';
import {
  getDueDateStatus,
  getTaskWorkMode,
  isTaskExpired,
  requiresLocationForWorkMode,
} from '../utils/validators';

const PAUSED_OR_CLOSED_GROUP = 'paused_closed';

const TABS = [
  { key: TASK_STATUSES.OPEN, label: 'Open' },
  { key: TASK_STATUSES.ASSIGNED, label: 'Assigned' },
  { key: PAUSED_OR_CLOSED_GROUP, label: 'Closed' },
  { key: TASK_STATUSES.COMPLETED, label: 'Completed' },
];

export function MyTasks() {
  const { user, profile, savedWorkers, toggleSaveWorker } = useAuth();
  const { tasks, loading, error, refresh } = useTasks({
    mode: 'poster',
    profile,
  });

  const [activeTab, setActiveTab] = useState(TASK_STATUSES.OPEN);
  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');
  const [reviewedMap, setReviewedMap] = useState({});
  const [reviewTarget, setReviewTarget] = useState(null);
  const [revieweeProfile, setRevieweeProfile] = useState(null);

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
    setStatusFeedback('');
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

  async function handleTogglePause(task) {
    setBusyId(task.id);
    setActionError('');
    setStatusFeedback('');
    try {
      const updated = await toggleTaskPauseStatus(task.id, user.uid);
      await refresh();
      if (updated.status === TASK_STATUSES.OPEN) {
        setStatusFeedback('Gig reopened and visible on Browse Gigs.');
      } else {
        setStatusFeedback('Gig paused and hidden from public Browse Gigs.');
      }
    } catch (err) {
      setActionError(err.message || 'Could not update gig status.');
    } finally {
      setBusyId('');
    }
  }

  async function handleMarkPaid(task) {
    if (!task?.acceptedApplication?.id) return;
    setBusyId(task.id);
    setActionError('');
    setStatusFeedback('');
    try {
      await markApplicationPaidByPoster({
        applicationId: task.acceptedApplication.id,
        posterUid: user.uid,
      });
      await refresh();
      setStatusFeedback('Marked as paid. Waiting for helper confirmation.');
    } catch (err) {
      setActionError(err.message || 'Could not update payment status.');
    } finally {
      setBusyId('');
    }
  }

  async function openReviewModal(task) {
    setReviewTarget(task);
    setRevieweeProfile(null);
    if (task?.acceptedWorkerId) {
      const worker = await getUserProfile(task.acceptedWorkerId).catch(() => null);
      setRevieweeProfile(worker);
    }
  }

  const isPausedOrClosed = (status) =>
    status === TASK_STATUSES.PAUSED ||
    status === TASK_STATUSES.CLOSED ||
    status === TASK_STATUSES.HIDDEN;

  const counts = {
    [TASK_STATUSES.OPEN]: tasks.filter((t) => t.status === TASK_STATUSES.OPEN).length,
    [TASK_STATUSES.ASSIGNED]: tasks.filter((t) => t.status === TASK_STATUSES.ASSIGNED)
      .length,
    [PAUSED_OR_CLOSED_GROUP]: tasks.filter((t) => isPausedOrClosed(t.status)).length,
    [TASK_STATUSES.COMPLETED]: tasks.filter((t) => t.status === TASK_STATUSES.COMPLETED)
      .length,
  };

  const filtered = tasks.filter((t) =>
    activeTab === PAUSED_OR_CLOSED_GROUP
      ? isPausedOrClosed(t.status)
      : t.status === activeTab
  );

  return (
    <PageShell>
      <div className="stack-lg">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <h1>My Posted Gigs</h1>
          <Link to="/tasks/new" className="niva-btn niva-btn--primary niva-btn--sm">
            <Plus size={20} strokeWidth={2} />
            <span>Post gig</span>
          </Link>
        </div>

        <div className="tabs" role="tablist" aria-label="Gig status tabs">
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
        {statusFeedback && (
          <div className="notice notice--success" role="status">
            {statusFeedback}
          </div>
        )}

        {loading ? (
          <p className="text-muted">Loading your gigs…</p>
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No posted gigs yet"
            action={
              <Link to="/tasks/new" className="niva-btn niva-btn--primary">
                Post your first gig
              </Link>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              activeTab === PAUSED_OR_CLOSED_GROUP
                ? 'No closed gigs'
                : `No ${activeTab} gigs`
            }
            action={
              activeTab === TASK_STATUSES.OPEN ? (
                <Link to="/tasks/new" className="niva-btn niva-btn--primary">
                  Post gig
                </Link>
              ) : null
            }
          />
        ) : (
          <div className="grid-cards">
            {filtered.map((task) => {
              const workMode = getTaskWorkMode(task);
              const pausedOrClosed = isPausedOrClosed(task.status);
              const pendingCount = Number(task.pendingApplicantCount || 0);
              const expired =
                task.status === TASK_STATUSES.OPEN && isTaskExpired(task);
              const dueNudge =
                task.status === TASK_STATUSES.ASSIGNED && task.dueDate
                  ? getDueDateStatus(task.dueDate)
                  : null;
              const acceptedWorkerId = task.acceptedWorkerId || '';
              const acceptedWorkerName =
                task.acceptedApplication?.workerName || 'Helper';
              const isWorkerSaved = Boolean(
                acceptedWorkerId &&
                  savedWorkers.some((w) => w.uid === acceptedWorkerId)
              );

              return (
                <Card key={task.id} className="stack-md">
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="row-wrap" style={{ gap: '6px' }}>
                      <Badge variant={task.status}>
                        {formatStatusLabel(task.status)}
                      </Badge>
                      {expired && <Badge variant="expired">Expired</Badge>}
                      {dueNudge && (
                        <Badge variant={dueNudge.badgeVariant}>
                          {dueNudge.label}
                        </Badge>
                      )}
                      <Badge
                        variant={
                          workMode === 'online'
                            ? 'online'
                            : workMode === 'either'
                            ? 'either'
                            : 'city'
                        }
                      >
                        {formatModeLabel(workMode)}
                      </Badge>
                      {pendingCount > 0 && (
                        <Badge variant="pending-sage">
                          {pendingCount}{' '}
                          {pendingCount === 1 ? 'new applicant' : 'new applicants'}
                        </Badge>
                      )}
                      {task.acceptedApplication?.hasDispute && (
                        <Badge variant="dispute">Issue reported — under review</Badge>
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
                    {requiresLocationForWorkMode(workMode) &&
                      formatLocationLabel(task.city, task.state) && (
                        <span className="text-small">
                          {formatLocationLabel(task.city, task.state)}
                        </span>
                      )}
                    <span className="text-muted">
                      {task.category} · {formatDate(task.date)}
                    </span>
                  </div>

                  {(task.applicantCount > 0 ||
                    task.status === TASK_STATUSES.ASSIGNED ||
                    task.status === TASK_STATUSES.COMPLETED) && (
                    <GigProgressTracker
                      status={
                        task.status === TASK_STATUSES.COMPLETED
                          ? 'completed'
                          : task.status === TASK_STATUSES.ASSIGNED
                          ? 'accepted'
                          : 'applied'
                      }
                      appliedAt={task.createdAt}
                      acceptedAt={task.acceptedAt}
                      completedAt={task.completedAt}
                    />
                  )}

                  {task.acceptedApplication &&
                    [TASK_STATUSES.ASSIGNED, TASK_STATUSES.COMPLETED].includes(
                      task.status
                    ) && (
                      <DirectUpiPaymentBox
                        viewerRole="poster"
                        task={task}
                        application={task.acceptedApplication}
                        busy={busyId === task.id}
                        onMarkPaid={() => handleMarkPaid(task)}
                        onDisputeCreated={refresh}
                      />
                    )}

                  {/* Quick Poster Actions */}
                  <div className="mytasks-actions">
                    <div className="mytasks-actions__primary">
                      <Link
                        to={`/my-tasks/${task.id}/applicants`}
                        className="niva-btn niva-btn--outline niva-btn--sm mytasks-compact-btn"
                      >
                        <Users size={15} strokeWidth={2} />
                        <span>
                          View applicants ({task.applicantCount || 0})
                        </span>
                      </Link>

                      <div className="mytasks-actions__right">
                        {task.status === TASK_STATUSES.OPEN && expired && (
                          <Link
                            to={`/tasks/new?duplicate=${task.id}`}
                            className="niva-btn niva-btn--primary niva-btn--sm mytasks-compact-btn"
                          >
                            <RotateCcw size={15} strokeWidth={2} />
                            <span>Repost</span>
                          </Link>
                        )}

                        {task.status === TASK_STATUSES.OPEN && (
                          <Button
                            variant="soft"
                            size="sm"
                            className="mytasks-compact-btn"
                            loading={busyId === task.id}
                            onClick={() => handleTogglePause(task)}
                          >
                            <PauseCircle size={15} strokeWidth={2} />
                            <span>Close</span>
                          </Button>
                        )}

                        {pausedOrClosed && (
                          <Button
                            variant="primary"
                            size="sm"
                            className="mytasks-compact-btn"
                            loading={busyId === task.id}
                            onClick={() => handleTogglePause(task)}
                          >
                            <PlayCircle size={15} strokeWidth={2} />
                            <span>Reopen</span>
                          </Button>
                        )}

                        {task.status === TASK_STATUSES.ASSIGNED && (
                          <Button
                            variant="primary"
                            size="sm"
                            className="mytasks-compact-btn"
                            loading={busyId === task.id}
                            onClick={() => handleComplete(task.id)}
                          >
                            <CheckCircle2 size={15} strokeWidth={2} />
                            <span>Mark as Completed</span>
                          </Button>
                        )}

                        {task.status === TASK_STATUSES.COMPLETED &&
                          acceptedWorkerId && (
                            <>
                              <Link
                                to={`/tasks/new?duplicate=${task.id}&invite=${acceptedWorkerId}`}
                                className="niva-btn niva-btn--soft niva-btn--sm mytasks-compact-btn"
                              >
                                <Copy size={15} strokeWidth={2} />
                                <span>Hire again</span>
                              </Link>
                              {reviewedMap[task.id] ? (
                                <Badge variant="completed">Reviewed</Badge>
                              ) : (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  className="mytasks-compact-btn"
                                  onClick={() => openReviewModal(task)}
                                >
                                  <Star size={15} strokeWidth={2} />
                                  <span>Leave a review</span>
                                </Button>
                              )}
                            </>
                          )}
                      </div>
                    </div>

                    <div className="mytasks-actions__utils">
                      <Link
                        to={`/tasks/${task.id}/edit`}
                        className="mytasks-util-link"
                      >
                        <Edit3 size={14} strokeWidth={2} />
                        <span>Edit</span>
                      </Link>

                      {!(task.status === TASK_STATUSES.OPEN && expired) && (
                        <Link
                          to={`/tasks/new?duplicate=${task.id}`}
                          className="mytasks-util-link"
                        >
                          <Copy size={14} strokeWidth={2} />
                          <span>Duplicate gig</span>
                        </Link>
                      )}

                      {task.status === TASK_STATUSES.COMPLETED &&
                        acceptedWorkerId && (
                          <button
                            type="button"
                            className={`mytasks-util-link ${
                              isWorkerSaved ? 'mytasks-util-link--saved' : ''
                            }`}
                            aria-pressed={isWorkerSaved}
                            onClick={() =>
                              toggleSaveWorker({
                                uid: acceptedWorkerId,
                                name: acceptedWorkerName,
                                photoURL:
                                  task.acceptedApplication?.workerPhotoURL || '',
                              })
                            }
                          >
                            <Bookmark
                              size={14}
                              strokeWidth={2}
                              fill={isWorkerSaved ? 'currentColor' : 'none'}
                            />
                            <span>
                              {isWorkerSaved ? 'Saved worker' : 'Save worker'}
                            </span>
                          </button>
                        )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ReviewModal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        task={reviewTarget}
        reviewee={revieweeProfile}
        reviewerProfile={profile}
        isTaskPoster
        onSubmitted={() => {
          if (reviewTarget?.id) {
            setReviewedMap((prev) => ({ ...prev, [reviewTarget.id]: true }));
          }
        }}
      />
    </PageShell>
  );
}
