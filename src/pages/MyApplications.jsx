import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { AttachmentList } from '../components/ui/AttachmentField';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useApplications } from '../hooks/useApplications';
import { withdrawApplication } from '../services/applicationService';
import { getReviewByTaskAndReviewer } from '../services/reviewService';
import { APPLICATION_STATUSES, TASK_STATUSES } from '../utils/constants';
import { formatDate, formatPay, formatStatusLabel } from '../utils/format';

export function MyApplications() {
  const { user, profile } = useAuth();
  const { applications, loading, error, refresh } = useApplications({
    mode: 'worker',
    profile,
  });

  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [reviewedMap, setReviewedMap] = useState({});

  useEffect(() => {
    let active = true;
    async function loadReviewed() {
      if (!user?.uid) return;
      const completedAccepted = applications.filter(
        (a) =>
          a.status === APPLICATION_STATUSES.ACCEPTED &&
          a.task?.status === TASK_STATUSES.COMPLETED
      );
      const next = {};
      await Promise.all(
        completedAccepted.map(async (a) => {
          const rev = await getReviewByTaskAndReviewer(a.taskId, user.uid);
          next[a.taskId] = Boolean(rev);
        })
      );
      if (active) setReviewedMap(next);
    }
    loadReviewed();
    return () => {
      active = false;
    };
  }, [applications, user]);

  async function handleWithdraw(appId) {
    setBusyId(appId);
    setActionError('');
    try {
      await withdrawApplication(appId, user.uid);
      await refresh();
    } catch (err) {
      setActionError(err.message || 'Could not withdraw application.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <PageShell>
      <div className="stack-lg">
        <div className="stack-sm" style={{ gap: '4px' }}>
          <h1>My Applications</h1>
          <p className="text-muted">
            Track your pending, accepted, rejected, and withdrawn gig applications.
          </p>
        </div>

        {error && <div className="notice notice--error">{error}</div>}
        {actionError && <div className="notice notice--error">{actionError}</div>}

        {loading ? (
          <p className="text-muted">Loading your applications…</p>
        ) : applications.length === 0 ? (
          <EmptyState
            title="No applications yet"
            message="Browse open gigs and send a short intro note to apply."
            action={
              <Link to="/tasks" className="niva-btn niva-btn--primary">
                Browse gigs
              </Link>
            }
          />
        ) : (
          <div className="grid-cards">
            {applications.map((app) => {
              const task = app.task;
              const isCompleted = task?.status === TASK_STATUSES.COMPLETED;
              const canReview =
                app.status === APPLICATION_STATUSES.ACCEPTED && isCompleted;

              return (
                <Card key={app.id} className="stack-md">
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="row-wrap" style={{ gap: '6px' }}>
                      <Badge variant={app.status}>
                        {formatStatusLabel(app.status)}
                      </Badge>
                      {isCompleted && (
                        <Badge variant="completed">Gig completed</Badge>
                      )}
                      {task?.paymentStatus === 'simulated_paid' && (
                        <Badge variant="completed">Paid (simulated)</Badge>
                      )}
                    </div>

                    {task && (
                      <span className="task-card__pay">
                        {formatPay(task.pay, task.payType)}
                      </span>
                    )}
                  </div>

                  <div className="stack-sm" style={{ gap: '4px' }}>
                    <Link to={`/tasks/${app.taskId}`} style={{ color: 'inherit' }}>
                      <h3 className="task-card__title">
                        {task?.title || 'Gig listing'}
                      </h3>
                    </Link>
                    {task && (
                      <span className="text-muted">
                        By {task.posterName} · {formatDate(task.date)}
                      </span>
                    )}
                  </div>

                  <p
                    className="text-small"
                    style={{
                      background: 'var(--bg-oat)',
                      padding: '10px 12px',
                      borderRadius: 'var(--r-inner)',
                    }}
                  >
                    “{app.message}”
                  </p>

                  {app.attachments?.length > 0 && (
                    <AttachmentList attachments={app.attachments} />
                  )}

                  <div className="row-wrap" style={{ marginTop: 'auto' }}>
                    <Link
                      to={`/tasks/${app.taskId}`}
                      className="niva-btn niva-btn--outline niva-btn--sm"
                    >
                      View gig
                    </Link>

                    {app.status === APPLICATION_STATUSES.PENDING && (
                      <Button
                        variant="danger"
                        size="sm"
                        loading={busyId === app.id}
                        onClick={() => handleWithdraw(app.id)}
                      >
                        Withdraw
                      </Button>
                    )}

                    {canReview &&
                      (reviewedMap[app.taskId] ? (
                        <Badge variant="completed">Reviewed</Badge>
                      ) : (
                        <Link
                          to={`/review/${app.taskId}`}
                          className="niva-btn niva-btn--primary niva-btn--sm"
                        >
                          <Star size={18} strokeWidth={2} />
                          <span>Leave review</span>
                        </Link>
                      ))}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
