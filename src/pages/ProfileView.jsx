import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  MapPin,
  Paperclip,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Avatar } from '../components/people/Avatar';
import { RatingStars } from '../components/people/RatingStars';
import { SettingsModal } from '../components/people/SettingsModal';
import { ReportBlockMenu } from '../components/safety/ReportBlockMenu';
import { RestrictedAppealBanner } from '../components/safety/RestrictedAppealBanner';
import { ProfileTrustBadge } from '../components/safety/VerifiedBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useApplications } from '../hooks/useApplications';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useProfile } from '../hooks/useProfile';
import { useTasks } from '../hooks/useTasks';
import { compressImageFile } from '../services/attachmentService';
import { deleteAccountAndData } from '../services/authService';
import { computeTopTagsFromReviews } from '../services/reviewService';
import { isBlockedBetween } from '../services/safetyService';
import {
  addPortfolioSample,
  exportUserData,
  getProfileAvailability,
  getProfilePrivacy,
  removePortfolioSample,
} from '../services/userService';
import {
  AGE_TIERS,
  APPLICATION_STATUSES,
  MAX_PORTFOLIO_ITEMS,
} from '../utils/constants';
import { formatDate, formatModeLabel, formatPay } from '../utils/format';
import { getUserAgeTier } from '../utils/validators';

