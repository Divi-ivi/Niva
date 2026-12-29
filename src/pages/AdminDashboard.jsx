import {
  CheckCircle2,
  EyeOff,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { RatingStars } from '../components/people/RatingStars';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import {
  adminApproveAppeal,
  adminKeepGigHidden,
  adminRejectAppeal,
  adminResolveDispute,
  adminRestoreGig,
  fetchAdminDashboardData,
} from '../services/adminService';
import { deleteFeedbackEntry } from '../services/feedbackService';
import { isAdminUser } from '../utils/admin';
import { formatDate, formatPay, formatStatusLabel } from '../utils/format';

export function AdminDashboard() {
  const { user, refreshProfile } = useAuth();
  const isAdmin = isAdminUser(user);

  const [activeTab, setActiveTab] = useState('needs_action'); // 'needs_action' | 'disputes' | 'resolved' | 'feedback'
  const [feedbackFilter, setFeedbackFilter] = useState('all'); // 'all' | 'bug' | 'idea' | 'comment'
  const [data, setData] = useState({
    flaggedGigs: [],
    archivedGigs: [],
    restrictedUsers: [],
    pendingAppeals: [],
    resolvedAppeals: [],
    openDisputes: [],
    resolvedDisputes: [],
    feedbackList: [],
  });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [adminNotes, setAdminNotes] = useState({});
  const [lightboxUrl, setLightboxUrl] = useState('');

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminDashboardData();
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load admin queue.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!lightboxUrl) return undefined;
    function handleEsc(e) {
      if (e.key === 'Escape') setLightboxUrl('');
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [lightboxUrl]);

  if (!isAdmin) {
    return (
      <PageShell>
        <div className="page-narrow stack-md">
          <Card large className="stack-md">
            <div className="safety-callout row-wrap">
              <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
              <div>
                <h2>Access restricted</h2>
                <p className="text-small text-muted">
                  Only the designated Niva admin account can access this moderation page.
                </p>
              </div>
            </div>
            <Link to="/tasks" className="niva-btn niva-btn--outline">
              Back to Browse gigs
            </Link>
          </Card>
        </div>
      </PageShell>
    );
  }

  const pendingAppealUserIds = new Set(
    data.pendingAppeals.map((a) => a.userId)
  );
  const extraRestrictedUsers = data.restrictedUsers.filter(
    (u) => !pendingAppealUserIds.has(u.uid)
  );

  const needsActionCount =
    data.flaggedGigs.length +
    data.pendingAppeals.length +
    extraRestrictedUsers.length;
  const openDisputesCount = data.openDisputes.length;
  const resolvedCount =
    data.resolvedDisputes.length +
    data.resolvedAppeals.length +
    data.archivedGigs.length;
  const feedbackList = Array.isArray(data.feedbackList) ? data.feedbackList : [];
  const ratedFeedback = feedbackList.filter(
    (item) => typeof item.rating === 'number' && !Number.isNaN(item.rating)
  );
  const averageFeedbackRating =
    ratedFeedback.length > 0
      ? ratedFeedback.reduce((sum, item) => sum + item.rating, 0) /
        ratedFeedback.length
      : 0;
  const filteredFeedback =
    feedbackFilter === 'all'
      ? feedbackList
      : feedbackList.filter((item) => item.type === feedbackFilter);

  async function runAction(key, fn, msg) {
    setBusyKey(key);
    setError('');
    setFeedback('');
    try {
      await fn();
      await loadData();
      if (user?.uid) await refreshProfile(user.uid);
      setFeedback(msg);
    } catch (err) {
      setError(err.message || 'Action failed.');
    } finally {
      setBusyKey('');
    }
  }

  return (
    <PageShell>
      <div className="stack-lg">
        <h1>Moderation</h1>

        <div className="tabs" role="tablist" aria-label="Admin views">
          <Chip
            role="tab"
            aria-selected={activeTab === 'needs_action'}
            active={activeTab === 'needs_action'}
            onClick={() => setActiveTab('needs_action')}
          >
            Pending ({needsActionCount})
          </Chip>
          <Chip
            role="tab"
            aria-selected={activeTab === 'disputes'}
            active={activeTab === 'disputes'}
            onClick={() => setActiveTab('disputes')}
          >
            Disputes ({openDisputesCount})
          </Chip>
          <Chip
            role="tab"
            aria-selected={activeTab === 'resolved'}
            active={activeTab === 'resolved'}
            onClick={() => setActiveTab('resolved')}
          >
            Resolved ({resolvedCount})
          </Chip>
          <Chip
            role="tab"
            aria-selected={activeTab === 'feedback'}
            active={activeTab === 'feedback'}
            onClick={() => setActiveTab('feedback')}
          >
            Feedback ({feedbackList.length})
          </Chip>
        </div>

        {error && <div className="notice notice--error">{error}</div>}
        {feedback && (
          <div className="notice notice--success" role="status">
            {feedback}
          </div>
        )}

        {loading ? (
          <p className="text-muted">Loading moderation queue…</p>
        ) : activeTab === 'needs_action' ? (
          needsActionCount === 0 ? (
            <EmptyState
              title="All clear"
              message="No auto-hidden gigs, pending appeals, or unreviewed restricted accounts right now."
            />
          ) : (
            <div className="stack-lg">
              {data.flaggedGigs.length > 0 && (
                <div className="stack-md">
                  <h2>Auto-hidden gigs ({data.flaggedGigs.length})</h2>
                  <div className="grid-cards">
                    {data.flaggedGigs.map((g) => (
                      <Card key={g.id} className="stack-md">
                        <div className="row-between">
                          <Badge variant="expired">
                            Auto-hidden · {g.reportCount || 3}+ reports
                          </Badge>
                          <span className="task-card__pay">
                            {formatPay(g.pay, g.payType)}
                          </span>
                        </div>
                        <div className="stack-sm" style={{ gap: '4px' }}>
                          <strong>{g.title}</strong>
                          <span className="text-small text-muted">
                            Poster: {g.posterName} ({g.posterId}) · {g.category}
                          </span>
                        </div>
                        <div className="row-wrap">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={busyKey === `restore_gig_${g.id}`}
                            onClick={() =>
                              runAction(
                                `restore_gig_${g.id}`,
                                () => adminRestoreGig(g.id),
                                `Restored "${g.title}" to open listings.`
                              )
                            }
                          >
                            <RotateCcw size={15} strokeWidth={2} />
                            <span>Restore Gig</span>
                          </Button>
                          <Button
                            variant="soft"
                            size="sm"
                            loading={busyKey === `hide_gig_${g.id}`}
                            onClick={() =>
                              runAction(
                                `hide_gig_${g.id}`,
                                () => adminKeepGigHidden(g.id),
                                `Kept "${g.title}" hidden.`
                              )
                            }
                          >
                            <EyeOff size={15} strokeWidth={2} />
                            <span>Keep Hidden</span>
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}

              {(data.pendingAppeals.length > 0 || extraRestrictedUsers.length > 0) && (
                <div className="stack-md">
                  <h2>
                    Appeals &amp; Restricted Accounts (
                    {data.pendingAppeals.length + extraRestrictedUsers.length})
                  </h2>
                  <div className="grid-cards">
                    {data.pendingAppeals.map((appeal) => (
                      <Card key={appeal.id} className="stack-md">
                        <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
                          <Badge variant="due-today">Pending Appeal</Badge>
                          <span className="text-small text-muted">
                            Submitted {formatDate(appeal.createdAt)}
                            {appeal.appealDeadline
                              ? ` · 15d deadline: ${formatDate(appeal.appealDeadline)}`
                              : ''}
                          </span>
                        </div>

                        <div className="stack-sm" style={{ gap: '4px' }}>
                          <strong>{appeal.userName}</strong>
                          <span className="text-small text-muted">
                            UID: {appeal.userId}
                          </span>
                        </div>

                        <p
                          className="text-small"
                          style={{
                            background: 'var(--bg-oat)',
                            padding: '10px 12px',
                            borderRadius: 'var(--r-inner)',
                          }}
                        >
                          “{appeal.appealNote}”
                        </p>

                        {appeal.appealProofUrl && (
                          <div>
                            <button
                              type="button"
                              className="chat-msg__image-btn"
                              aria-label="View appeal proof image"
                              onClick={() => setLightboxUrl(appeal.appealProofUrl)}
                            >
                              <img
                                src={appeal.appealProofUrl}
                                alt="Appeal proof"
                                className="chat-msg__image"
                              />
                            </button>
                          </div>
                        )}

                        <div className="row-wrap">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={busyKey === `approve_${appeal.id}`}
                            onClick={() =>
                              runAction(
                                `approve_${appeal.id}`,
                                () =>
                                  adminApproveAppeal({
                                    appealId: appeal.id,
                                    targetUserId: appeal.userId,
                                    adminUid: user.uid,
                                  }),
                                `Approved appeal and restored ${appeal.userName}.`
                              )
                            }
                          >
                            <ShieldCheck size={16} strokeWidth={2} />
                            <span>Approve &amp; Restore</span>
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            loading={busyKey === `reject_${appeal.id}`}
                            onClick={() =>
                              runAction(
                                `reject_${appeal.id}`,
                                () =>
                                  adminRejectAppeal({
                                    appealId: appeal.id,
                                    targetUserId: appeal.userId,
                                  }),
                                `Rejected appeal for ${appeal.userName}.`
                              )
                            }
                          >
                            <span>Reject &amp; Keep Suspended</span>
                          </Button>
                        </div>
                      </Card>
                    ))}

                    {extraRestrictedUsers.map((u) => (
                      <Card key={u.uid} className="stack-md">
                        <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
                          <Badge variant="dispute">Restricted Account</Badge>
                          <span className="text-small text-muted">
                            {u.appealStatus === 'expired'
                              ? '15-day window expired'
                              : u.appealStatus === 'rejected'
                              ? 'Appeal rejected'
                              : 'No appeal submitted yet'}
                          </span>
                        </div>
                        <div className="stack-sm" style={{ gap: '4px' }}>
                          <strong>{u.name}</strong>
                          <span className="text-small text-muted">
                            UID: {u.uid} · Strikes: {u.strikeCount || 0}
                          </span>
                        </div>
                        <div className="row-wrap">
                          <Button
                            variant="primary"
                            size="sm"
                            loading={busyKey === `restore_user_${u.uid}`}
                            onClick={() =>
                              runAction(
                                `restore_user_${u.uid}`,
                                () =>
                                  adminApproveAppeal({
                                    targetUserId: u.uid,
                                    adminUid: user.uid,
                                  }),
                                `Restored ${u.name}.`
                              )
                            }
                          >
                            <ShieldCheck size={16} strokeWidth={2} />
                            <span>Approve &amp; Restore</span>
                          </Button>
                          {u.appealStatus !== 'rejected' && (
                            <Button
                              variant="danger"
                              size="sm"
                              loading={busyKey === `reject_user_${u.uid}`}
                              onClick={() =>
                                runAction(
                                  `reject_user_${u.uid}`,
                                  () => adminRejectAppeal({ targetUserId: u.uid }),
                                  `Kept ${u.name} suspended.`
                                )
                              }
                            >
                              <span>Reject &amp; Keep Suspended</span>
                            </Button>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : activeTab === 'disputes' ? (
          data.openDisputes.length === 0 ? (
            <EmptyState
              title="No open disputes"
              message="All submitted disputes have been reviewed and resolved."
            />
          ) : (
            <div className="grid-cards">
              {data.openDisputes.map((d) => (
                <Card key={d.id} className="stack-md">
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: '6px' }}>
                    <Badge variant="dispute">
                      {d.role === 'worker' ? 'Worker report' : 'Poster report'}
                    </Badge>
                    <span className="text-small text-muted">
                      {formatDate(d.createdAt)}
                    </span>
                  </div>

                  <div className="stack-sm" style={{ gap: '4px' }}>
                    <strong>{d.reason}</strong>
                    <span className="text-small text-muted">
                      Gig: {d.gigTitle} ({d.gigId})
                    </span>
                    <span className="text-small text-muted">
                      Reported by: {d.reportedByName} ({d.reportedByUid})
                    </span>
                    <span className="text-small text-muted">
                      Against: {d.reportedAgainstName} ({d.reportedAgainstUid})
                    </span>
                  </div>

                  {d.note && (
                    <p
                      className="text-small"
                      style={{
                        background: 'var(--bg-oat)',
                        padding: '10px 12px',
                        borderRadius: 'var(--r-inner)',
                      }}
                    >
                      “{d.note}”
                    </p>
                  )}

                  {d.screenshotUrl && (
                    <div>
                      <button
                        type="button"
                        className="chat-msg__image-btn"
                        aria-label="View dispute screenshot"
                        onClick={() => setLightboxUrl(d.screenshotUrl)}
                      >
                        <img
                          src={d.screenshotUrl}
                          alt="Dispute screenshot"
                          className="chat-msg__image"
                        />
                      </button>
                    </div>
                  )}

                  <Input
                    id={`admin-note-${d.id}`}
                    label="Admin note (optional)"
                    placeholder="Resolution summary…"
                    value={adminNotes[d.id] || ''}
                    onChange={(e) =>
                      setAdminNotes((prev) => ({
                        ...prev,
                        [d.id]: e.target.value,
                      }))
                    }
                  />

                  <div>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={busyKey === `resolve_dispute_${d.id}`}
                      onClick={() =>
                        runAction(
                          `resolve_dispute_${d.id}`,
                          () =>
                            adminResolveDispute({
                              disputeId: d.id,
                              adminNote: adminNotes[d.id] || '',
                            }),
                          'Marked dispute as resolved.'
                        )
                      }
                    >
                      <CheckCircle2 size={16} strokeWidth={2} />
                      <span>Mark Dispute Resolved</span>
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )
        ) : activeTab === 'feedback' ? (
          <div className="stack-md">
            <Card className="admin-feedback-summary">
              <div className="row-wrap" style={{ gap: '8px' }}>
                <strong>
                  {feedbackList.length}{' '}
                  {feedbackList.length === 1 ? 'submission' : 'submissions'}
                </strong>
              </div>
              {ratedFeedback.length > 0 ? (
                <span
                  className="rating-inline"
                  aria-label={`Average rating ${averageFeedbackRating.toFixed(1)} out of 5 from ${ratedFeedback.length} ratings`}
                >
                  <Star
                    size={16}
                    strokeWidth={2}
                    fill="#C8963E"
                    color="#9A6D1B"
                    aria-hidden="true"
                  />
                  <strong>{averageFeedbackRating.toFixed(1)}</strong>
                  <span className="text-muted">
                    ({ratedFeedback.length}{' '}
                    {ratedFeedback.length === 1 ? 'rating' : 'ratings'})
                  </span>
                </span>
              ) : (
                <span className="text-small text-muted">No ratings yet</span>
              )}
            </Card>

            <div
              className="row-wrap"
              role="group"
              aria-label="Filter feedback by type"
              style={{ gap: '8px' }}
            >
              {[
                { value: 'all', label: 'All' },
                { value: 'bug', label: 'Bug' },
                { value: 'idea', label: 'Idea' },
                { value: 'comment', label: 'Comment' },
              ].map((opt) => (
                <Chip
                  key={opt.value}
                  aria-pressed={feedbackFilter === opt.value}
                  active={feedbackFilter === opt.value}
                  onClick={() => setFeedbackFilter(opt.value)}
                >
                  {opt.label}
                </Chip>
              ))}
            </div>

            {filteredFeedback.length === 0 ? (
              <EmptyState
                title="No feedback submissions"
                message={
                  feedbackFilter === 'all'
                    ? 'User feedback, bug reports, and ratings will appear here.'
                    : `No ${feedbackFilter} feedback entries yet.`
                }
              />
            ) : (
              <div className="grid-cards">
                {filteredFeedback.map((item) => {
                  const typeLabel =
                    item.type === 'idea'
                      ? 'Idea'
                      : item.type === 'comment'
                      ? 'Comment'
                      : 'Bug';
                  const typeVariant =
                    item.type === 'bug'
                      ? 'dispute'
                      : item.type === 'idea'
                      ? 'online'
                      : 'city';

                  return (
                    <Card key={item.id} className="stack-sm">
                      <div
                        className="row-between"
                        style={{ flexWrap: 'wrap', gap: '8px' }}
                      >
                        <div className="row-wrap" style={{ gap: '8px' }}>
                          <Badge variant={typeVariant}>{typeLabel}</Badge>
                          {typeof item.rating === 'number' &&
                            item.rating >= 1 && (
                              <RatingStars
                                value={item.rating}
                                count={1}
                                showCount={false}
                              />
                            )}
                        </div>
                        <button
                          type="button"
                          className="task-card__icon-btn task-card__icon-btn--report"
                          aria-label="Delete feedback"
                          title="Delete feedback"
                          disabled={busyKey === `del_fb_${item.id}`}
                          onClick={() =>
                            runAction(
                              `del_fb_${item.id}`,
                              () => deleteFeedbackEntry(item.id),
                              'Feedback entry deleted.'
                            )
                          }
                        >
                          <Trash2 size={15} strokeWidth={2} color="#7D2E2E" />
                        </button>
                      </div>

                      {item.message ? (
                        <p
                          className="text-small"
                          style={{
                            background: 'var(--bg-oat)',
                            padding: '10px 12px',
                            borderRadius: 'var(--r-inner)',
                          }}
                        >
                          {item.message}
                        </p>
                      ) : (
                        <p className="text-small text-muted">
                          Rating only (no message)
                        </p>
                      )}

                      <div className="stack-sm" style={{ gap: '2px', marginTop: 'auto' }}>
                        <span className="text-small text-muted">
                          {formatDate(item.createdAt)} · User:{' '}
                          {item.userId || 'Guest'}
                        </span>
                        {item.pageUrl && (
                          <span
                            className="text-small text-muted"
                            style={{ wordBreak: 'break-all' }}
                          >
                            {item.pageUrl}
                          </span>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : resolvedCount === 0 ? (
          <EmptyState
            title="No resolved items yet"
            message="Completed moderation decisions will appear here."
          />
        ) : (
          <div className="stack-md">
            {data.resolvedAppeals.map((a) => (
              <Card key={a.id} className="stack-sm">
                <div className="row-between">
                  <strong>Appeal · {a.userName}</strong>
                  <Badge variant={a.status === 'approved' ? 'accepted' : 'rejected'}>
                    {formatStatusLabel(a.status)}
                  </Badge>
                </div>
                <p className="text-small text-muted">{a.appealNote}</p>
              </Card>
            ))}

            {data.resolvedDisputes.map((d) => (
              <Card key={d.id} className="stack-sm">
                <div className="row-between">
                  <strong>
                    Dispute · {d.reason} ({d.role})
                  </strong>
                  <Badge variant="completed">Resolved</Badge>
                </div>
                <span className="text-small text-muted">
                  Between {d.reportedByName} and {d.reportedAgainstName}
                </span>
                {d.adminNote && (
                  <p className="text-small">Admin note: {d.adminNote}</p>
                )}
              </Card>
            ))}

            {data.archivedGigs.map((g) => (
              <Card key={g.id} className="stack-sm">
                <div className="row-between">
                  <strong>Gig · {g.title}</strong>
                  <Badge variant={g.status}>{formatStatusLabel(g.status)}</Badge>
                </div>
                <span className="text-small text-muted">Poster: {g.posterName}</span>
              </Card>
            ))}
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          className="chat-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Evidence preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxUrl('');
          }}
        >
          <button
            type="button"
            className="chat-lightbox__close"
            aria-label="Close evidence preview"
            onClick={() => setLightboxUrl('')}
          >
            <X size={22} strokeWidth={2} />
          </button>
          <img
            src={lightboxUrl}
            alt="Moderation evidence"
            className="chat-lightbox__img"
          />
        </div>
      )}
    </PageShell>
  );
}
