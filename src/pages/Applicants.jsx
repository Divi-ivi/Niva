import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { ApplicantCard } from '../components/people/ApplicantCard';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useApplications } from '../hooks/useApplications';
import { acceptApplicant } from '../services/applicationService';
import { getTaskById } from '../services/taskService';
import { formatPay, formatStatusLabel } from '../utils/format';

export function Applicants() {
  const { id } = useParams();
  const { user, profile } = useAuth();

  const [task, setTask] = useState(null);
  const [taskLoading, setTaskLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState('');
  const [actionError, setActionError] = useState('');

  const {
    applications,
    loading: appsLoading,
    error: appsError,
    refresh,
  } = useApplications({
    mode: 'task',
    profile,
    taskId: id,
  });

  async function loadTask() {
    setTaskLoading(true);
    try {
      const fetched = await getTaskById(id, profile);
      setTask(fetched);
    } finally {
      setTaskLoading(false);
    }
  }

  useEffect(() => {
    loadTask();
  }, [id, profile]);

  async function handleAccept(application) {
    setAcceptingId(application.id);
    setActionError('');
    try {
      await acceptApplicant({
        taskId: id,
        applicationId: application.id,
        posterUid: user.uid,
      });
      await Promise.all([loadTask(), refresh()]);
    } catch (err) {
      setActionError(err.message || 'Could not accept applicant.');
    } finally {
      setAcceptingId('');
    }
  }

  const isOwner = task && user && task.posterId === user.uid;

  return (
    <PageShell>
      <div className="page-narrow stack-md">
        <div>
          <Link to="/my-tasks" className="niva-btn niva-btn--ghost niva-btn--sm">
            <ArrowLeft size={20} strokeWidth={2} />
            <span>Back to My Posted Gigs</span>
          </Link>
        </div>

        {taskLoading ? (
          <Card large>
            <p className="text-muted">Loading gig…</p>
          </Card>
        ) : !task || !isOwner ? (
          <Card large className="stack-md">
            <h2>Applicants unavailable</h2>
            <p className="text-muted">Only the poster of this gig can view its applicants.</p>
          </Card>
        ) : (
          <>
            <Card large className="stack-sm">
              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <Badge variant={task.status}>{formatStatusLabel(task.status)}</Badge>
                <span className="task-card__pay">
                  {formatPay(task.pay, task.payType)}
                </span>
              </div>
              <h1>Applicants for {task.title}</h1>
              <p className="text-muted">
                {task.status === 'open'
                  ? 'Review profiles and accept one helper to assign this gig.'
                  : 'An applicant has been accepted for this gig.'}
              </p>
            </Card>

            {actionError && <div className="notice notice--error">{actionError}</div>}
            {appsError && <div className="notice notice--error">{appsError}</div>}

            {appsLoading ? (
              <p className="text-muted">Loading applicants…</p>
            ) : applications.length === 0 ? (
              <EmptyState
                title="No applicants yet"
                message="Workers browsing Niva will appear here once they apply."
              />
            ) : (
              <div className="stack-md">
                {applications.map((app) => (
                  <ApplicantCard
                    key={app.id}
                    application={app}
                    taskStatus={task.status}
                    accepting={acceptingId === app.id}
                    onAccept={handleAccept}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
