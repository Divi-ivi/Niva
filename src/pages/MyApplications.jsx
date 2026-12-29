import { Bookmark, MapPin, MessageSquare, ShieldAlert, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { ReviewModal } from '../components/people/ReviewModal';
import { DirectUpiPaymentBox } from '../components/task/DirectUpiPaymentBox';
import { GigChatDrawer } from '../components/task/GigChatDrawer';
import { GigProgressTracker } from '../components/task/GigProgressTracker';
import { AttachmentList } from '../components/ui/AttachmentField';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useApplications } from '../hooks/useApplications';
import {
  applyToTask,
  confirmPaymentReceivedByWorker,
  markWorkDoneByWorker,
  withdrawApplication,
} from '../services/applicationService';
import { canAccessApplicationChat } from '../services/chatService';
import { getReviewByTaskAndReviewer } from '../services/reviewService';
import { getTasksByIds } from '../services/taskService';
import { getUserProfile, savePrivateUpiId } from '../services/userService';
import {
  APPLICATION_STATUSES,
  PAYMENT_STATUSES,
  RISK_LEVELS,
  TASK_STATUSES,
} from '../utils/constants';
import {
  formatDate,
  formatLocationLabel,
  formatModeLabel,
  formatPay,
  formatRiskLabel,
  formatStatusLabel,
} from '../utils/format';
import {
  getDueDateStatus,
  getTaskRiskLevel,
  getTaskWorkMode,
  getUserAgeTier,
  isTaskExpired,
  needsTaskGuidance,
  requiresLocationForWorkMode,
} from '../utils/validators';

