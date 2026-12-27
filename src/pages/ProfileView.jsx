import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FilePlus2,
  LogOut,
  MapPin,
  Paperclip,
  Phone,
  Plus,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Avatar } from '../components/people/Avatar';
import { RatingStars } from '../components/people/RatingStars';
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
import { useProfile } from '../hooks/useProfile';
import { useTasks } from '../hooks/useTasks';
import { compressImageFile } from '../services/attachmentService';
import { computeTopTagsFromReviews } from '../services/reviewService';
import { isBlockedBetween } from '../services/safetyService';
import {
  addPortfolioSample,
  getPrivateUpiId,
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
  const [ownUpiId, setOwnUpiId] = useState('');
  const [sectionTab, setSectionTab] = useState('portfolio'); // 'portfolio' | 'reviews'
  const [showAddSample, setShowAddSample] = useState(false);
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleCaption, setSampleCaption] = useState('');
  const [sampleImage, setSampleImage] = useState(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [sampleError, setSampleError] = useState('');
  const sampleFileRef = useRef(null);

  const portfolioSamples = Array.isArray(profile?.portfolioItems)
    ? profile.portfolioItems
    : [];
  const isWorkerSaved = Boolean(
    profile?.uid && savedWorkers.some((w) => w.uid === profile.uid)
  );

  useEffect(() => {
    let active = true;
    if (isOwnProfile && user?.uid) {
      getPrivateUpiId(user.uid)
        .then((saved) => {
          if (active) setOwnUpiId(saved);
        })
        .catch(() => {});
    } else {
      setOwnUpiId('');
    }
    return () => {
      active = false;
    };
  }, [isOwnProfile, user?.uid]);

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

  async function handleLogout() {
    await logout();
    navigate('/');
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
          <Card large>
            <p className="text-muted">Loading profile…</p>
          </Card>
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

            <Card large className="stack-md">
              <div className="profile-banner" aria-hidden="true" />

              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div className="profile-avatar-overlap">
                  <Avatar src={profile.photoURL} name={profile.name} size={88} />
                </div>

                {isOwnProfile ? (
                  <Link
                    to="/profile/edit"
                    className="niva-btn niva-btn--outline niva-btn--sm"
                  >
                    <Edit3 size={18} strokeWidth={2} />
                    <span>Edit profile</span>
                  </Link>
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

              <div className="stack-sm" style={{ gap: '6px' }}>
                <div className="row-wrap">
                  <h1>{profile.name}</h1>
                  <ProfileTrustBadge verified={Boolean(profile.phoneVerified)} />
                  {profile.isMinor && (
                    <Badge variant="minor">
                      {getUserAgeTier(profile) === AGE_TIERS.YOUNG_MINOR
                        ? 'Ages 12–14 (Guardian consent)'
                        : 'Ages 15–17 (Guardian consent)'}
                    </Badge>
                  )}
                </div>

                <div className="row-wrap" style={{ gap: '12px' }}>
                  <RatingStars
                    value={profile.ratingAvg}
                    count={profile.ratingCount}
                  />
                  <span className="reliability-stat">
                    {Number(
                      profile.paidGigsCount ??
                        profile.completedGigsCount ??
                        profile.ratingCount ??
                        0
                    )}{' '}
                    paid ·{' '}
                    {Number(
                      profile.completedGigsCount ?? profile.ratingCount ?? 0
                    )}{' '}
                    completed gigs
                  </span>
                  <span className="text-muted">
                    Niva Member · Can post &amp; apply
                  </span>
                </div>

                {topTags.length > 0 && (
                  <div className="row-wrap" style={{ gap: '6px' }}>
                    {topTags.map((tag) => (
                      <Chip key={tag} isStatic>
                        {tag}
                      </Chip>
                    ))}
                  </div>
                )}
              </div>

              <div className="row-wrap">
                {profile.city && (
                  <Badge variant="city">
                    <MapPin size={14} strokeWidth={2} />
                    <span>{profile.city}</span>
                  </Badge>
                )}
                <Badge variant={profile.workMode === 'online' ? 'online' : 'city'}>
                  {formatModeLabel(profile.workMode, profile.city)}
                </Badge>
              </div>

              {profile.skills?.length > 0 && (
                <div className="row-wrap">
                  {profile.skills.map((skill) => (
                    <Chip key={skill} isStatic>
                      {skill}
                    </Chip>
                  ))}
                </div>
              )}
            </Card>

            {/* Bio card */}
            <Card large className="stack-sm">
              <h3>About</h3>
              <p className={profile.bio ? '' : 'text-muted'}>
                {profile.bio || 'No bio added yet.'}
              </p>
            </Card>

            {/* Own activity dashboard: My Posted Gigs + My Applications */}
            {isOwnProfile && (
              <Card large className="stack-md">
                <h3>Your gig dashboard</h3>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '12px',
                  }}
                >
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
                    <div className="row-wrap">
                      <Briefcase size={18} strokeWidth={2} color="#4F6D4B" />
                      <strong>My Applications</strong>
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

                  <div
                    className="stack-sm"
                    style={{
                      background: 'var(--bg-oat)',
                      borderRadius: 'var(--r-inner)',
                      padding: '14px',
                    }}
                  >
                    <div className="row-wrap">
                      <Bookmark size={18} strokeWidth={2} color="#4F6D4B" />
                      <strong>Saved Gigs</strong>
                    </div>
                    <p className="text-muted">
                      {savedGigIds.length}{' '}
                      {savedGigIds.length === 1 ? 'gig saved' : 'gigs saved'} for
                      later
                    </p>
                    <div className="row-wrap">
                      <Link
                        to="/my-applications?tab=saved"
                        className="niva-btn niva-btn--outline niva-btn--sm"
                      >
                        Saved Gigs ({savedGigIds.length})
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            )}

            {/* Own account quick links */}
            {isOwnProfile && (
              <Card large className="stack-md">
                <h3>Account &amp; safety</h3>
                <p className="text-small text-muted">
                  Private UPI ID for receiving gig payouts:{' '}
                  <strong>{ownUpiId || 'Not added yet'}</strong>{' '}
                  (<Link to="/profile/edit">Edit</Link>)
                </p>
                <div className="row-wrap">
                  {!profile.phoneVerified && (
                    <Link
                      to="/verify-phone"
                      className="niva-btn niva-btn--primary niva-btn--sm"
                    >
                      <Phone size={18} strokeWidth={2} />
                      <span>Verify email</span>
                    </Link>
                  )}
                  <Link
                    to="/safety"
                    className="niva-btn niva-btn--soft niva-btn--sm"
                  >
                    <Shield size={18} strokeWidth={2} />
                    <span>Safety guide</span>
                  </Link>
                  <Button variant="ghost" size="sm" onClick={handleLogout}>
                    <LogOut size={18} strokeWidth={2} />
                    <span>Log out</span>
                  </Button>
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
                Portfolio / Past Work ({portfolioSamples.length + completedGigs.length})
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
                  <div className="stack-md">
                    {reviews.map((rev) => (
                      <div
                        key={rev.id}
                        style={{
                          background: 'var(--bg-oat)',
                          borderRadius: 'var(--r-inner)',
                          padding: '14px',
                        }}
                        className="stack-sm"
                      >
                        <div className="row-between">
                          <div className="row-wrap">
                            <Avatar
                              src={rev.reviewerPhotoURL}
                              name={rev.reviewerName}
                              size={28}
                            />
                            <strong>{rev.reviewerName}</strong>
                          </div>
                          <RatingStars value={rev.rating} count={1} showCount={false} />
                        </div>
                        {rev.tags?.length > 0 && (
                          <div className="row-wrap" style={{ gap: '6px' }}>
                            {rev.tags.map((tag) => (
                              <Chip key={tag} isStatic>
                                {tag}
                              </Chip>
                            ))}
                          </div>
                        )}
                        {rev.comment && <p>{rev.comment}</p>}
                        <span className="text-muted">{formatDate(rev.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
