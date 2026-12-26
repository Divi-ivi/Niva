import {
  Bookmark,
  Briefcase,
  ClipboardList,
  Edit3,
  FilePlus2,
  LogOut,
  MapPin,
  Phone,
  Search,
  Shield,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Avatar } from '../components/people/Avatar';
import { RatingStars } from '../components/people/RatingStars';
import { ReportBlockMenu } from '../components/safety/ReportBlockMenu';
import { ProfileTrustBadge } from '../components/safety/VerifiedBadge';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Chip } from '../components/ui/Chip';
import { useAuth } from '../context/AuthContext';
import { useApplications } from '../hooks/useApplications';
import { useProfile } from '../hooks/useProfile';
import { useTasks } from '../hooks/useTasks';
import { isBlockedBetween } from '../services/safetyService';
import { AGE_TIERS, APPLICATION_STATUSES } from '../utils/constants';
import { formatDate, formatModeLabel } from '../utils/format';
import { getUserAgeTier } from '../utils/validators';

export function ProfileView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    user,
    profile: myProfile,
    savedGigIds,
    refreshProfile,
    logout,
  } = useAuth();

  const targetId = id || user?.uid;
  const isOwnProfile = Boolean(user && targetId === user.uid);
  const { profile, reviews, loading, error } = useProfile(targetId, {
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

  const isBlocked = !isOwnProfile && isBlockedBetween(myProfile, profile);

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
                  <ReportBlockMenu
                    targetUserId={profile.uid}
                    targetName={profile.name}
                    onBlocked={() => navigate('/tasks', { replace: true })}
                  />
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
                  <span className="text-muted">
                    Niva Member · Can post &amp; apply
                  </span>
                </div>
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

            {/* Reviews list */}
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
                      {rev.comment && <p>{rev.comment}</p>}
                      <span className="text-muted">{formatDate(rev.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}
      </div>
    </PageShell>
  );
}
