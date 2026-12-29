import {
  ArrowLeft,
  Calendar,
  MapPin,
  MessageCircle,
  Package,
  Share2,
  ShieldAlert,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { StickyCta } from '../components/layout/StickyCta';
import { Avatar } from '../components/people/Avatar';
import { RatingStars } from '../components/people/RatingStars';
import { ReportBlockMenu } from '../components/safety/ReportBlockMenu';
import { RestrictedAppealBanner } from '../components/safety/RestrictedAppealBanner';
import { ProfileTrustBadge } from '../components/safety/VerifiedBadge';
import { AttachmentField, AttachmentList } from '../components/ui/AttachmentField';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import {
  applyToTask,
  getApplicationForTaskAndWorker,
  getCompletedSimilarGigsForWorker,
  withdrawApplication,
} from '../services/applicationService';
import { getTaskById } from '../services/taskService';
import { AGE_TIERS, RISK_LEVELS } from '../utils/constants';
import {
  formatDate,
  formatHandoffBadgeLabel,
  formatHandoffDescription,
  formatLocationLabel,
  formatModeLabel,
  formatPay,
  formatPaymentModeLabel,
  formatRiskLabel,
  formatStatusLabel,
} from '../utils/format';
import { getWhatsAppShareUrl, shareGigLink } from '../utils/share';
import {
  getTaskRiskLevel,
  getTaskWorkMode,
  getUserAgeTier,
  isTaskExpired,
  needsTaskGuidance,
  taskNeedsLocation,
} from '../utils/validators';

export function TaskDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [task, setTask] = useState(null);
  const [existingApp, setExistingApp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [introNote, setIntroNote] = useState('');
  const [attachmentFiles, setAttachmentFiles] = useState([]);
  const [guidanceAcknowledged, setGuidanceAcknowledged] = useState(false);
  const [similarGigs, setSimilarGigs] = useState([]);
  const [selectedRefId, setSelectedRefId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [shareToast, setShareToast] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const fetched = await getTaskById(id, profile);
        if (!active) return;
        setTask(fetched);

        if (
          fetched &&
          !fetched.restrictedMinor &&
          !fetched.blocked &&
          user?.uid &&
          fetched.posterId !== user.uid
        ) {
          const [app, similar] = await Promise.all([
            getApplicationForTaskAndWorker(fetched.id, user.uid),
            fetched.status === 'open'
              ? getCompletedSimilarGigsForWorker(profile, fetched).catch(() => [])
              : Promise.resolve([]),
          ]);
          if (active) {
            setExistingApp(app);
            setSimilarGigs(similar);
            setSelectedRefId('');
          }
        } else if (active) {
          setExistingApp(null);
          setSimilarGigs([]);
        }
      } catch (err) {
        if (active) setError(err.message || 'Could not load gig details.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, profile, user]);

  const ageTier = getUserAgeTier(profile);
  const requiresGuidance = task ? needsTaskGuidance(ageTier, task) : false;

  const selectedReferenceGig =
    similarGigs.find((g) => g.taskId === selectedRefId) || null;

  async function handleApply(e) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const created = await applyToTask({
        task,
        workerProfile: profile,
        message: introNote,
        attachmentFiles,
        guidanceAcknowledged: requiresGuidance ? guidanceAcknowledged : true,
        referenceGig: selectedReferenceGig,
      });
      setExistingApp(created);
      setIntroNote('');
      setAttachmentFiles([]);
      setSelectedRefId('');
      setGuidanceAcknowledged(false);
      setSuccessMsg('Application sent! The poster will review your profile.');
    } catch (err) {
      setError(err.message || 'Could not apply to this gig.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleWithdraw() {
    if (!existingApp) return;
    setSubmitting(true);
    setError('');
    try {
      const updated = await withdrawApplication(existingApp.id, profile.uid);
      setExistingApp(updated);
      setSuccessMsg('Application withdrawn.');
    } catch (err) {
      setError(err.message || 'Could not withdraw.');
    } finally {
      setSubmitting(false);
    }
  }

  const currentUid = user?.uid || profile?.uid;
  const isOwnGig = Boolean(task && currentUid && task.posterId === currentUid);
  const isExpired = Boolean(task && task.status === 'open' && isTaskExpired(task));
  const isRestrictedUser = Boolean(profile?.restricted);

  const canApply =
    Boolean(currentUid) &&
    task &&
    !isOwnGig &&
    !task.restrictedMinor &&
    !task.blocked &&
    task.status === 'open' &&
    !isExpired &&
    !existingApp;

  const taskRisk = task ? getTaskRiskLevel(task) : RISK_LEVELS.NON_HARM;
  const workMode = task ? getTaskWorkMode(task) : 'online';
  const showLocation = task ? taskNeedsLocation(task) : false;
  const locationText =
    showLocation && task ? formatLocationLabel(task.city, task.state) : '';
  const modeVariant =
    workMode === 'online' ? 'online' : workMode === 'either' ? 'either' : 'city';

  const riskVariant =
    taskRisk === RISK_LEVELS.NON_HARM
      ? 'minor'
      : taskRisk === RISK_LEVELS.POSSIBLY_HARMFUL
      ? 'pending'
      : 'city';

  return (
    <PageShell hasStickyCta={canApply}>
      <div className="page-narrow stack-md">
        <div>
          <Link
            to={isOwnGig ? '/my-tasks' : '/tasks'}
            state={isOwnGig ? undefined : { restoreBrowseScroll: true }}
            className="niva-btn niva-btn--ghost niva-btn--sm"
          >
            <ArrowLeft size={20} strokeWidth={2} />
            <span>Back</span>
          </Link>
        </div>

        {loading ? (
          <Card large>
            <p className="text-muted">Loading gig details…</p>
          </Card>
        ) : !task ? (
          <Card large className="stack-md">
            <h2>Gig not found</h2>
            <p className="text-muted">This gig may have been removed.</p>
            <Link to="/tasks" className="niva-btn niva-btn--outline">
              Browse gigs
            </Link>
          </Card>
        ) : task.restrictedMinor ? (
          <Card large className="stack-md">
            <div className="safety-callout row-wrap">
              <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
              <div>
                <strong>Age Safety Restriction</strong>
                <p className="text-small">
                  {task.ageTier === AGE_TIERS.YOUNG_MINOR
                    ? 'Workers aged 12–14 can only view and apply to non-harm gigs (no cooking, baking, electrical, or possibly harmful work).'
                    : 'This gig involves cooking, baking, electrical, or adult-only hazards and is restricted to 18+ workers.'}
                </p>
              </div>
            </div>
            <Link to="/tasks" className="niva-btn niva-btn--primary">
              Back to eligible gigs
            </Link>
          </Card>
        ) : task.blocked ? (
          <Card large className="stack-md">
            <h2>Gig unavailable</h2>
            <p className="text-muted">
              This listing is hidden due to block settings.
            </p>
            <Link to="/tasks" className="niva-btn niva-btn--outline">
              Browse other gigs
            </Link>
          </Card>
        ) : (
          <>
            <Card large className="stack-md">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div className="row-wrap">
                  <Chip isStatic>{task.category}</Chip>
                  <Badge variant={modeVariant}>{formatModeLabel(workMode)}</Badge>
                  {task.hasPhysicalHandoff && (
                    <Badge variant="handoff">
                      {formatHandoffBadgeLabel(task.handoffType)}
                    </Badge>
                  )}
                  <Badge variant={riskVariant}>{formatRiskLabel(taskRisk)}</Badge>
                  <Badge variant={task.status}>{formatStatusLabel(task.status)}</Badge>
                  {isExpired && <Badge variant="expired">Expired</Badge>}
                </div>

                <ReportBlockMenu
                  targetUserId={task.posterId}
                  targetName={task.posterName}
                  taskId={task.id}
                  onBlocked={() => navigate('/tasks')}
                />
              </div>

              <div className="row-between" style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <h1 style={{ flex: '1 1 280px' }}>{task.title}</h1>
                <div className="stack-sm" style={{ gap: '2px', alignItems: 'flex-end' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-head)',
                      fontWeight: 600,
                      fontSize: '28px',
                      color: 'var(--sage-primary)',
                    }}
                  >
                    {formatPay(task.pay, task.payType)}
                  </span>
                  <span className="text-muted">
                    {task.payType === 'hourly' ? 'Per-hour rate' : 'Fixed pay'} ·{' '}
                    {formatPaymentModeLabel(task.paymentMode, task.advancePercent)}
                  </span>
                </div>
              </div>

              <div className="row-wrap text-muted">
                <Calendar size={18} strokeWidth={2} />
                <span>Gig date: {formatDate(task.date)}</span>
                {task.dueDate && (
                  <span>· Deadline: {formatDate(task.dueDate)}</span>
                )}
              </div>

              <div className="row-wrap" style={{ gap: '8px' }}>
                <Button
                  variant="soft"
                  size="sm"
                  onClick={async () => {
                    const res = await shareGigLink(task);
                    if (res?.status === 'copied') {
                      setShareToast('Link copied!');
                      setTimeout(() => setShareToast(''), 2000);
                    }
                  }}
                >
                  <Share2 size={16} strokeWidth={2} />
                  <span>Share</span>
                </Button>
                <a
                  href={getWhatsAppShareUrl(task)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="niva-btn niva-btn--outline niva-btn--sm"
                >
                  <MessageCircle size={16} strokeWidth={2} color="#4F6D4B" />
                  <span>Share to WhatsApp</span>
                </a>
                {shareToast && (
                  <div
                    className="feedback-toast feedback-toast--above-nav"
                    role="status"
                  >
                    {shareToast}
                  </div>
                )}
              </div>

              {task.hasPhysicalHandoff && (
                <div className="notice notice--info row-wrap" role="note">
                  <Package size={18} strokeWidth={2} color="#4F6D4B" />
                  <span className="text-small">
                    <strong>Handoff arrangement:</strong>{' '}
                    {formatHandoffDescription(task.handoffType)}
                  </span>
                </div>
              )}

              {showLocation && (locationText || task.workLocation) && (
                <div className="notice notice--info stack-sm" style={{ gap: '4px' }}>
                  <div className="row-wrap">
                    <MapPin size={18} strokeWidth={2} color="#4F6D4B" />
                    <strong>
                      {workMode === 'online' && task.hasPhysicalHandoff
                        ? `Online / From Home · ${formatHandoffBadgeLabel(task.handoffType)}${
                            task.city
                              ? ` · ${task.city}`
                              : locationText
                              ? ` · ${locationText}`
                              : ''
                          }`
                        : locationText || 'In-person location'}
                    </strong>
                  </div>
                  {task.workLocation && (
                    <span className="text-small">
                      Area / neighborhood: <strong>{task.workLocation}</strong>
                    </span>
                  )}
                  {(isOwnGig ||
                    (task.acceptedWorkerId === currentUid &&
                      ['assigned', 'completed'].includes(task.status))) &&
                  task.exactAddress ? (
                    <span className="text-small" style={{ color: '#1F4231' }}>
                      Exact address / meeting point:{' '}
                      <strong>{task.exactAddress}</strong>
                    </span>
                  ) : (
                    <span className="text-muted">
                      Exact address revealed after acceptance.
                    </span>
                  )}
                </div>
              )}

              {showLocation && (
                <div className="notice notice--terracotta" role="note">
                  <ShieldAlert size={18} strokeWidth={2} color="#7D2E2E" />
                  <span className="text-small">
                    If you are under 18, guardian consent is required before accepting
                    in-person work.
                  </span>
                </div>
              )}
            </Card>

            {/* Description card */}
            <Card large className="stack-md">
              <h3>About this gig</h3>
              <p style={{ whiteSpace: 'pre-line' }}>{task.description}</p>
              {task.attachments?.length > 0 && (
                <div className="stack-sm">
                  <span className="niva-label">Attached files</span>
                  <AttachmentList attachments={task.attachments} />
                </div>
              )}
            </Card>

            {/* Poster summary card */}
            <Card large className="row-between" style={{ flexWrap: 'wrap' }}>
              <div className="row-wrap" style={{ gap: '12px' }}>
                <Avatar src={task.posterPhotoURL} name={task.posterName} size={48} />
                <div className="stack-sm" style={{ gap: '4px' }}>
                  <div className="row-wrap">
                    <strong>{task.posterName}</strong>
                    <ProfileTrustBadge verified={Boolean(task.posterVerified)} />
                  </div>
                  <div className="row-wrap" style={{ gap: '8px' }}>
                    <RatingStars
                      value={task.posterRating}
                      count={task.posterRatingCount || (task.posterRating > 0 ? 1 : 0)}
                    />
                    <span className="reliability-stat">
                      {Number(
                        task.posterPaidGigs ??
                          task.posterCompletedGigs ??
                          task.posterRatingCount ??
                          0
                      )}{' '}
                      {Number(
                        task.posterPaidGigs ??
                          task.posterCompletedGigs ??
                          task.posterRatingCount ??
                          0
                      ) === 1
                        ? 'paid gig'
                        : 'paid gigs'}
                    </span>
                  </div>
                </div>
              </div>
              <Link
                to={`/profile/${task.posterId}`}
                className="niva-btn niva-btn--outline niva-btn--sm"
              >
                View poster profile
              </Link>
            </Card>

            {isOwnGig && (
              <Card large className="row-between" style={{ flexWrap: 'wrap' }}>
                <div className="stack-sm" style={{ gap: '2px' }}>
                  <strong>Your posted gig</strong>
                  <span className="text-small text-muted">
                    You cannot apply to your own gig. View applicants or manage status
                    below.
                  </span>
                </div>
                <Link
                  to={`/my-tasks/${task.id}/applicants`}
                  className="niva-btn niva-btn--primary niva-btn--sm"
                >
                  View applicants
                </Link>
              </Card>
            )}

            {!isOwnGig && existingApp && (
              <Card large className="stack-md">
                <div className="row-between">
                  <h3>Your application</h3>
                  <Badge variant={existingApp.status}>
                    {formatStatusLabel(existingApp.status)}
                  </Badge>
                </div>
                <p className="text-muted">“{existingApp.message}”</p>
                {existingApp.attachments?.length > 0 && (
                  <AttachmentList attachments={existingApp.attachments} />
                )}
                <div className="row-wrap">
                  {existingApp.status === 'pending' && (
                    <Button
                      variant="danger"
                      size="sm"
                      loading={submitting}
                      onClick={handleWithdraw}
                    >
                      Withdraw application
                    </Button>
                  )}
                  <Link
                    to="/my-applications"
                    className="niva-btn niva-btn--outline niva-btn--sm"
                  >
                    Go to My Applications
                  </Link>
                </div>
              </Card>
            )}

            {canApply && (
              <Card large>
                <form id="apply-form" className="stack-md" onSubmit={handleApply}>
                  <h3>Interested in this gig?</h3>

                  <RestrictedAppealBanner />

                  {showLocation && (
                    <div className="notice notice--terracotta" role="note">
                      <ShieldAlert size={18} strokeWidth={2} color="#7D2E2E" />
                      <span className="text-small">
                        If you are under 18, guardian consent is required before
                        accepting in-person work.
                      </span>
                    </div>
                  )}

                  {requiresGuidance && (
                    <div className="safety-callout stack-sm">
                      <div className="row-wrap">
                        <ShieldAlert size={20} strokeWidth={2} color="#7D2E2E" />
                        <strong>
                          {ageTier === AGE_TIERS.YOUNG_MINOR
                            ? 'Guardian Guidance Required (Ages 12–14)'
                            : 'Safety Guidance Required (Ages 15–17)'}
                        </strong>
                      </div>
                      <p className="text-small">
                        {ageTier === AGE_TIERS.YOUNG_MINOR
                          ? 'Even on non-harm gigs, ages 12–14 must review details with a parent or guardian and never handle cooking, baking, or electrical equipment.'
                          : 'This gig involves physical or outdoor tasks (possibly harmful). Review it with a parent or guardian and confirm safe daytime/public precautions.'}
                      </p>
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={guidanceAcknowledged}
                          onChange={(e) => setGuidanceAcknowledged(e.target.checked)}
                        />
                        <span>
                          I have discussed this gig with my guardian and agree to follow
                          safety guidance.
                        </span>
                      </label>
                    </div>
                  )}

                  <Input
                    id="apply-note"
                    as="textarea"
                    label="Short intro note"
                    placeholder="Share your relevant experience or when you are free…"
                    value={introNote}
                    maxLength={280}
                    onChange={(e) => setIntroNote(e.target.value)}
                  />

                  {similarGigs.length > 0 && (
                    <div className="stack-sm">
                      <Input
                        id="apply-reference-gig"
                        as="select"
                        label="Attach similar past gig (optional)"
                        value={selectedRefId}
                        onChange={(e) => setSelectedRefId(e.target.value)}
                      >
                        <option value="">
                          None — apply normally without a reference
                        </option>
                        {similarGigs.map((refGig) => (
                          <option key={refGig.taskId} value={refGig.taskId}>
                            {refGig.title} ({refGig.category})
                            {refGig.posterRating > 0
                              ? ` · ${refGig.posterRating}★`
                              : ''}
                          </option>
                        ))}
                      </Input>

                      {selectedReferenceGig && (
                        <div className="ref-gig-box stack-sm" style={{ gap: '6px' }}>
                          <div className="row-between" style={{ gap: '6px' }}>
                            <strong>{selectedReferenceGig.title}</strong>
                            <Chip isStatic>{selectedReferenceGig.category}</Chip>
                          </div>
                          <div className="row-wrap" style={{ gap: '6px' }}>
                            {selectedReferenceGig.posterRating > 0 && (
                              <RatingStars
                                value={selectedReferenceGig.posterRating}
                                count={1}
                                showCount={false}
                              />
                            )}
                            {selectedReferenceGig.posterTags?.map((tag) => (
                              <Chip key={tag} isStatic>
                                {tag}
                              </Chip>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <AttachmentField
                    id="apply-attachments"
                    label="Attach optional sample photo or file"
                    files={attachmentFiles}
                    onChange={setAttachmentFiles}
                  />

                  {error && <div className="notice notice--error">{error}</div>}
                  {successMsg && <div className="notice notice--success">{successMsg}</div>}

                  <StickyCta withBottomNav>
                    <Button
                      type="submit"
                      form="apply-form"
                      variant="primary"
                      fullWidth
                      loading={submitting}
                      disabled={
                        isRestrictedUser || (requiresGuidance && !guidanceAcknowledged)
                      }
                    >
                      Apply
                    </Button>
                  </StickyCta>
                </form>
              </Card>
            )}

            {!canApply && isExpired && !existingApp && (
              <Card large className="stack-md">
                {isOwnGig ? (
                  <>
                    <div className="notice notice--terracotta" role="note">
                      <ShieldAlert size={18} strokeWidth={2} color="#7D2E2E" />
                      <span className="text-small">
                        This gig is marked Expired because its date or deadline has
                        passed. Repost or update the dates to accept new applicants.
                      </span>
                    </div>
                    <div className="row-wrap">
                      <Link
                        to={`/tasks/${task.id}/edit`}
                        className="niva-btn niva-btn--outline niva-btn--sm"
                      >
                        Edit gig
                      </Link>
                      <Link
                        to={`/tasks/new?duplicate=${task.id}`}
                        className="niva-btn niva-btn--primary niva-btn--sm"
                      >
                        Repost
                      </Link>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="notice notice--terracotta" role="note">
                      <ShieldAlert size={18} strokeWidth={2} color="#7D2E2E" />
                      <span className="text-small">
                        This gig&apos;s date or deadline has passed, so applications
                        are closed.
                      </span>
                    </div>
                    <Button type="button" variant="soft" fullWidth disabled>
                      Expired
                    </Button>
                  </>
                )}
              </Card>
            )}

            {!canApply && error && <div className="notice notice--error">{error}</div>}
            {!canApply && successMsg && (
              <div className="notice notice--success">{successMsg}</div>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