export function ProfileView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    user,
    profile: myProfile,
    savedGigIds,
    savedWorkers,
    toggleSaveWorker,
    refreshProfile,
    logout,
  } = useAuth();

  const targetId = id || user?.uid;
  const isOwnProfile = Boolean(user && targetId === user.uid);
  const { profile, reviews, completedGigs, loading, error, refresh } = useProfile(targetId, {
    ensureForAuthUser: isOwnProfile ? user : null,
    onProfileEnsured: isOwnProfile ? () => refreshProfile(user?.uid) : null,
  });

  const { tasks: postedTasks } = useTasks({
    mode: 'poster',
    profile: isOwnProfile ? myProfile : null,
  });
  const { applications: myApplications } = useApplications({
    mode: 'worker',
    profile: isOwnProfile ? myProfile : null,
  });
  const [sectionTab, setSectionTab] = useState('portfolio'); // 'portfolio' | 'reviews'
  const [showAddSample, setShowAddSample] = useState(false);
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleCaption, setSampleCaption] = useState('');
  const [sampleImage, setSampleImage] = useState(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleError, setSampleError] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportFeedback, setExportFeedback] = useState('');
  const [exportError, setExportError] = useState('');
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const deleteInputRef = useRef(null);
  const deleteLockRef = useRef(false);
  const { canInstall, isIosSafari, triggerInstall } = useInstallPrompt();
  const sampleFileRef = useRef(null);

  const {
    handleBackdropClick: handleDeleteBackdropClick,
    handleContentClick: handleDeleteContentClick,
  } = useModalBehavior({
    isOpen: deleteModalOpen,
    onClose: () => setDeleteModalOpen(false),
    initialFocusRef: deleteInputRef,
    busy: deleteBusy,
  });

  const portfolioSamples = Array.isArray(profile?.portfolioItems)
    ? profile.portfolioItems
    : [];
  const isWorkerSaved = Boolean(
    profile?.uid && savedWorkers.some((w) => w.uid === profile.uid)
  );

  const viewerPrivacy = getProfilePrivacy(profile);
  const availabilityStatus = getProfileAvailability(profile);
  const canShowCity = isOwnProfile || viewerPrivacy.showCity;
  const canShowBio = isOwnProfile || viewerPrivacy.showBio;
  const canShowSkills = isOwnProfile || viewerPrivacy.showSkills;
  const canShowMode = isOwnProfile || viewerPrivacy.showMode;

  const isBlocked = !isOwnProfile && isBlockedBetween(myProfile, profile);
  const computedTags = computeTopTagsFromReviews(reviews, 5);
  const topTags =
    computedTags.length > 0
      ? computedTags
      : Array.isArray(profile?.topTags)
      ? profile.topTags.slice(0, 5)
      : [];

  const totalApplicants = postedTasks.reduce(
    (sum, t) => sum + Number(t.applicantCount || 0),
    0
  );
  const pendingApps = myApplications.filter(
    (a) => a.status === APPLICATION_STATUSES.PENDING
  ).length;
  const acceptedApps = myApplications.filter(
    (a) => a.status === APPLICATION_STATUSES.ACCEPTED
  ).length;
  const hasRatings =
    Number(profile?.ratingCount || 0) > 0 &&
    Number(profile?.ratingAvg || 0) > 0;

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  async function handleDownloadMyData() {
    if (!user?.uid || exportBusy) return;
    setExportBusy(true);
    setExportError('');
    setExportFeedback('');
    try {
      const bundle = await exportUserData(user.uid);
      const json = JSON.stringify(bundle, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'niva-my-data.json';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => {
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url);
        }
      }, 1000);
      setExportFeedback('Your data has been downloaded as niva-my-data.json.');
    } catch (err) {
      setExportError(err.message || 'Could not export your data.');
    } finally {
      setExportBusy(false);
    }
  }

  function openDeleteModal() {
    setDeleteConfirmText('');
    setDeleteError('');
    setDeleteModalOpen(true);
  }

  async function handleConfirmDeleteAccount(e) {
    e.preventDefault();
    if (
      !user?.uid ||
      deleteConfirmText.trim() !== 'DELETE' ||
      deleteBusy ||
      deleteLockRef.current
    ) {
      return;
    }
    deleteLockRef.current = true;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteAccountAndData(user.uid);
      setDeleteModalOpen(false);
      await logout().catch(() => {});
      navigate('/');
    } catch (err) {
      setDeleteError(
        err.message || 'Could not delete your account. Please try again.'
      );
    } finally {
      deleteLockRef.current = false;
      setDeleteBusy(false);
    }
  }

  async function handleSampleFileSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSampleError('');
    try {
      const compressedDataUrl = await compressImageFile(file, {
        maxInlineBytes: 165000,
      });
      setSampleImage({
        file,
        compressedDataUrl,
        name: file.name || 'sample.jpg',
      });
    } catch (err) {
      setSampleImage(null);
      setSampleError(err.message || 'Please pick a valid image.');
    }
  }

  async function handleAddSampleSubmit(e) {
    e.preventDefault();
    if (!user?.uid) return;
    setSampleError('');
    setSampleBusy(true);
    try {
      await addPortfolioSample(
        user.uid,
        {
          title: sampleTitle,
          caption: sampleCaption,
          imageFile: sampleImage?.file || null,
          compressedImageDataUrl: sampleImage?.compressedDataUrl || '',
        },
        portfolioSamples
      );
      setSampleTitle('');
      setSampleCaption('');
      setSampleImage(null);
      setShowAddSample(false);
      await Promise.all([refresh(), refreshProfile(user.uid)]);
    } catch (err) {
      setSampleError(err.message || 'Could not save portfolio sample.');
    } finally {
      setSampleBusy(false);
    }
  }

  async function handleRemoveSample(sampleId) {
    if (!user?.uid) return;
    setSampleError('');
    try {
      await removePortfolioSample(user.uid, sampleId, portfolioSamples);
      await Promise.all([refresh(), refreshProfile(user.uid)]);
    } catch (err) {
      setSampleError(err.message || 'Could not remove sample.');
    }
  }

  return (
    <PageShell>
      <div className="page-narrow stack-md">
        {loading ? (
          <div className="stack-md" aria-busy="true" aria-label="Loading profile">
            <Card large className="stack-md" style={{ paddingTop: '18px' }}>
              <div className="profile-header-identity">
                <span
                  className="skeleton-block skeleton-circle"
                  style={{ width: '72px', height: '72px' }}
                />
                <div className="stack-sm" style={{ flex: 1, gap: '8px' }}>
                  <span
                    className="skeleton-block skeleton-bar"
                    style={{ width: '48%', height: '22px' }}
                  />
                  <span
                    className="skeleton-block skeleton-bar"
                    style={{ width: '64%' }}
                  />
                </div>
              </div>
              <div className="row-wrap" style={{ gap: '8px' }}>
                <span className="skeleton-block skeleton-pill" style={{ width: '90px' }} />
                <span className="skeleton-block skeleton-pill" style={{ width: '74px' }} />
                <span className="skeleton-block skeleton-pill" style={{ width: '82px' }} />
              </div>
            </Card>
          </div>
        ) : error ? (
          <div className="notice notice--error">{error}</div>
        ) : isBlocked ? (
          <Card large className="stack-md">
            <h2>Profile hidden</h2>
            <p className="text-muted">
              This profile is hidden by block settings.
            </p>
            <Link to="/tasks" className="niva-btn niva-btn--outline">
              Browse gigs
            </Link>
          </Card>
        ) : !profile ? (
          <Card large className="stack-md">
            <h2>Profile unavailable</h2>
            <p className="text-muted">
              This profile document could not be found.
            </p>
            <Link to="/tasks" className="niva-btn niva-btn--outline">
              Browse gigs
            </Link>
          </Card>
        ) : (
          <>
            {isOwnProfile && <RestrictedAppealBanner />}

            <Card large className="profile-header-card">
              <div className="profile-header-top">
                <div className="profile-header-identity">
                  <Avatar src={profile.photoURL} name={profile.name} size={64} />
                  <div className="profile-header-meta">
                    <div className="profile-header-name-row">
                      <h1 className="profile-header-name">{profile.name}</h1>
                      {profile.phoneVerified ? (
                        <ProfileTrustBadge verified iconOnly />
                      ) : (
                        <ProfileTrustBadge verified={false} />
                      )}
                      {profile.isMinor && (
                        <Badge variant="minor">
                          {getUserAgeTier(profile) === AGE_TIERS.YOUNG_MINOR
                            ? 'Ages 12–14 (Guardian consent)'
                            : 'Ages 15–17 (Guardian consent)'}
                        </Badge>
                      )}
                    </div>

                    {(hasRatings || availabilityStatus !== 'hidden') && (
                      <div className="profile-meta-row">
                        {hasRatings && (
                          <RatingStars
                            value={profile.ratingAvg}
                            count={profile.ratingCount}
                          />
                        )}
                        {availabilityStatus !== 'hidden' && (
                          <>
                            {hasRatings && (
                              <span
                                className="profile-meta-sep"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                            )}
                            <span
                              className={`availability-indicator availability-indicator--inline availability-indicator--${availabilityStatus}`}
                            >
                              <span
                                className="availability-indicator__dot"
                                aria-hidden="true"
                              />
                              <span>
                                {availabilityStatus === 'unavailable'
                                  ? 'Unavailable'
                                  : 'Available'}
                              </span>
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {isOwnProfile ? (
                  <button
                    type="button"
                    className="profile-edit-icon-btn"
                    title="Settings"
                    aria-label="Settings"
                    aria-expanded={settingsOpen}
                    onClick={() => {
                      setExportFeedback('');
                      setExportError('');
                      setSettingsOpen(true);
                    }}
                  >
                    <Settings size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="row-wrap" style={{ gap: '8px' }}>
                    {user?.uid && (
                      <>
                        <Button
                          variant={isWorkerSaved ? 'primary' : 'outline'}
                          size="sm"
                          aria-pressed={isWorkerSaved}
                          onClick={() => toggleSaveWorker(profile)}
                        >
                          <Bookmark
                            size={16}
                            strokeWidth={2}
                            fill={isWorkerSaved ? 'currentColor' : 'none'}
                          />
                          <span>
                            {isWorkerSaved ? 'Saved worker' : 'Save worker'}
                          </span>
                        </Button>
                        <Link
                          to={`/tasks/new?invite=${profile.uid}`}
                          className="niva-btn niva-btn--soft niva-btn--sm"
                        >
                          <Briefcase size={16} strokeWidth={2} />
                          <span>Hire again</span>
                        </Link>
                      </>
                    )}
                    <ReportBlockMenu
                      targetUserId={profile.uid}
                      targetName={profile.name}
                      onBlocked={() => navigate('/tasks', { replace: true })}
                    />
                  </div>
                )}
              </div>

              {((canShowCity && profile.city) ||
                canShowMode ||
                topTags.length > 0 ||
                (canShowSkills && profile.skills?.length > 0)) && (
                <div className="profile-tags-row">
                  {canShowCity && profile.city && (
                    <Badge variant="city">
                      <MapPin size={14} strokeWidth={2} />
                      <span>{profile.city}</span>
                    </Badge>
                  )}
                  {canShowMode && (
                    <span className="profile-mode-tag">
                      {formatModeLabel(profile.workMode)}
                    </span>
                  )}
                  {canShowSkills &&
                    profile.skills?.map((skill) => (
                      <Chip key={`skill-${skill}`} isStatic>
                        {skill}
                      </Chip>
                    ))}
                  {topTags.map((tag) => (
                    <Chip key={`tag-${tag}`} isStatic>
                      {tag}
                    </Chip>
                  ))}
                </div>
              )}
            </Card>

            {/* Bio card */}
            {canShowBio && (
              <Card large className="stack-sm">
                <div className="row-between">
                  <h3>About</h3>
                  {isOwnProfile && !viewerPrivacy.showBio && (
                    <span className="text-small text-muted">
                      Hidden from public
                    </span>
                  )}
                </div>
                <p className={profile.bio ? '' : 'text-muted'}>
                  {profile.bio || 'No bio added yet.'}
                </p>
              </Card>
            )}
            {isOwnProfile && (
              <Card large className="stack-md">
                <h3>Your gig dashboard</h3>
                <div className="form-grid-2">
                  <div
                    className="stack-sm"
                    style={{
                      background: 'var(--bg-oat)',
                      borderRadius: 'var(--r-inner)',
                      padding: '14px',
                    }}
                  >
                    <div className="row-wrap">
                      <ClipboardList size={18} strokeWidth={2} color="#4F6D4B" />
                      <strong>My Posted Gigs</strong>
                    </div>
                    <p className="text-muted">
                      {postedTasks.length} posted · {totalApplicants} applications
                      received
                    </p>
                    <div className="row-wrap">
                      <Link
                        to="/my-tasks"
                        className="niva-btn niva-btn--outline niva-btn--sm"
                      >
                        My Posted Gigs
                      </Link>
                      <Link
                        to="/tasks/new"
                        className="niva-btn niva-btn--soft niva-btn--sm"
                      >
                        <FilePlus2 size={16} strokeWidth={2} />
                        <span>Post gig</span>
                      </Link>
                    </div>
                  </div>

                  <div
                    className="stack-sm"
                    style={{
                      background: 'var(--bg-oat)',
                      borderRadius: 'var(--r-inner)',
                      padding: '14px',
                    }}
                  >
                    <div className="row-between" style={{ gap: '8px' }}>
                      <div className="row-wrap">
                        <Briefcase size={18} strokeWidth={2} color="#4F6D4B" />
                        <strong>My Applications</strong>
                      </div>
                      <Link
                        to="/my-applications?tab=saved"
                        className="dashboard-saved-btn"
                        title="Saved gigs"
                        aria-label={
                          savedGigIds.length > 0
                            ? `Saved gigs (${savedGigIds.length})`
                            : 'Saved gigs'
                        }
                      >
                        <Bookmark size={16} strokeWidth={2} />
                        {savedGigIds.length > 0 && (
                          <span className="saved-count-badge">
                            {savedGigIds.length}
                          </span>
                        )}
                      </Link>
                    </div>
                    <p className="text-muted">
                      {myApplications.length} applied · {pendingApps} pending ·{' '}
                      {acceptedApps} accepted
                    </p>
                    <div className="row-wrap">
                      <Link
                        to="/my-applications"
                        className="niva-btn niva-btn--outline niva-btn--sm"
                      >
                        My Applications
                      </Link>
                      <Link
                        to="/tasks"
                        className="niva-btn niva-btn--soft niva-btn--sm"
                      >
                        <Search size={16} strokeWidth={2} />
                        <span>Browse gigs</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            )}

            {/* Portfolio / Past Work & Reviews Tabs */}
            <div className="tabs" role="tablist" aria-label="Profile sections">
              <Chip
                role="tab"
                aria-selected={sectionTab === 'portfolio'}
                active={sectionTab === 'portfolio'}
                onClick={() => setSectionTab('portfolio')}
              >
                Past Work ({portfolioSamples.length + completedGigs.length})
              </Chip>
              <Chip
                role="tab"
                aria-selected={sectionTab === 'reviews'}
                active={sectionTab === 'reviews'}
                onClick={() => setSectionTab('reviews')}
              >
                Reviews ({reviews.length})
              </Chip>
            </div>

            {sectionTab === 'portfolio' ? (
              <div className="stack-md">
                <Card large className="stack-md">
                  <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <h3>Sample work ({portfolioSamples.length}/{MAX_PORTFOLIO_ITEMS})</h3>
                      <p className="text-small text-muted">
                        Quick portfolio highlights to showcase past skills.
                      </p>
                    </div>
                    {isOwnProfile &&
                      portfolioSamples.length < MAX_PORTFOLIO_ITEMS &&
                      !showAddSample && (
                        <Button
                          variant="soft"
                          size="sm"
                          onClick={() => setShowAddSample(true)}
                        >
                          <Plus size={16} strokeWidth={2} />
                          <span>Add work sample</span>
                        </Button>
                      )}
                  </div>

                  {isOwnProfile && showAddSample && (
                    <form
                      className="stack-sm"
                      style={{
                        background: 'var(--bg-oat)',
                        padding: '14px',
                        borderRadius: 'var(--r-inner)',
                      }}
                      onSubmit={handleAddSampleSubmit}
                    >
                      <Input
                        id="portfolio-title"
                        label="Sample title"
                        placeholder="e.g. Handmade menu card design"
                        maxLength={80}
                        value={sampleTitle}
                        onChange={(e) => setSampleTitle(e.target.value)}
                      />
                      <Input
                        id="portfolio-caption"
                        as="textarea"
                        label="Short caption (optional)"
                        placeholder="Share tools used or what you created…"
                        maxLength={240}
                        value={sampleCaption}
                        onChange={(e) => setSampleCaption(e.target.value)}
                      />
                      <div className="niva-field">
                        <span className="niva-label">Sample photo (optional)</span>
                        <input
                          ref={sampleFileRef}
                          type="file"
                          accept="image/*"
                          aria-label="Upload portfolio image"
                          style={{ display: 'none' }}
                          onChange={handleSampleFileSelect}
                        />
                        {sampleImage ? (
                          <div
                            className="chat-drawer__preview"
                            style={{
                              borderRadius: '10px',
                              border: '1px solid var(--surface-clay)',
                            }}
                          >
                            <img
                              src={sampleImage.compressedDataUrl}
                              alt={sampleImage.name}
                              className="chat-drawer__preview-img"
                            />
                            <span className="text-small text-muted chat-drawer__preview-name">
                              {sampleImage.name}
                            </span>
                            <button
                              type="button"
                              className="chat-drawer__preview-remove"
                              aria-label="Remove sample image"
                              onClick={() => setSampleImage(null)}
                            >
                              <X size={16} strokeWidth={2} />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <button
                              type="button"
                              className="niva-btn niva-btn--outline niva-btn--sm"
                              onClick={() => sampleFileRef.current?.click()}
                            >
                              <Paperclip size={16} strokeWidth={2} />
                              <span>Attach sample photo</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {sampleError && (
                        <div className="notice notice--error" role="alert">
                          {sampleError}
                        </div>
                      )}

                      <div className="row-wrap">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setShowAddSample(false);
                            setSampleError('');
                          }}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          loading={sampleBusy}
                        >
                          Save sample
                        </Button>
                      </div>
                    </form>
                  )}

                  {portfolioSamples.length === 0 ? (
                    <p className="text-muted">
                      {isOwnProfile
                        ? 'No uploaded samples yet. Add up to 5 samples to stand out.'
                        : 'No uploaded samples yet.'}
                    </p>
                  ) : (
                    <div className="portfolio-grid">
                      {portfolioSamples.map((item) => (
                        <div key={item.id} className="portfolio-card stack-sm">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              className="portfolio-card__img"
                            />
                          )}
                          <div className="row-between" style={{ alignItems: 'flex-start' }}>
                            <strong>{item.title}</strong>
                            {isOwnProfile && (
                              <button
                                type="button"
                                className="niva-btn niva-btn--ghost niva-btn--sm"
                                aria-label={`Remove ${item.title}`}
                                onClick={() => handleRemoveSample(item.id)}
                              >
                                <Trash2 size={15} strokeWidth={2} />
                              </button>
                            )}
                          </div>
                          {item.caption && (
                            <p className="text-small text-muted">{item.caption}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                <Card large className="stack-md">
                  <h3>Verified Niva-completed gigs ({completedGigs.length})</h3>
                  {completedGigs.length === 0 ? (
                    <p className="text-muted">No completed gigs on Niva yet.</p>
                  ) : (
                    <div className="stack-md">
                      {completedGigs.map((g) => {
                        const matchedRev = reviews.find((r) => r.taskId === g.id);
                        return (
                          <div
                            key={g.id}
                            className="stack-sm"
                            style={{
                              background: 'var(--bg-oat)',
                              borderRadius: 'var(--r-inner)',
                              padding: '14px',
                            }}
                          >
                            <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                              <div className="row-wrap" style={{ gap: '6px' }}>
                                <Badge variant="accepted">
                                  <CheckCircle2 size={13} strokeWidth={2} />
                                  <span>Verified on Niva</span>
                                </Badge>
                                <Chip isStatic>{g.category}</Chip>
                              </div>
                              <span className="task-card__pay">
                                {formatPay(g.pay, g.payType)}
                              </span>
                            </div>

                            <Link
                              to={`/tasks/${g.id}`}
                              style={{ color: 'inherit', fontWeight: 600 }}
                            >
                              {g.title}
                            </Link>

                            <div className="row-between" style={{ flexWrap: 'wrap', gap: '8px' }}>
                              <span className="text-small text-muted">
                                Completed {formatDate(g.completedAt || g.date)}
                              </span>
                              {matchedRev && (
                                <RatingStars
                                  value={matchedRev.rating}
                                  count={1}
                                  showCount={false}
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>
              </div>
            ) : (
              /* Reviews list */
              <Card large className="stack-md">
                <h3>Reviews ({reviews.length})</h3>
                {reviews.length === 0 ? (
                  <p className="text-muted">No reviews yet.</p>
                ) : (
                  <div className="stack-sm">
                    {reviews.map((rev) => (
                      <div key={rev.id} className="review-card">
                        <div className="review-card__top">
                          <div className="row-wrap" style={{ gap: '8px', minWidth: 0 }}>
                            <Avatar
                              src={rev.reviewerPhotoURL}
                              name={rev.reviewerName}
                              size={28}
                            />
                            <strong>{rev.reviewerName}</strong>
                            <span className="text-small text-muted">
                              · {formatDate(rev.createdAt)}
                            </span>
                          </div>
                          <RatingStars value={rev.rating} count={1} showCount={false} />
                        </div>
                        {(rev.tags?.length > 0 || rev.comment) && (
                          <div className="stack-sm" style={{ gap: '6px' }}>
                            {rev.tags?.length > 0 && (
                              <div className="row-wrap" style={{ gap: '6px' }}>
                                {rev.tags.map((tag) => (
                                  <Chip key={tag} isStatic>
                                    {tag}
                                  </Chip>
                                ))}
                              </div>
                            )}
                            {rev.comment && (
                              <p className="text-small">{rev.comment}</p>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>

      {isOwnProfile && (
        <SettingsModal
          isOpen={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          user={user}
          profile={myProfile || profile}
          refreshProfile={async (targetUid) => {
            await Promise.all([
              refreshProfile?.(targetUid || user?.uid),
              refresh?.(),
            ]);
          }}
          canInstall={canInstall}
          isIosSafari={isIosSafari}
          onTriggerInstall={triggerInstall}
          exportBusy={exportBusy}
          exportFeedback={exportFeedback}
          exportError={exportError}
          onDownloadData={handleDownloadMyData}
          onLogout={async () => {
            setSettingsOpen(false);
            await handleLogout();
          }}
          onRequestDelete={() => {
            setSettingsOpen(false);
            openDeleteModal();
          }}
        />
      )}

      {deleteModalOpen && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Delete account"
          onClick={handleDeleteBackdropClick}
        >
          <form
            className="drawer-panel stack-md"
            onSubmit={handleConfirmDeleteAccount}
            onClick={handleDeleteContentClick}
          >
            <div className="row-between">
              <h2>Delete account</h2>
              <button
                type="button"
                className="niva-btn niva-btn--ghost niva-btn--sm"
                aria-label="Close delete account dialog"
                disabled={deleteBusy}
                onClick={() => setDeleteModalOpen(false)}
              >
                <X size={20} strokeWidth={2} />
              </button>
            </div>

            <div className="notice notice--error" role="note">
              <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" />
              <span className="text-small">
                This permanently deletes your Niva profile, saved alerts, and
                account sign-in. This action cannot be undone.
              </span>
            </div>

            <Input
              id="delete-account-confirm"
              label='Type "DELETE" to confirm'
              inputRef={deleteInputRef}
              placeholder="DELETE"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
            />

            {deleteError && (
              <div className="notice notice--error" role="alert">
                {deleteError}
              </div>
            )}

            <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleteBusy}
                onClick={() => setDeleteModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="profile-delete-confirm-btn"
                aria-busy={deleteBusy}
                disabled={deleteBusy || deleteConfirmText.trim() !== 'DELETE'}
              >
                {deleteBusy ? 'Deleting...' : 'Permanently delete account'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </PageShell>
  );
}