export function MyApplications() {
  const {
    user,
    profile,
    savedGigIds,
    notifications,
    unreadChatAppIds,
    unreadChatCountByApp,
    toggleSaveGig,
  } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'saved' ? 'saved' : 'applied';
  const [activeTab, setActiveTab] = useState(initialTab);

  const { applications, loading, error, refresh } = useApplications({
    mode: 'worker',
    profile,
  });

  const [savedTasks, setSavedTasks] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedError, setSavedError] = useState('');

  const [busyId, setBusyId] = useState('');
  const [actionError, setActionError] = useState('');
  const [applySuccessId, setApplySuccessId] = useState('');
  const [guidancePromptTaskId, setGuidancePromptTaskId] = useState('');
  const [guidanceChecked, setGuidanceChecked] = useState(false);
  const [reviewedMap, setReviewedMap] = useState({});
  const [reviewTask, setReviewTask] = useState(null);
  const [reviewPoster, setReviewPoster] = useState(null);
  const [chatApp, setChatApp] = useState(null);

  const ageTier = getUserAgeTier(profile);

  useEffect(() => {
    const queryTab = searchParams.get('tab');
    if (queryTab === 'saved' || queryTab === 'applied') {
      setActiveTab(queryTab);
    }
  }, [searchParams]);

  const chatParam = searchParams.get('chat') || '';
  useEffect(() => {
    if (!chatParam || applications.length === 0) return;
    const match = applications.find((a) => a.id === chatParam);
    if (match && canAccessApplicationChat(match)) {
      setActiveTab('applied');
      setChatApp(match);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('chat');
      setSearchParams(nextParams, { replace: true });
    }
  }, [chatParam, applications, searchParams, setSearchParams]);

  function handleTabChange(nextTab) {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'saved') {
      nextParams.set('tab', 'saved');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  }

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

  useEffect(() => {
    let active = true;
    async function loadSaved() {
      if (!profile || savedGigIds.length === 0) {
        if (active) {
          setSavedTasks([]);
          setLoadingSaved(false);
        }
        return;
      }
      setLoadingSaved(true);
      setSavedError('');
      try {
        const list = await getTasksByIds(savedGigIds, profile);
        if (active) setSavedTasks(list);
      } catch (err) {
        if (active) setSavedError(err.message || 'Could not load saved gigs.');
      } finally {
        if (active) setLoadingSaved(false);
      }
    }
    loadSaved();
    return () => {
      active = false;
    };
  }, [savedGigIds, profile]);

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

  async function handleQuickApply(task, bypassGuidanceCheck = false) {
    const requiresGuidance = needsTaskGuidance(ageTier, task);
    if (requiresGuidance && !bypassGuidanceCheck) {
      setGuidancePromptTaskId(task.id);
      setGuidanceChecked(false);
      setActionError('');
      return;
    }

    setBusyId(task.id);
    setActionError('');
    setApplySuccessId('');
    try {
      await applyToTask({
        task,
        workerProfile: profile,
        message: 'Hi! I saved this gig and would love to help on the scheduled date.',
        guidanceAcknowledged: true,
      });
      await refresh();
      setGuidancePromptTaskId('');
      setGuidanceChecked(false);
      setApplySuccessId(task.id);
    } catch (err) {
      setActionError(err.message || 'Could not apply to this gig.');
    } finally {
      setBusyId('');
    }
  }

  async function openReviewModal(task) {
    setReviewTask(task);
    setReviewPoster(null);
    if (task?.posterId) {
      const poster = await getUserProfile(task.posterId).catch(() => null);
      setReviewPoster(poster);
    }
  }

  async function handleMarkWorkDone(app) {
    setBusyId(app.id);
    setActionError('');
    try {
      await markWorkDoneByWorker({ applicationId: app.id, workerProfile: profile });
      await refresh();
    } catch (err) {
      setActionError(err.message || 'Could not mark work completed.');
    } finally {
      setBusyId('');
    }
  }

  async function handleSaveWorkerUpi(newUpiId) {
    await savePrivateUpiId(user.uid, newUpiId);
    await refresh();
  }

  async function handleConfirmReceived(app) {
    setBusyId(app.id);
    setActionError('');
    try {
      await confirmPaymentReceivedByWorker({
        applicationId: app.id,
        workerUid: user.uid,
      });
      await refresh();
    } catch (err) {
      setActionError(err.message || 'Could not confirm payment received.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <PageShell>
      <div className="stack-lg">
        <h1>My Applications</h1>

        <div className="tabs" role="tablist" aria-label="Applications and saved gigs">
          <Chip
            role="tab"
            aria-selected={activeTab === 'applied'}
            active={activeTab === 'applied'}
            onClick={() => handleTabChange('applied')}
          >
            Applied ({applications.length})
          </Chip>
          <Chip
            role="tab"
            aria-selected={activeTab === 'saved'}
            active={activeTab === 'saved'}
            onClick={() => handleTabChange('saved')}
          >
            Saved ({savedGigIds.length})
          </Chip>
        </div>

        {error && <div className="notice notice--error">{error}</div>}
        {savedError && <div className="notice notice--error">{savedError}</div>}
        {actionError && <div className="notice notice--error">{actionError}</div>}

        {activeTab === 'applied' ? (
          loading ? (
            <p className="text-muted">Loading your applications…</p>
          ) : applications.length === 0 ? (
            <EmptyState
              title="No applications yet"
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
                const canChat = ['accepted', 'completed'].includes(app.status);
                const canReview =
                  app.status === APPLICATION_STATUSES.ACCEPTED && isCompleted;
                const dueNudge =
                  canChat && !isCompleted && task?.dueDate
                    ? getDueDateStatus(task.dueDate)
                    : null;

                return (
                  <Card key={app.id} className="stack-md">
                    <div className="row-between" style={{ alignItems: 'flex-start' }}>
                      <div className="row-wrap" style={{ gap: '6px' }}>
                        <Badge variant={app.status}>
                          {formatStatusLabel(app.status)}
                        </Badge>
                        {dueNudge && (
                          <Badge variant={dueNudge.badgeVariant}>
                            {dueNudge.label}
                          </Badge>
                        )}
                        {isCompleted && (
                          <Badge variant="completed">Gig completed</Badge>
                        )}
                        {app.hasDispute && (
                          <Badge variant="dispute">Issue reported — under review</Badge>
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
                      {task &&
                        requiresLocationForWorkMode(getTaskWorkMode(task)) && (
                          <span className="text-small text-muted">
                            {app.status === APPLICATION_STATUSES.ACCEPTED &&
                            task.exactAddress
                              ? `Exact address: ${task.exactAddress}`
                              : `${
                                  formatLocationLabel(task.city, task.state) ||
                                  'In-person'
                                } · Exact address revealed after acceptance.`}
                          </span>
                        )}
                    </div>

                    <GigProgressTracker
                      status={
                        isCompleted &&
                        app.status === APPLICATION_STATUSES.ACCEPTED
                          ? 'completed'
                          : app.status
                      }
                      appliedAt={app.appliedAt || app.createdAt}
                      acceptedAt={app.acceptedAt || task?.acceptedAt}
                      completedAt={task?.completedAt || app.completedAt}
                    />

                    {canChat && (
                      <DirectUpiPaymentBox
                        viewerRole="worker"
                        task={task}
                        application={app}
                        busy={busyId === app.id}
                        onMarkWorkDone={() => handleMarkWorkDone(app)}
                        onSaveUpi={handleSaveWorkerUpi}
                        onConfirmReceived={() => handleConfirmReceived(app)}
                        onDisputeCreated={refresh}
                      />
                    )}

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

                      {canChat && (
                        <Button
                          variant="soft"
                          size="sm"
                          onClick={() => setChatApp(app)}
                        >
                          <MessageSquare size={16} strokeWidth={2} />
                          <span>Chat</span>
                          {(unreadChatCountByApp?.[app.id] > 0 ||
                            unreadChatAppIds.includes(app.id)) && (
                            <span
                              className="chat-btn__unread-badge chat-btn__unread-dot"
                              title={
                                unreadChatCountByApp?.[app.id] > 0
                                  ? `${unreadChatCountByApp[app.id]} unread`
                                  : 'Unread message'
                              }
                              aria-hidden="true"
                            >
                              {unreadChatCountByApp?.[app.id] || 1}
                            </span>
                          )}
                        </Button>
                      )}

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
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => openReviewModal(task)}
                          >
                            <Star size={18} strokeWidth={2} />
                            <span>Leave a review</span>
                          </Button>
                        ))}
                    </div>
                  </Card>
                );
              })}
            </div>
          )
        ) : loadingSaved ? (
          <p className="text-muted">Loading your saved gigs…</p>
        ) : savedTasks.length === 0 ? (
          <EmptyState
            title="No saved gigs yet"
            action={
              <Link to="/tasks" className="niva-btn niva-btn--primary">
                Browse gigs
              </Link>
            }
          />
        ) : (
          <div className="grid-cards">
            {savedTasks.map((task) => {
              const workMode = getTaskWorkMode(task);
              const modeVariant =
                workMode === 'online'
                  ? 'online'
                  : workMode === 'either'
                  ? 'either'
                  : 'city';
              const risk = getTaskRiskLevel(task);
              const riskVariant =
                risk === RISK_LEVELS.NON_HARM
                  ? 'minor'
                  : risk === RISK_LEVELS.POSSIBLY_HARMFUL
                  ? 'pending'
                  : 'city';
              const locationText = requiresLocationForWorkMode(workMode)
                ? formatLocationLabel(task.city, task.state)
                : '';

              const isOwn = task.posterId === user?.uid;
              const existingApp = applications.find((a) => a.taskId === task.id);
              const isOpen = task.status === TASK_STATUSES.OPEN;
              const isExpired = isOpen && isTaskExpired(task);
              const canApplyNow =
                !isOwn &&
                !existingApp &&
                !task.restrictedMinor &&
                isOpen &&
                !isExpired;

              return (
                <Card key={task.id} className="stack-md">
                  <div className="stack-sm" style={{ gap: '8px' }}>
                    <div className="task-card__row1">
                      <div className="task-card__cat-wrap">
                        <Chip isStatic>{task.category}</Chip>
                      </div>

                      <div className="task-card__actions" style={{ gap: '8px' }}>
                        <span className="task-card__pay">
                          {formatPay(task.pay, task.payType)}
                        </span>
                        <button
                          type="button"
                          className="task-card__bookmark task-card__bookmark--saved"
                          aria-label="Remove saved gig"
                          aria-pressed={true}
                          onClick={() => toggleSaveGig(task.id)}
                        >
                          <Bookmark
                            size={17}
                            strokeWidth={2}
                            fill="#4F6D4B"
                            color="#4F6D4B"
                          />
                        </button>
                      </div>
                    </div>

                    <div className="row-wrap task-card__badges">
                      <Badge variant={modeVariant}>
                        {formatModeLabel(workMode)}
                      </Badge>
                      <Badge variant={riskVariant}>{formatRiskLabel(risk)}</Badge>
                    </div>
                  </div>

                  <div className="stack-sm" style={{ gap: '6px' }}>
                    <Link to={`/tasks/${task.id}`} style={{ color: 'inherit' }}>
                      <h3 className="task-card__title">{task.title}</h3>
                    </Link>

                    <div className="task-card__meta-line">
                      <span>By {task.posterName || 'Poster'}</span>
                      {locationText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <MapPin size={13} strokeWidth={2} aria-hidden="true" />
                          <span>{locationText}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatDate(task.date)}</span>
                    </div>
                  </div>

                  {applySuccessId === task.id && (
                    <div className="notice notice--success text-small" role="status">
                      Application submitted! Track status under the Applied tab.
                    </div>
                  )}

                  {guidancePromptTaskId === task.id && canApplyNow && (
                    <div className="safety-callout stack-sm">
                      {requiresLocationForWorkMode(workMode) && (
                        <div className="notice notice--terracotta" role="note">
                          <ShieldAlert size={16} strokeWidth={2} color="#7D2E2E" />
                          <span className="text-small">
                            If you are under 18, guardian consent is required before
                            accepting in-person work.
                          </span>
                        </div>
                      )}
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={guidanceChecked}
                          onChange={(e) => setGuidanceChecked(e.target.checked)}
                        />
                        <span>
                          I have discussed this gig with my parent/guardian and agree to
                          follow safety guidance.
                        </span>
                      </label>
                      <div className="row-wrap">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={!guidanceChecked}
                          loading={busyId === task.id}
                          onClick={() => handleQuickApply(task, true)}
                        >
                          Confirm &amp; apply
                        </Button>
                        <button
                          type="button"
                          className="niva-btn niva-btn--ghost niva-btn--sm"
                          onClick={() => {
                            setGuidancePromptTaskId('');
                            setGuidanceChecked(false);
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="saved-card__footer">
                    <div className="row-wrap" style={{ gap: '6px' }}>
                      {isExpired ? (
                        <Badge variant="expired">Expired</Badge>
                      ) : isOwn ? (
                        <Badge variant="open">Your posted gig</Badge>
                      ) : existingApp ? (
                        <Badge variant={existingApp.status}>
                          Applied · {formatStatusLabel(existingApp.status)}
                        </Badge>
                      ) : !isOpen ? (
                        <Badge variant={task.status}>
                          {formatStatusLabel(task.status)}
                        </Badge>
                      ) : task.restrictedMinor ? (
                        <Badge variant="city">Age restricted</Badge>
                      ) : (
                        <Badge variant="open">Open</Badge>
                      )}
                    </div>

                    <div className="row-wrap" style={{ gap: '8px', flexShrink: 0, marginLeft: 'auto' }}>
                      {canApplyNow && (
                        <Button
                          variant="primary"
                          size="sm"
                          loading={busyId === task.id}
                          disabled={Boolean(profile?.restricted)}
                          onClick={() => handleQuickApply(task)}
                        >
                          Apply now
                        </Button>
                      )}

                      <Link
                        to={`/tasks/${task.id}`}
                        className="niva-btn niva-btn--outline niva-btn--sm"
                      >
                        View details
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <ReviewModal
        isOpen={Boolean(reviewTask)}
        onClose={() => setReviewTask(null)}
        task={reviewTask}
        reviewee={reviewPoster}
        reviewerProfile={profile}
        isTaskPoster={false}
        onSubmitted={() => {
          if (reviewTask?.id) {
            setReviewedMap((prev) => ({ ...prev, [reviewTask.id]: true }));
          }
        }}
      />

      <GigChatDrawer
        isOpen={Boolean(chatApp)}
        onClose={() => setChatApp(null)}
        application={chatApp}
        task={chatApp?.task}
        currentUid={user?.uid}
        viewerRole="worker"
        notifications={notifications}
      />
    </PageShell>
  );
}
