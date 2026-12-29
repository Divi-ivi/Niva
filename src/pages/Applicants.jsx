import { ArrowLeft, CheckCircle2, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { ApplicantCard } from '../components/people/ApplicantCard';
import { ReviewModal } from '../components/people/ReviewModal';
import { GigChatDrawer } from '../components/task/GigChatDrawer';
import { GigProgressTracker } from '../components/task/GigProgressTracker';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useApplications } from '../hooks/useApplications';
import {
  acceptApplicant,
  markApplicationPaidByPoster,
} from '../services/applicationService';
import { canAccessApplicationChat } from '../services/chatService';
import { getReviewByTaskAndReviewer } from '../services/reviewService';
import { getTaskById, markTaskCompleted } from '../services/taskService';
import { getUserProfile } from '../services/userService';
import { TASK_STATUSES } from '../utils/constants';
import { formatPay, formatStatusLabel } from '../utils/format';

export function Applicants() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile, notifications, unreadChatAppIds, unreadChatCountByApp } =
    useAuth();

  const [task, setTask] = useState(null);
  const [taskLoading, setTaskLoading] = useState(true);
  const [acceptingId, setAcceptingId] = useState('');
  const [payingId, setPayingId] = useState('');
  const [completing, setCompleting] = useState(false);
  const [actionError, setActionError] = useState('');
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewee, setReviewee] = useState(null);
  const [chatApplication, setChatApplication] = useState(null);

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
      if (
        fetched &&
        user?.uid === fetched.posterId &&
        fetched.status === TASK_STATUSES.COMPLETED
      ) {
        const rev = await getReviewByTaskAndReviewer(fetched.id, user.uid);
        setAlreadyReviewed(Boolean(rev));
      }
    } finally {
      setTaskLoading(false);
    }
  }

  useEffect(() => {
    loadTask();
  }, [id, profile]);

  const chatParam = searchParams.get('chat') || '';
  useEffect(() => {
    if (!chatParam || applications.length === 0) return;
    const match = applications.find((a) => a.id === chatParam);
    if (match && canAccessApplicationChat(match)) {
      setChatApplication(match);
      const next = new URLSearchParams(searchParams);
      next.delete('chat');
      setSearchParams(next, { replace: true });
    }
  }, [chatParam, applications, searchParams, setSearchParams]);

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

  async function handleComplete() {
    setCompleting(true);
    setActionError('');
    try {
      await markTaskCompleted(id, user.uid);
      await Promise.all([loadTask(), refresh()]);
    } catch (err) {
      setActionError(err.message || 'Could not mark gig completed.');
    } finally {
      setCompleting(false);
    }
  }

  async function handleOpenReview() {
    setReviewOpen(true);
    if (task?.acceptedWorkerId) {
      const worker = await getUserProfile(task.acceptedWorkerId).catch(() => null);
      setReviewee(worker);
    }
  }

  async function handleMarkPaid(application) {
    if (!application) return;
    setPayingId(application.id);
    setActionError('');
    try {
      await markApplicationPaidByPoster({
        applicationId: application.id,
        posterUid: user.uid,
      });
      await Promise.all([loadTask(), refresh()]);
    } catch (err) {
      setActionError(err.message || 'Could not mark payment.');
    } finally {
      setPayingId('');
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
            <Card large className="stack-md">
              <div className="row-between" style={{ flexWrap: 'wrap' }}>
                <Badge variant={task.status}>{formatStatusLabel(task.status)}</Badge>
                <span className="task-card__pay">
                  {formatPay(task.pay, task.payType)}
                </span>
              </div>
              <div className="stack-sm" style={{ gap: '4px' }}>
                <h1>Applicants for {task.title}</h1>
                <p className="text-muted">
                  {task.status === TASK_STATUSES.OPEN
                    ? 'Review profiles and accept one helper to assign this gig.'
                    : task.status === TASK_STATUSES.ASSIGNED
                    ? 'An applicant has been accepted. Mark this gig completed once work is done.'
                    : 'This gig is completed.'}
                </p>
              </div>

              {(applications.length > 0 ||
                task.status !== TASK_STATUSES.OPEN) && (
                <GigProgressTracker
                  status={
                    task.status === TASK_STATUSES.COMPLETED
                      ? 'completed'
                      : task.status === TASK_STATUSES.ASSIGNED
                      ? 'accepted'
                      : 'applied'
                  }
                  appliedAt={applications[0]?.appliedAt || applications[0]?.createdAt || task.createdAt}
                  acceptedAt={task.acceptedAt}
                  completedAt={task.completedAt}
                />
              )}

              {task.status === TASK_STATUSES.ASSIGNED && (
                <div className="row-wrap">
                  <Button
                    variant="primary"
                    size="sm"
                    loading={completing}
                    onClick={handleComplete}
                  >
                    <CheckCircle2 size={18} strokeWidth={2} />
                    <span>Mark as Completed</span>
                  </Button>
                </div>
              )}

              {task.status === TASK_STATUSES.COMPLETED &&
                task.acceptedWorkerId && (
                  <div className="row-wrap">
                    {alreadyReviewed ? (
                      <Badge variant="completed">Reviewed</Badge>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleOpenReview}
                      >
                        <Star size={16} strokeWidth={2} />
                        <span>Leave a review</span>
                      </Button>
                    )}
                  </div>
                )}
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
                    task={task}
                    taskStatus={task.status}
                    accepting={acceptingId === app.id}
                    paymentBusy={payingId === app.id}
                    hasUnreadChat={unreadChatAppIds.includes(app.id)}
                    unreadChatCount={unreadChatCountByApp?.[app.id] || 0}
                    onAccept={handleAccept}
                    onMarkPaid={handleMarkPaid}
                    onOpenChat={(selectedApp) => setChatApplication(selectedApp)}
                    onDisputeCreated={() => Promise.all([loadTask(), refresh()])}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <ReviewModal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        task={task}
        reviewee={reviewee}
        reviewerProfile={profile}
        isTaskPoster
        onSubmitted={() => setAlreadyReviewed(true)}
      />

      <GigChatDrawer
        isOpen={Boolean(chatApplication)}
        onClose={() => setChatApplication(null)}
        application={chatApplication}
        task={task}
        currentUid={user?.uid}
        viewerRole="poster"
        notifications={notifications}
      />
    </PageShell>
  );
}
